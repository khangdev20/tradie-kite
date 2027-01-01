import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import postgres from 'postgres'
import twilio from 'twilio'
import type { Env } from '../../src/config/env'
import type { ComplianceList } from '@tradiemate/contracts'

const provider = vi.hoisted(() => ({ lookupConsent: vi.fn(), deliverText: vi.fn() }))
vi.mock('../../src/services/sms/provider', () => provider)
const ownerUrl = process.env.C1_TEST_DATABASE_URL
const runtimeUrl = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const phone = '+61491570156', number = '+61491570157'
const origin = 'https://api.example.test'
const google = 'https://g.page/r/sample/review'
const day = 86_400_000

describe.skipIf(!ownerUrl || !runtimeUrl)('ADR-0173 compliance and paid invoice invitations', () => {
  let sql: ReturnType<typeof postgres>
  let app: FastifyInstance
  let org: string, actor: string, manager: string, account: string, member: string, env: Env
  let now: number, seq = 0
  const auth = (id = actor) => ({ authorization: 'Bearer ' + env.INTERNAL_SERVICE_TOKEN,
    'x-actor-profile-id': id, 'idempotency-key': randomUUID() })
  const run = async () => {
    const response = await app.inject({ method: 'POST', url: '/internal/reviews/dispatch', headers: auth() })
    expect(response.statusCode, response.body).toBe(200)
    return response.json().data.submitted
  }
  const settings = (enabled: boolean, googleReviewUrl: string | null = null, revision = 0, id = actor) =>
    app.inject({ method: 'POST', url: '/internal/orgs/' + org + '/settings/review-requests',
      headers: auth(id), payload: { enabled, googleReviewUrl, revision } })
  async function choice(Body: string) {
    const url = '/webhooks/twilio/sms-choice'
    const fields = { From: phone, To: number, AccountSid: env.TWILIO_ACCOUNT_SID, Body, MessageSid: 'SM' + randomUUID().replaceAll('-', '') }
    const signature = twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, origin + url, fields)
    const res = await app.inject({ method: 'POST', url, payload: new URLSearchParams(fields).toString(), headers: {
      'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': signature,
    } })
    expect(res.statusCode, res.body).toBe(200)
  }
  async function register() {
    const response = await app.inject({ method: 'POST', url: '/auth/email/register',
      payload: { email: `s173-${randomUUID()}@example.test`, password: 'FixturePassword123!',
        first_name: 'Panel', last_name: 'Fixture', trade_type: 'OTHER' } })
    expect(response.statusCode, response.body).toBe(201)
    const [result] = await sql`select id, org_id, account_id from profiles where account_id = ${response.json().data.tradie_id}`
    return result
  }
  beforeAll(async () => {
    for (const [url, role] of [[ownerUrl!, 'c1_test'], [runtimeUrl!, 'tm_core_api_fixture']]) {
      if (new URL(url).hostname !== '127.0.0.1' || new URL(url).username !== role) throw Error('Disposable fixtures only')
    }
    sql = postgres(ownerUrl!)
    vi.resetModules()
    vi.stubEnv('DATABASE_URL', runtimeUrl!)
    const { buildApp } = await import('../../src/app')
    env = (await import('../../src/config/env')).env
    await (await import('../../src/config/db')).assertCoreRole('tm_core_runtime')
    app = await buildApp()
    const user = await register()
    actor = user.id
    account = user.account_id
    org = user.org_id
    member = (await register()).account_id
    const [row] = await sql`insert into profiles (org_id,account_id,role,status,display_name)
      values (${org},${member},'manager','active','Dispatcher') returning id`
    manager = row.id
    await sql`update tradies set is_onboarded=true where id=${account}`
  })
  beforeEach(async () => {
    vi.useRealTimers()
    now = new Date().setUTCHours(1, 0, 0, 0) + day
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    provider.deliverText.mockReset().mockResolvedValue('SM_ACCEPTED')
    provider.lookupConsent.mockReset().mockImplementation(() => new Date(now - 1000))
    Object.assign(env, { WEB_APP_URL: 'https://web.example.test', SMS_WEBHOOK_ORIGIN: origin,
      SMS_TEXT_BACK_LINES: JSON.stringify([{ orgId: org, number, verified: true, optOutVerified: true, historyReviewed: true }]),
      SMS_REVIEW_AUTOMATION_ENABLED: 'true', SMS_PREFERENCE_KEYS: JSON.stringify(['separate-rotation-key-fixture-old-1']) })
    await sql`delete from org_sms_preferences where org_id = ${org}`
    await sql`update organisations set timezone='Australia/Sydney', auto_review_enabled_at=null,
      review_settings_revision=0,google_review_url=null where id=${org}`
  })
  afterAll(async () => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    await app?.close()
    await sql?.end()
  })

  async function list(id = actor): Promise<ComplianceList['profiles']> {
    const result = await app.inject({ url: '/internal/orgs/' + org + '/compliance', headers: auth(id) })
    expect(result.statusCode, result.body).toBe(200)
    return result.json().data.profiles
  }
  const write = (id: string, revision: string, action = 'issue', headers = auth()) => app.inject({
    method: 'POST', url: '/internal/orgs/' + org + '/compliance/' + id, headers, payload: { action, revision },
  })
  const read = (token: string, pdf = false) => app.inject({ url: '/public/compliance' + (pdf ? '/pdf' : ''),
    headers: { 'x-customer-link': token } })

  it('masks numbers, checks permissions, replaces, revalidates and revokes both live and PDF access', async () => {
    const [document] = await sql`insert into trade_documents (tradie_id,doc_type,status,doc_number,storage_path,expires_at)
      values (${account},'TRADE_LICENCE','VERIFIED','LIC87654321','private-path', now()+interval '1 year'),
      (${account},'WHITE_CARD','VERIFIED','private','file',now()-interval '1 day'),
      (${account},'WHITE_CARD','PENDING','private','file',now()+interval '4 days'),
      (${account},'OTHER','VERIFIED','private','file',now()+interval '4 days') returning id`
    const profile = async () => (await list()).find(p => p.profileId === actor)!
    const record = await profile()
    expect(record.documents).toHaveLength(1)
    expect((await write(actor, record.revision, 'issue', auth(manager))).statusCode).toBe(404)
    const headers = auth()
    const response = await write(actor, record.revision, 'issue', headers)
    expect(response.statusCode).toBe(200)
    const url = new URL(response.json().data.url)
    expect(url.origin + url.pathname).toBe('https://web.example.test/compliance')
    const first = url.hash.slice(1)
    expect((await write(actor, record.revision, 'issue', headers)).statusCode).toBe(409)
    expect((await write(actor, record.revision)).statusCode).toBe(409)
    const result = await read(first)
    expect(result.statusCode, result.body).toBe(200)
    expect(result.headers['cache-control']).toContain('no-store')
    expect(result.body).not.toMatch(/private|profileId|revision|LIC876|storage|token/)
    expect(result.json().data.documents[0].number).toBe('**** 4321')
    const pdf = await read(first, true)
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF')
    const second = new URL((await write(actor, (await profile()).revision)).json().data.url).hash.slice(1)
    expect((await read(first)).statusCode).toBe(404)
    await sql`update trade_documents set expires_at=now() where id=${document.id}`
    expect((await read(second, true)).statusCode).toBe(404)
    expect((await write(actor, (await profile()).revision, 'revoke')).statusCode).toBe(200)
    await sql`update trade_documents set expires_at=now()+interval '1 year' where id=${document.id}`
    expect((await read(second)).statusCode).toBe(404)
  })

  it('shares a manager’s own approved documents only while the organisation grant exists', async () => {
    const [doc] = await sql`insert into trade_documents (tradie_id,doc_type,status,expires_at)
      values (${member},'WHITE_CARD','VERIFIED',now()+interval '5 days') returning id`
    const rows = await list(manager)
    expect(rows).toHaveLength(1)
    expect(rows[0].documents).toEqual([])
    await sql`insert into profile_document_shares(org_id,profile_id,document_id) values (${org},${manager},${doc.id})`
    const res = await write(manager, (await list(manager))[0].revision, 'issue', auth(manager))
    expect(res.statusCode).toBe(200)
    const token = new URL(res.json().data.url).hash.slice(1)
    expect((await read(token)).statusCode).toBe(200)
    await sql`delete from profile_document_shares where document_id=${doc.id}`
    expect((await read(token)).statusCode).toBe(404)
  })

  async function pay() {
    const { PaymentService } = await import('../../src/services/payment.service')
    const { withTenant } = await import('@tradiemate/contracts/tenant-db')
    const [person] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${org},${account},'Fixture',${phone}) returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title,status)
      values (${org}, ${account}, ${person.id}, 'Sample appointment','COMPLETED') returning id`
    seq++
    const [row] = await sql`insert into invoices (org_id, tradie_id, customer_id, job_id, invoice_number, sequence_number,
      status,subtotal_cents,gst_cents,total_cents) values (${org},${account},${person.id},${job.id},${'R-'+seq},${seq},
      'SENT',1000,100,1100) returning id`
    const settle = () => withTenant(org, () => PaymentService.markInvoicePaid({ orgId: org, invoiceId: row.id,
      source: 'client', method: 'CASH', requestId: randomUUID(), profileId: actor }))
    const result = await settle()
    expect((await settle()).alreadyPaid).toBe(true)
    return result.invoice
  }

  it('requires an owner, trusted URL and live worker, ignores old settlements and submits just once after 48 hours', async () => {
    const { redis } = await import('../../src/utils/redis')
    await redis.del('worker:review-requests:v1')
    expect((await settings(true)).statusCode).toBe(409)
    expect((await pay()).reviewState).toBeNull()
    await run()
    expect((await settings(true, google, 0, manager)).statusCode).toBe(403)
    expect((await settings(true, 'https://google.com.evil.test/maps/place/foo')).statusCode).toBe(422)
    expect((await settings(true, google)).statusCode).toBe(200)
    expect((await settings(false)).statusCode).toBe(409)
    await choice('START REVIEW SMS')
    const invoice = await pay()
    expect(invoice.reviewDueAt?.getTime()).toBe(now + day * 2)
    vi.setSystemTime(now + day * 2 - 1)
    expect(await run()).toBe(0)
    vi.setSystemTime(now + day * 2)
    await Promise.all([run(), run()])
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    expect(provider.deliverText).toHaveBeenCalledWith(number, phone, expect.stringContaining('Google ' + google + '\nReply STOP'))
    expect(await run()).toBe(0)
  })

  it('honours quiet hours and never retries an unconfirmed TradieKite request', async () => {
    await run()
    expect((await settings(true)).statusCode).toBe(200)
    await choice('START REVIEW SMS')
    await pay()
    provider.deliverText.mockRejectedValueOnce(new Error('timeout'))
    vi.setSystemTime(now + day * 2 + 11 * 3600000)
    expect(await run()).toBe(0)
    expect(provider.deliverText).not.toHaveBeenCalled()
    vi.setSystemTime(now + day * 3)
    await run()
    await run()
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    expect(provider.deliverText.mock.calls[0][2]).toContain('TradieKite https://web.example.test/review#')
    const [row] = await sql`select review_state from invoices where org_id=${org} and sequence_number=${seq}`
    expect(row.review_state).toBe('claimed')
  })

  it('rejects conflicting owner changes and expired links', async () => {
    const results = await Promise.all([settings(false, null), settings(false, google)])
    expect(results.map(r => r.statusCode).sort()).toEqual([200, 409])
    await sql`insert into trade_documents (tradie_id,doc_type,status,expires_at)
      values (${account},'TRADE_LICENCE','VERIFIED',now()+interval '1 year')`
    const record = (await list()).find(p => p.profileId === actor)!
    const result = await write(actor, record.revision)
    expect(result.statusCode).toBe(200)
    const token = new URL(result.json().data.url).hash.slice(1)
    await sql`update customer_link_tokens set created_at=now()-interval '2 days', expires_at=now()-interval '1 day'
      where profile_id=${actor} and revoked_at is null`
    expect((await read(token)).statusCode).toBe(404)
    expect((await read(token, true)).statusCode).toBe(404)
  })

  it.each(['other consent', 'STOP', 'phone change', 'disable', 'already reviewed', 'outstanding balance'])('suppresses delivery on %s', async reason => {
    await run()
    expect((await settings(true)).statusCode).toBe(200)
    await choice(reason === 'other consent' ? 'START QUOTE SMS' : 'START REVIEW SMS')
    const invoice = await pay()
    if (reason === 'already reviewed') await sql`insert into reviews(org_id, job_id, tradie_id, customer_id, rating)
      values (${org},${invoice.jobId},${account},${invoice.customerId},4)`
    if (reason === 'outstanding balance') await sql`update invoices set paid_cents=0,status='SENT' where id=${invoice.id}`
    if (reason === 'STOP') await choice('STOP')
    if (reason === 'disable') expect((await settings(false, null, 1)).statusCode).toBe(200)
    if (reason === 'phone change') await sql`update customers set phone='+61491570158' where id=${invoice.customerId}`
    vi.setSystemTime(now + day * 2)
    expect(await run()).toBe(0)
    expect(provider.deliverText).not.toHaveBeenCalled()
    const [row] = await sql`select review_state from invoices where id=${invoice.id}`
    expect(row.review_state).toBe('suppressed')
  })
})
