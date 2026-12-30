import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

/**
 * ADR-0047 Slice 2: expense CRUD + owner-only tax report on earnings routes.
 * Disposable loopback DB only (role c1_test). Never Neon.
 */
const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0047 earnings expenses + tax-report', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>

  type Actor = {
    id: string
    orgId: string
    profileId: string
    auth: Record<string, string>
  }

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 4 })
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  async function owner(solo = true): Promise<Actor> {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `exp-${randomUUID()}@example.test`,
        password: 'LocalExpenseFixture123!',
        first_name: 'Ex', last_name: 'Pense', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode, result.body).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    await sql`update organisations set gst_registered = true where id = ${profile.org_id}`
    if (solo) await sql`insert into tradie_subscriptions (tradie_id, plan_code, status, current_period_end)
      values (${accountId}, 'SOLO', 'ACTIVE', now() + interval '1 month')`
    return {
      id: accountId as string,
      orgId: profile.org_id as string,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  async function withRole(orgOwner: Actor, role: 'manager' | 'tradie') {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `${role}-${randomUUID()}@example.test`,
        password: 'LocalExpenseFixture123!',
        first_name: role, last_name: 'Member', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode, result.body).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`
      insert into profiles (org_id, account_id, role, display_name, status)
      values (${orgOwner.orgId}, ${accountId}, ${role}, ${role}, 'active')
      returning id`
    // Switch active session profile to the shared org role.
    const switched = await api.inject({
      method: 'POST', url: '/auth/profile',
      headers: { authorization: `Bearer ${token}` },
      payload: { profileId: profile.id },
    })
    expect(switched.statusCode, switched.body).toBe(200)
    return {
      id: accountId as string,
      orgId: orgOwner.orgId,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  function createBody(overrides: Record<string, unknown> = {}) {
    return {
      supplier: 'Reece Plumbing',
      spentOn: '2026-03-15',
      amountCents: 1100,
      gstClaimable: true,
      ...overrides,
    }
  }

  it('requires the organisation owner’s plan to write and export, keeping older records readable', async () => {
    const actor = await owner(false)
    const headers = actor.auth
    const create = await api.inject({ method: 'POST', url: '/earnings/expenses',
      headers: { ...headers, 'idempotency-key': randomUUID() }, payload: createBody() })
    expect(create.statusCode).toBe(403)
    expect(create.json().error.code).toBe('SUBSCRIPTION_REQUIRED')
    expect((await api.inject({ method: 'GET', url: '/earnings/tax-report', headers })).statusCode).toBe(403)
    expect((await api.inject({ method: 'POST', url: '/earnings/tax-report/export', headers, payload: {} })).statusCode).toBe(403)
    await sql`insert into expenses (org_id, supplier, amount_cents, spent_on)
      values (${actor.orgId}, 'Older record', 100, current_date)`
    const list = await api.inject({ method: 'GET', url: '/earnings/expenses', headers })
    expect(list.json().data).toMatchObject({ canWrite: false, expenses: [{ supplier: 'Older record', category: 'OTHER' }] })
  })

  it('validates jobs, keeps receipts private to the organisation and opens only the owner’s report PDF', async () => {
    const boss = await owner()
    const other = await owner()
    const manager = await withRole(boss, 'manager')
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address)
      values (${boss.orgId}, ${boss.id}, 'New tap', 'Test St') returning id`
    const [date] = await sql`select to_char(now() at time zone timezone, 'YYYY-MM-DD') as today from organisations where id = ${boss.orgId}`
    const add = (actor: Actor) => api.inject({ method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ category: 'MATERIALS', jobId: job.id, spentOn: date.today }) })
    expect((await add(other)).statusCode).toBe(404)
    const created = await add(manager)
    expect(created.statusCode, created.body).toBe(201)
    const expense = created.json().data.expense
    expect(expense).toMatchObject({ category: 'MATERIALS', jobId: job.id, hasReceipt: false })
    const url = `/earnings/expenses/${expense.id}/receipt`
    const put = (actor: Actor, payload: Buffer) => api.inject({ method: 'PUT', url, payload,
      headers: { ...actor.auth, 'content-type': 'application/octet-stream' } })
    const pdf = (actor: Actor) => api.inject({ method: 'POST', url: '/earnings/tax-report/export',
      headers: actor.auth, payload: { period: 'year' } })
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
    expect((await put(other, png)).statusCode).toBe(404)
    expect((await put(boss, Buffer.from('bad data'))).statusCode).toBe(422)
    expect((await pdf(manager)).statusCode).toBe(403)
    const storage = await import('../../src/services/s3.service')
    const r2 = await import('../../src/config/r2')
    vi.spyOn(r2, 'getR2Client').mockReturnValue({} as NonNullable<ReturnType<typeof r2.getR2Client>>)
    const uploads = vi.spyOn(storage, 'uploadToS3').mockImplementation(async key => key)
    const signed = vi.spyOn(storage, 'getSignedS3Url').mockResolvedValue('https://files.example.test/signed')
    try {
      expect((await put(manager, png)).statusCode).toBe(200)
      expect((await put(manager, png)).statusCode).toBe(200)
      expect(uploads).toHaveBeenCalledTimes(1)
      expect((await api.inject({ method: 'GET', url, headers: other.auth })).statusCode).toBe(404)
      const receipt = await api.inject({ method: 'GET', url, headers: boss.auth })
      expect(receipt.headers['cache-control']).toContain('no-store')
      expect(signed).toHaveBeenCalledWith(expect.stringContaining(`expenses/${boss.orgId}/${expense.id}/`), 60, expect.any(Object))
      const list = (await api.inject({ method: 'GET', url: '/earnings/expenses', headers: manager.auth })).json().data
      expect(list.expenses[0]).toMatchObject({ hasReceipt: true, jobTitle: 'New tap' })
      expect(list.expenses[0]).not.toHaveProperty('receiptFile')
      expect((await pdf(boss)).statusCode).toBe(200)
      expect(uploads.mock.calls[1]![1].subarray(0, 5).toString()).toBe('%PDF-')
      expect(signed).toHaveBeenLastCalledWith(expect.stringContaining(`tax-reports/${boss.orgId}/`), 60, expect.any(Object))
      await api.inject({ method: 'DELETE', url: `/earnings/expenses/${expense.id}`, headers: boss.auth })
      expect((await api.inject({ method: 'GET', url, headers: boss.auth })).statusCode).toBe(404)
      expect((await pdf(boss)).statusCode).toBe(409)
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('counts the final millisecond and microsecond of the Sydney month without counting adjacent payments', async () => {
    const actor = await owner()
    // Freeze the request clock too, in case the real month changes during setup.
    const now = new Date()
    vi.useFakeTimers({ toFake: ['Date'], now })
    try {
      // Compute the fixture bounds independently in PostgreSQL. JS Date would
      // truncate the sub-millisecond timestamps before they reached the table.
      await sql`
        with local_month as (
          select date_trunc('month', ${now.toISOString()}::timestamptz at time zone 'Australia/Sydney') as start_at
        ), bounds as (
          select start_at at time zone 'Australia/Sydney' as first_at,
                 (start_at + interval '1 month') at time zone 'Australia/Sydney' as next_at
          from local_month
        )
        insert into invoices (org_id, tradie_id, invoice_number, sequence_number,
          subtotal_cents, gst_cents, total_cents, status, paid_at)
        select ${actor.orgId}, ${actor.id}, 'EDGE-' || n, n, cents, 0, cents, 'PAID', paid_at
        from bounds cross join lateral (values
          (1, 100, first_at - interval '1 microsecond'),
          (2, 200, first_at),
          (3, 400, next_at - interval '1 millisecond'),
          (4, 800, next_at - interval '1 microsecond'),
          (5, 1600, next_at)
        ) payments(n, cents, paid_at)`

      const res = await api.inject({ method: 'GET', url: '/earnings/stats?period=month', headers: actor.auth })
      expect(res.statusCode, res.body).toBe(200)
      const { data } = res.json()
      expect(data).toMatchObject({ jobsCount: 3, totalEarned: 1400, netEarned: 1400, gstCollected: 0 })
      expect(data.chartData[0].amount).toBe(200)
      expect(data.chartData.at(-1).amount).toBe(1200)
    } finally {
      vi.useRealTimers()
    }
  })

  it('separates the Australian financial year from the current BAS quarter and counts zero-GST expenses', async () => {
    const actor = await owner()
    const { buildAppTaxReport } = await import('../../src/services/tax-report.service')
    const org = { orgId: actor.orgId, ownerId: actor.id, timezone: 'Australia/Brisbane', name: 'Fixture', isActive: true }
    await sql`insert into invoices (org_id, tradie_id, invoice_number, sequence_number,
      subtotal_cents, gst_cents, total_cents, status, paid_at)
      values (${actor.orgId}, ${actor.id}, 'BEFORE-FY', 1, 10000, 1000, 11000, 'PAID', '2026-06-30T13:59Z'),
             (${actor.orgId}, ${actor.id}, 'JULY', 2, 10000, 1000, 11000, 'PAID', '2026-06-30T14:01Z'),
             (${actor.orgId}, ${actor.id}, 'OCT', 3, 10000, 1000, 11000, 'PAID', '2026-09-30T14:01Z')`
    await sql`insert into expenses (org_id, supplier, amount_cents, gst_cents, spent_on)
      values (${actor.orgId}, 'July', 2200, 200, '2026-07-01'), (${actor.orgId}, 'Oct', 1100, 100, '2026-10-01'),
             (${actor.orgId}, 'Nov', 6500, 0, '2026-11-30')`
    const now = new Date('2026-11-30T03:00Z')
    const report = await buildAppTaxReport(org, 'year', now)
    expect(report).toMatchObject({
      from: '2026-07-01', to: '2026-11-30',
      totals: { incomeCents: 22000, expensesCents: 9800, gstCollectedCents: 2000, gstOnExpensesCents: 300, gstBalanceCents: 1700 },
      bas: { from: '2026-10-01', gstCollectedCents: 1000, gstOnExpensesCents: 100, basGstToPayCents: 900 },
    })
    await sql`update organisations set gst_registered = false where id = ${actor.orgId}`
    expect(await buildAppTaxReport(org, 'month', now)).toMatchObject({
      from: '2026-11-01', bas: null, empty: false, totals: { incomeCents: 0, expensesCents: 6500, gstOnExpensesCents: 0 },
    })
  })

  it('creates, lists, soft-deletes expenses with Core GST and Idempotency-Key replay', async () => {
    const actor = await owner()
    const key = randomUUID()
    const created = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody(),
    })
    expect(created.statusCode, created.body).toBe(201)
    const expense = created.json().data.expense
    expect(expense).toMatchObject({
      supplier: 'Reece Plumbing',
      amountCents: 1100,
      gstCents: 100,
      spentOn: '2026-03-15',
    })
    expect(expense).not.toHaveProperty('deletedAt')

    const replay = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody(),
    })
    expect(replay.statusCode).toBe(201)
    expect(replay.headers['idempotency-replayed']).toBe('1')
    expect(replay.json().data.expense.id).toBe(expense.id)

    const conflict = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': key },
      payload: createBody({ amountCents: 2200 }),
    })
    expect(conflict.statusCode).toBe(409)
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT')

    const listed = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    expect(listed.statusCode).toBe(200)
    expect(listed.json().data.expenses.map((e: { id: string }) => e.id)).toContain(expense.id)

    const deleted = await api.inject({
      method: 'DELETE', url: `/earnings/expenses/${expense.id}`, headers: actor.auth,
    })
    expect(deleted.statusCode).toBe(200)
    expect(deleted.json().data.deletedAt).toBeTruthy()

    const after = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    expect(after.json().data.expenses.map((e: { id: string }) => e.id)).not.toContain(expense.id)

    const [row] = await sql`select deleted_at is not null as soft from expenses where id = ${expense.id}`
    expect(row.soft).toBe(true)

    const [audit] = await sql`
      select action, changes from audit_log
      where org_id = ${actor.orgId} and entity = 'expense' and entity_id = ${expense.id} and action = 'expense.delete'
      order by at desc limit 1`
    expect(audit?.action).toBe('expense.delete')
    expect(audit?.changes).toMatchObject({ before: { id: expense.id, gstCents: 100 } })
  })

  it('isolates two orgs and ignores client gstCents', async () => {
    const a = await owner()
    const b = await owner()
    const created = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...createBody(), gstCents: 9999 },
    })
    // .strict() rejects unknown gstCents
    expect(created.statusCode).toBe(422)

    const ok = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ gstClaimable: false, amountCents: 5500 }),
    })
    expect(ok.statusCode).toBe(201)
    expect(ok.json().data.expense.gstCents).toBe(0)

    const bList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: b.auth })
    expect(bList.json().data.expenses).toEqual([])
  })

  it('allows manager create/list and forbids tradie write + manager/tradie tax-report', async () => {
    const boss = await owner()
    const manager = await withRole(boss, 'manager')
    const tradie = await withRole(boss, 'tradie')

    const managerCreate = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...manager.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ supplier: 'Bunnings' }),
    })
    expect(managerCreate.statusCode, managerCreate.body).toBe(201)

    const managerList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: manager.auth })
    expect(managerList.statusCode).toBe(200)
    expect(managerList.json().data.expenses.length).toBeGreaterThan(0)

    const tradieCreate = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...tradie.auth, 'idempotency-key': randomUUID() },
      payload: createBody(),
    })
    expect(tradieCreate.statusCode).toBe(403)

    const tradieList = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: tradie.auth })
    expect(tradieList.statusCode).toBe(403)

    const managerTax = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: manager.auth })
    expect(managerTax.statusCode).toBe(403)
    expect(managerTax.json().error.code).toBe('FORBIDDEN')

    const tradieTax = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: tradie.auth })
    expect(tradieTax.statusCode).toBe(403)

    const ownerTax = await api.inject({ method: 'GET', url: '/earnings/tax-report?period=quarter', headers: boss.auth })
    expect(ownerTax.statusCode, ownerTax.body).toBe(200)
    const report = ownerTax.json().data
    expect(report.bas).toMatchObject({
      gstOnExpensesCents: expect.any(Number),
      basGstToPayCents: expect.any(Number),
    })
    expect(report.exclusions).toEqual(expect.arrayContaining([
      'Deleted expenses are excluded',
      'GST is counted on a cash basis, from paid invoices',
    ]))
  })

  it('excludes soft-deleted expenses from BAS gstOnExpensesCents', async () => {
    const actor = await owner()
    const [tzRow] = await sql`select coalesce(timezone, 'Australia/Brisbane') as tz from organisations where id = ${actor.orgId}`
    const tz = tzRow.tz as string
    const [days] = await sql`select to_char((now() at time zone ${tz})::date, 'YYYY-MM-DD') as today`
    const spentOn = days.today as string

    const live = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ spentOn, amountCents: 1100, gstClaimable: true }),
    })
    expect(live.statusCode).toBe(201)
    const liveId = live.json().data.expense.id as string

    const doomed = await api.inject({
      method: 'POST', url: '/earnings/expenses',
      headers: { ...actor.auth, 'idempotency-key': randomUUID() },
      payload: createBody({ spentOn, amountCents: 2200, gstClaimable: true, supplier: 'Doomed' }),
    })
    expect(doomed.statusCode).toBe(201)
    const doomedId = doomed.json().data.expense.id as string
    expect(doomed.json().data.expense.gstCents).toBe(200)

    await api.inject({ method: 'DELETE', url: `/earnings/expenses/${doomedId}`, headers: actor.auth })

    const report = await api.inject({ method: 'GET', url: '/earnings/tax-report', headers: actor.auth })
    expect(report.statusCode).toBe(200)
    expect(report.json().data.bas.gstOnExpensesCents).toBe(100)

    // live row still listed
    const list = await api.inject({ method: 'GET', url: '/earnings/expenses', headers: actor.auth })
    const ids = list.json().data.expenses.map((e: { id: string }) => e.id)
    expect(ids).toContain(liveId)
    expect(ids).not.toContain(doomedId)
  })
})
