import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { eq } from 'drizzle-orm'
import { profiles } from '../../src/db/schema/profiles'
import { organisations } from '../../src/db/schema/teams'
import { tradies } from '../../src/db/schema/tradies'
import { jobs } from '../../src/db/schema/jobs'

export async function invoiceFixture(app: FastifyInstance, gstRegistered: boolean) {
  const { db } = await import('../../src/config/db')
  const registered = await app.inject({ method: 'POST', url: '/auth/email/register', payload: {
    email: randomUUID() + '@example.test', password: randomUUID() + 'Aa1!',
    first_name: 'Invoice', last_name: 'Fixture', trade_type: 'PLUMBER',
  } })
  if (registered.statusCode !== 201) throw Error('Fixture registration failed')
  const { tradie_id: tradieId, access_token: token } = registered.json().data
  await db.update(tradies).set({ isOnboarded: true }).where(eq(tradies.id, tradieId))
  const headers = { authorization: 'Bearer ' + token }
  const customer = await app.inject({ method: 'POST', url: '/customers', headers, payload: {
    name: 'Fixture Customer', phone: '0400000000', address: '1 Test St',
  } })
  if (customer.statusCode !== 201) throw Error('Fixture customer failed')
  const { id: customerId, orgId } = customer.json().data
  const abn = gstRegistered ? '51824753556' : '53004085616'
  async function issuer(value: string | null) {
    await withTenant(orgId, () => db.update(organisations).set({ abn: value, gstRegistered })
      .where(eq(organisations.id, orgId)).execute())
  }
  await issuer(abn)
  const [profile] = await withTenant(orgId, () => db.select().from(profiles)
    .where(eq(profiles.orgId, orgId)).execute())
  async function job(notes: string, status: 'COMPLETED' | 'UPCOMING' = 'COMPLETED') {
    const [row] = await withTenant(orgId, () => db.insert(jobs).values({
      title: 'Fixture job', orgId, customerId, tradieId, notes, status,
    }).returning().execute())
    return { jobId: row.id, jobUpdatedAt: row.updatedAt.toISOString(), excerpts: [notes] }
  }
  function send(payload: object, prefix = '', key: string = randomUUID()) {
    return app.inject({ method: 'POST', url: prefix + '/invoices/line-suggestions',
      headers: { ...headers, 'idempotency-key': key }, payload })
  }
  return { headers, orgId, customerId, tradieId, profileId: profile.id, abn,
    pair: orgId + ':' + profile.id, issuer, job, send }
}
