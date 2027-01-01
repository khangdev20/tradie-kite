import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import postgres from 'postgres'
import twilio from 'twilio'
import type { Env } from '../../src/config/env'
import type { RepeatRow } from '@tradiemate/contracts'

const provider = vi.hoisted(() => ({ lookupConsent: vi.fn(), deliverText: vi.fn() }))
vi.mock('../../src/services/sms/provider', () => provider)
const ownerUrl = process.env.C1_TEST_DATABASE_URL
const runtimeUrl = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const phone = '+61491570156', number = '+61491570157'
const origin = 'https://api.example.test'
const day = 86_400_000

describe.skipIf(!ownerUrl || !runtimeUrl)('ADR-0173 repeat work and receivables', () => {
  let sql: ReturnType<typeof postgres>
  let app: FastifyInstance
  let org: string, actor: string, manager: string, account: string, member: string, env: Env
  let now: number
  const auth = (id = actor) => ({ authorization: 'Bearer ' + env.INTERNAL_SERVICE_TOKEN,
    'x-actor-profile-id': id, 'idempotency-key': randomUUID() })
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
    await sql`update organisations set timezone='Australia/Sydney', name='Sample Plumbing' where id=${org}`
  })
  afterAll(async () => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    await app?.close()
    await sql?.end()
  })

  const endpoint = (path: string, id = manager, body?: object, key = randomUUID()) =>
    app.inject({ url: '/internal/orgs/' + org + '/' + path, method: body ? 'POST' : 'GET',
      headers: { ...auth(id), 'idempotency-key': key }, payload: body })
  const board = async (view: string, id = manager): Promise<RepeatRow[]> => {
    const res = await endpoint('insights/repeat?view=' + view, id)
    expect(res.statusCode, res.body).toBe(200)
    return res.json().data.rows
  }
  const post = (body: object, key = randomUUID()) => endpoint('insights/repeat', manager, body, key)
  const ref = ({ id, revision }: RepeatRow) => ({ id, revision })
  async function customer(name: string, tel = phone) {
    const [person] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${org},${account},${name},${tel}) returning id`
    return person.id
  }
  async function recurring(name: string, tel = phone) {
    const person = await customer(name, tel)
    const [job] = await sql`insert into jobs(org_id,tradie_id,customer_id,title,status,completed_at)
      values (${org},${account},${person},${name},'COMPLETED',now()-interval '48 days') returning id`
    const source = (await board('history')).find(row => row.id === job.id)!
    const command = { action: 'cycle', ...ref(source), cycle: { service: 'Grease trap', days: 42 } }
    const saved = await post(command)
    expect(saved.statusCode, saved.body).toBe(200)
    expect((await post(command)).statusCode).toBe(409)
    return { person, id: job.id }
  }

  it('previews a batch, creates each draft once, and moves it to waiting without inventing a time', async () => {
    const first = await recurring('Service A')
    const second = await recurring('Service B', '+61491570160')
    const due = await board('due')
    expect(due).toHaveLength(2)
    expect(due[0]).toMatchObject({ days: 42, service: 'Grease trap', state: 'no_consent', canDraft: true })
    const batch = { action: 'draft', view: 'due', rows: due.map(ref) }
    const key = randomUUID()
    const results = await Promise.all([post(batch, key), post(batch, key)])
    for (const r of results) {
      expect(r.statusCode, r.body).toBe(200)
      expect(r.json().data.changed).toBe(2)
    }
    expect((await post(batch)).statusCode).toBe(409)
    expect(await board('due')).toEqual([])
    const drafts = await board('drafts', actor)
    expect(drafts).toHaveLength(2)
    expect(await sql`select last_job_at from customers where id in (${first.person},${second.person})`)
      .toEqual([{ last_job_at: null }, { last_job_at: null }])
    const move = { action: 'schedule', ...ref(drafts[0]) }
    expect((await post(move)).statusCode).toBe(200)
    expect((await post(move)).statusCode).toBe(409)
    expect(await sql`select status,scheduled_at from jobs where id=${drafts[0].id}`).toEqual([{ status: 'UPCOMING', scheduled_at: null }])
    expect(provider.deliverText).not.toHaveBeenCalled()
  })

  it('selects the top quiet customers privately and rejects stale previews and cross-tenant actors', async () => {
    const person = await customer('Quiet account')
    const recent = await customer('Recent account')
    await sql`update customers set last_job_at=now()-interval '12 months',total_spent_cents=198765 where id=${person}`
    await sql`update customers set last_job_at=now()-interval '11 months',total_spent_cents=250000 where id=${recent}`
    const rows = await board('quiet')
    expect(rows.map(r => r.customer)).toEqual(['Quiet account'])
    expect(JSON.stringify(rows)).not.toMatch(/198765|spent|revenue|paidCents/i)
    const [foreign] = await sql`select id from profiles where account_id=${member} and org_id<>${org}`
    expect((await endpoint('insights/repeat?view=history', foreign.id)).statusCode).toBe(403)
    await sql`update customers set last_job_at=now() where id=${person}`
    expect((await post({ action: 'draft', view: 'quiet', rows: rows.map(ref) })).statusCode).toBe(409)
  })

  it('requires specific consent and the reviewed contact, honours STOP and does not replay an uncertain SMS', async () => {
    const source = await recurring('Annual visit')
    const row = async () => (await board('due')).find(r => r.id === source.id)!
    await choice('START QUOTE SMS')
    expect((await row()).state).toBe('no_consent')
    await choice('START SERVICE SMS')
    const before = await row()
    expect(before.state).toBe('ready')
    expect(before.sms).toContain('Reply STOP')
    expect(before.segments).toBeGreaterThan(0)
    const batch = { action: 'sms', view: 'due', rows: [ref(before)] }
    await choice('STOP')
    expect((await row()).state).toBe('stopped')
    expect((await post(batch)).statusCode).toBe(409)
    expect((await post({ ...batch, action: 'draft', rows: [ref(await row())] })).statusCode).toBe(409)
    now += 2000
    vi.setSystemTime(now)
    await choice('START SERVICE SMS')
    vi.setSystemTime(now + 12 * 3600000)
    expect((await row()).state).toBe('quiet_hours')
    vi.setSystemTime(now)
    const current = await row()
    const message = { ...batch, rows: [ref(current)] }
    const key = randomUUID()
    provider.deliverText.mockRejectedValueOnce(new Error('timeout'))
    const result = await post(message, key)
    expect(result.statusCode, result.body).toBe(200)
    expect(result.json().data).toEqual({ changed: 0, uncertain: 1, skipped: 0 })
    expect((await post(message, key)).json().data.uncertain).toBe(1)
    expect((await post(message)).statusCode).toBe(409)
    expect(provider.deliverText).toHaveBeenCalledExactlyOnceWith(number, phone, current.sms)
  })

  it('honours a previously issued unsubscribe link after service-only reconsent', async () => {
    const { unsubscribeToken, unsubscribe } = await import('../../src/services/sms/preferences')
    const person = await customer('Unsubscribe test')
    await sql`update customers set last_job_at=now()-interval '14 months',total_spent_cents=24200 where id=${person}`
    await choice('STOP')
    const [pref] = await sql`select id from org_sms_preferences where org_id=${org}`
    const link = unsubscribeToken(org, pref.id)
    now += 3000
    vi.setSystemTime(now)
    await choice('START SERVICE SMS')
    const current = async () => (await board('quiet')).find(row => row.id === person)?.state
    expect(await current()).toBe('ready')
    await unsubscribe(link)
    expect(await current()).toBe('stopped')
  })

  it('lets an unshared service change interval without changing other jobs', async () => {
    const first = await recurring('Interval change', '+61491570163')
    const cycle = async (service: string, days: number) => {
      const source = (await board('history')).find(row => row.id === first.id)!
      return post({ action: 'cycle', ...ref(source), cycle: { service, days } })
    }
    await recurring('Shared interval', '+61491570164')
    expect((await cycle('Grease trap', 90)).statusCode).toBe(409)
    expect((await cycle('Filter maintenance', 90)).statusCode).toBe(200)
    expect((await cycle('Filter maintenance', 42)).statusCode).toBe(200)
    expect((await board('due')).find(r => r.id === first.id)?.days).toBe(42)
  })

  it('looks up service preferences in the current tenant and sends a confirmed quiet customer invitation once', async () => {
    const person = await customer('Returning')
    await sql`update customers set last_job_at=now()-interval '18 months',total_spent_cents=42000 where id=${person}`
    await choice('START SERVICE SMS')
    const record = (await board('quiet')).find(r => r.id === person)!
    const batch = { action: 'sms', view: 'quiet', rows: [ref(record)] }
    const res = await post(batch)
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json().data.changed).toBe(1)
    expect(provider.deliverText).toHaveBeenCalledExactlyOnceWith(number, phone, record.sms)
    expect((await board('quiet')).find(r => r.id === person)?.state).toBe('sent')
    expect((await post(batch)).statusCode).toBe(409)
  })

  it('uses Sydney dates through the DST midnight across lists, customers, summary and overview, and restricts collections', async () => {
    const person = await customer('Balances')
    const due = '2027-04-03T13:30:00Z'
    vi.setSystemTime(new Date('2027-04-04T13:59:59Z'))
    const rows = await sql`insert into invoices(org_id,tradie_id,customer_id,invoice_number,sequence_number,
      status,subtotal_cents,gst_cents,total_cents,paid_cents,due_at)
      select ${org},${account},${person},'BAL-'||n,n,st::invoice_status,10000,1000,11000,paid,${due}
      from (values (1,'OVERDUE',1000),(2,'SENT',0),(3,'SENT',11000),(4,'DRAFT',0),(5,'PAID',11000),(6,'VOID',0)) t(n,st,paid)
      returning id,invoice_number`
    const balance = rows.find(r => r.invoice_number === 'BAL-1')!.id
    const paid = rows.find(r => r.invoice_number === 'BAL-5')!.id
    const get = async (path: string, profile = actor) => {
      const res = await endpoint(path, profile)
      expect(res.statusCode, res.body).toBe(200)
      return res.json().data
    }
    for (const path of ['reports?period=month', 'payments/summary', 'payments/invoices', 'payments/invoices/' + balance]) {
      expect((await endpoint(path)).statusCode).toBe(403)
    }
    const page = await get('payments/receivables', manager)
    expect(page.items).toHaveLength(2)
    expect(page.items.find((r: { id: string }) => r.id === balance)).toMatchObject({ owedCents: 10000, overdue: false })
    expect(JSON.stringify(page)).not.toMatch(/totalCents|paidCents|payout|basCents|gst|BAL-5/i)
    expect((await get('payments/invoices?status=OVERDUE')).items).toHaveLength(0)
    expect((await get('payments/summary')).overdueCents).toBe(0)
    expect((await get('customers/' + person)).overdueCents).toBe(0)
    expect((await get('overview')).money.overdueCount).toBe(0)
    const link = (id: string, cents: number) => endpoint('payments/invoices/' + id + '/link', manager, { expectedOutstandingCents: cents })
    expect((await link(paid, 0)).statusCode).toBe(404)
    expect((await link(balance, 11000)).statusCode).toBe(409)
    expect((await link(balance, 10000)).statusCode).toBe(200)
    vi.setSystemTime(new Date('2027-04-04T14:00:00Z'))
    expect((await get('payments/receivables?overdue=true', manager)).items).toHaveLength(2)
    expect((await get('payments/invoices?status=OVERDUE')).items).toHaveLength(2)
    expect((await get('payments/summary')).overdueCents).toBe(21000)
    expect((await get('customers/' + person)).overdueCents).toBe(21000)
    expect((await get('overview')).money.overdueCount).toBe(2)
    vi.setSystemTime(new Date('2027-04-05T01:00:00Z'))
    const send = () => endpoint('payments/invoices/' + balance + '/remind', manager, { expectedOutstandingCents: 10000 })
    const result = await send()
    expect(result.statusCode, result.body).toBe(200)
    const refreshed = await get('payments/receivables', manager)
    expect(refreshed.items.find((r: {id:string}) => r.id === balance).lastRemindedAt).toBeTruthy()
    await sql`update invoices set status='PAID', paid_cents=11000 where id=${balance}`
    expect((await send()).statusCode).toBe(409)
    expect((await get('payments/receivables', manager)).items).toHaveLength(1)
  })
})
