import { createHmac, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import twilio from 'twilio'
import type { DB } from '../../src/config/db'
import type { Env } from '../../src/config/env'

const provider = vi.hoisted(() => ({
  lookupCall: vi.fn(), lookupConsent: vi.fn(), deliverText: vi.fn(),
}))
vi.mock('../../src/services/sms/provider', () => provider)

const [ownerUrl, apiUrl, workerUrl] = [process.env.C1_TEST_DATABASE_URL, process.env.CORE_RUNTIME_TEST_DATABASE_URL,
  process.env.CORE_WORKER_TEST_DATABASE_URL]
const phone = '+61491570156'
const number = '+61491570157'
const origin = 'https://api.example.test'
const secret = 'separate-rotation-key-fixture-old-1'
const next = 'separate-rotation-key-fixture-new-2'
const dial = '/webhooks/twilio/missed-call'
const choice = '/webhooks/twilio/sms-choice'
const sid = (prefix: string) => prefix + randomUUID().replaceAll('-', '')
const version = 'START MISSED CALL SMS'

describe.skipIf(!ownerUrl || !apiUrl || !workerUrl)('ADR-0180 restricted Core and worker', () => {
  let owner: ReturnType<typeof postgres>
  let worker: ReturnType<typeof postgres>
  let app: FastifyInstance
  let org: string, other: string, profile: string, manager: string, env: Env
  let dispatch: () => Promise<{ sent: number }>
  let db: DB
  let redis: typeof import('../../src/utils/redis').redis
  let config: ReturnType<typeof line>
  let now: number
  const line = () => ({ orgId: org, number, verified: true, optOutVerified: true, historyReviewed: true })
  const auth = (id = profile) => ({ authorization: 'Bearer ' + env.INTERNAL_SERVICE_TOKEN,
    'x-actor-profile-id': id, 'idempotency-key': randomUUID() })
  const setting = (enabled: boolean, revision = 0, id = profile) => app.inject({ method: 'POST',
    url: `/internal/orgs/${org}/settings/missed-call-sms`, payload: { enabled, revision }, headers: auth(id) })
  const webhook = (url: string, values: Record<string, string>, valid = true) => {
    const fields = { From: phone, To: number, AccountSid: env.TWILIO_ACCOUNT_SID, ...values }
    const signature = twilio.getExpectedTwilioSignature(env.TWILIO_AUTH_TOKEN, origin + url, fields)
    return app.inject({ method: 'POST', url, payload: new URLSearchParams(fields).toString(), headers: {
      'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': valid ? signature : 'bad',
    } })
  }
  const text = (Body: string, MessageSid = sid('SM')) => webhook(choice, { Body, MessageSid })
  const call = (CallSid = sid('CA'), DialCallStatus = 'no-answer', DialCallDuration = '0') =>
    webhook(dial, { CallSid, Direction: 'inbound', DialCallStatus, DialCallDuration })
  const unsubscribe = (token: string) => app.inject({ method: 'POST', url: '/internal/sms/unsubscribe', headers: auth(), payload: { token } })
  async function register() {
    const response = await app.inject({ method: 'POST', url: '/auth/email/register',
      payload: { email: `s180-${randomUUID()}@example.test`, password: 'FixturePassword123!',
        first_name: 'Panel', last_name: 'Fixture', trade_type: 'OTHER' } })
    expect(response.statusCode, response.body).toBe(201)
    const [result] = await owner`select id, org_id, account_id from profiles where account_id = ${response.json().data.tradie_id}`
    return result
  }
  async function prepare() {
    const opt = await text(version)
    expect(opt.statusCode, opt.body).toBe(200)
    const res = await setting(true)
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json().data.active).toBe(true)
    now += 2000
    vi.setSystemTime(now)
  }
  beforeAll(async () => {
    for (const [url, role] of [[ownerUrl!, 'c1_test'], [apiUrl!, 'tm_core_api_fixture'], [workerUrl!, 'tm_core_worker_fixture']]) {
      if (new URL(url).hostname !== '127.0.0.1' || new URL(url).username !== role) throw Error('Disposable fixtures only')
    }
    owner = postgres(ownerUrl!)
    worker = postgres(workerUrl!, { prepare: false })
    vi.resetModules()
    vi.stubEnv('DATABASE_URL', apiUrl!)
    const { buildApp } = await import('../../src/app')
    env = (await import('../../src/config/env')).env
    const runtime = await import('../../src/config/db')
    await runtime.assertCoreRole('tm_core_runtime')
    db = runtime.db
    redis = (await import('../../src/utils/redis')).redis
    const { tenantSql } = await import('@tradiemate/contracts/tenant-db')
    const { dispatchTextBack } = await import('../../src/services/sms/text-back')
    const workerDb = drizzle(tenantSql(worker)) as unknown as DB
    dispatch = () => dispatchTextBack(workerDb)
    app = await buildApp()
    const user = await register()
    const colleague = await register()
    profile = user.id
    org = user.org_id
    other = colleague.org_id
    const [member] = await owner`insert into profiles (org_id,account_id,role,status,display_name)
      values (${org},${colleague.account_id},'manager','active','Dispatcher') returning id`
    manager = member.id
  })
  beforeEach(async () => {
    provider.deliverText.mockReset().mockResolvedValue('SM_ACCEPTED')
    provider.lookupConsent.mockReset().mockImplementation(() => new Date(now - 1000))
    provider.lookupCall.mockReset().mockImplementation(() => ({ phone, line: number, at: new Date(now - 500) }))
    config = line()
    Object.assign(env, { SMS_WEBHOOK_ORIGIN: origin, BUSINESS_PANEL_URL: 'https://panel.example.test',
      SMS_TEXT_BACK_LINES: JSON.stringify([config]), SMS_TEXT_BACK_ENABLED: 'true', SMS_PREFERENCE_KEYS: JSON.stringify([secret]) })
    await owner`delete from outbox where org_id = ${org} and type = 'internal.missed-call-sms'`
    await owner`delete from org_sms_preferences where org_id = ${org}`
    await owner`update organisations set timezone = 'Australia/Sydney', intake_enabled = true, intake_key = ${randomUUID()},
      intake_key_version = 1, missed_call_sms_enabled_at = null, missed_call_sms_revision = 0 where id = ${org}`
    vi.useRealTimers()
    now = new Date().setUTCHours(1, 0, 0, 0) + 86400000
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
  })
  afterAll(async () => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    await app?.close()
    await owner?.end()
    await worker?.end()
  })
  it('requires the signed schedule keyword and never retries a submitted appointment after a provider timeout', async () => {
    const [person] = await owner`insert into customers (org_id, tradie_id, name, phone)
      select ${org}, owner_id, 'Schedule fixture', ${phone} from organisations where id = ${org} returning id, tradie_id`
    await owner`update tradies set is_onboarded=true where id=${person.tradie_id}`
    const [job] = await owner`insert into jobs (org_id, tradie_id, customer_id, title, scheduled_at, assigned_profile_id)
      values (${org}, ${person.tradie_id}, ${person.id}, 'Sample appointment', now()+interval '7 days', ${profile}) returning id`
    const day = new Date(now + 10 * 86400000).toISOString().slice(0, 10)
    const url = `/internal/orgs/${org}/jobs/${job.id}/assignment`
    const move = (options: object, headers = auth(manager), check = false) => app.inject({ method: check ? 'POST' : 'PUT', url: check ? url + '/preview' : url, headers,
      payload: { profileId: manager, day, time: '09:45', timezone: 'Australia/Sydney', expectedVersion: 1, ...options } })
    const preview = async () => {
      const response = await move({}, auth(manager), true)
      expect(response.statusCode, response.body).toBe(200)
      return response.json().data.review.sms
    }
    await text('START QUOTE SMS')
    expect(await preview()).toBeUndefined()
    expect((await text('START SCHEDULE SMS')).statusCode).toBe(200)
    vi.setSystemTime(new Date(now).setUTCHours(12))
    expect(await preview()).toBeUndefined()
    vi.setSystemTime(now)
    const sms = await preview()
    expect(sms.text).toContain('9:45')
    provider.deliverText.mockRejectedValueOnce(new Error('timeout'))
    const headers = auth(manager)
    const confirm = { notifyCustomer: true, smsRevision: sms.revision }
    const response = await move(confirm, headers)
    expect(response.json().data, response.body).toEqual({ ok: true, notification: 'unknown' })
    expect((await move(confirm, headers)).json().data).toEqual(response.json().data)
    expect(provider.deliverText).toHaveBeenCalledWith(number, phone, sms.text)
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    const [stored] = await owner`select version, assigned_profile_id from jobs where id=${job.id}`
    expect(stored).toMatchObject({ version: 2, assigned_profile_id: manager })
    await owner`delete from jobs where id=${job.id}`
    await owner`delete from customers where id=${person.id}`
  })

  it('requires separate verified quote permission, sends exactly the preview and honours STOP with restricted roles', async () => {
    const [person] = await owner`insert into customers (org_id, tradie_id, name, phone)
      select ${org}, owner_id, 'Quote fixture', ${phone} from organisations where id = ${org} returning id`
    const [quote] = await owner`insert into quotes (org_id, customer_id, status, sent_at, valid_until, total_cents, gst_cents)
      values (${org}, ${person.id}, 'sent', now() - interval '4 days', current_date + 10, 12950, 0) returning id`
    const url = `/internal/orgs/${org}/quotes`
    const preview = async () => (await app.inject({ url: url + '/summary', headers: auth() })).json().data
    const send = (nudgeRevision: string) => app.inject({ method: 'POST', url: url + '/nudge',
      headers: auth(manager), payload: { quoteIds: [quote.id], nudgeRevision } })
    await text(version)
    expect((await preview()).nudgeEligibleCount).toBe(0)
    expect((await text('START QUOTE SMS')).statusCode).toBe(200)
    vi.setSystemTime(new Date(now).setUTCHours(12))
    expect(await preview()).toMatchObject({ nudgeUnavailable: 'hours', nudgeEligibleCount: 0 })
    vi.setSystemTime(now)
    env.SMS_TEXT_BACK_LINES = JSON.stringify([{ ...config, senderId: 'Sample' }])
    expect(await preview()).toMatchObject({ nudgeUnavailable: 'setup', nudgeEligibleCount: 0 })
    env.SMS_TEXT_BACK_LINES = JSON.stringify([config])
    const group = await preview()
    expect(group.nudgeEligibleCount).toBe(1)
    expect(group.nudgeRecipients[0].message).toContain('AUD $129.50')
    const sent = await send(group.nudgeRevision)
    expect(sent.statusCode, sent.body).toBe(200)
    expect(provider.deliverText).toHaveBeenCalledWith(number, phone, group.nudgeRecipients[0].message)
    await owner`update quotes set last_nudged_at = now() - interval '4 days' where id=${quote.id}`
    const again = await preview()
    expect(again.nudgeEligibleCount).toBe(1)
    expect((await text('STOP')).statusCode).toBe(200)
    expect((await send(again.nudgeRevision)).statusCode).toBe(409)
    expect((await preview()).nudgeEligibleCount).toBe(0)
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    await owner`delete from quotes where id=${quote.id}`
    await owner`delete from customers where id=${person.id}`
  })

  it('defaults off, rejects unsigned callbacks and guards owner, deployment and settings revision', async () => {
    const url = `/internal/orgs/${org}/settings/missed-call-sms`
    expect((await app.inject({ url, headers: auth(manager) })).json().data).toMatchObject({ enabled: false, active: false })
    expect((await webhook(choice, { Body: version, MessageSid: sid('SM') }, false)).statusCode).toBe(403)
    expect((await webhook(dial, { To: '+61491570158' })).statusCode).toBe(403)
    expect((await setting(true, 0, manager)).statusCode).toBe(403)
    env.SMS_TEXT_BACK_ENABLED = 'false'
    expect((await setting(true)).statusCode).toBe(409)
    env.SMS_TEXT_BACK_ENABLED = 'true'
    expect((await setting(true)).statusCode).toBe(200)
    expect((await setting(false)).statusCode).toBe(409)
    expect((await setting(false, 1)).statusCode).toBe(200)
    expect((await call()).statusCode).toBe(200)
    expect(provider.lookupCall).not.toHaveBeenCalled()
  })
  it('requires explicit consent and sends at most once under retries, concurrent workers and repeated calls', async () => {
    await text('START')
    await setting(true)
    vi.setSystemTime(now += 2000)
    expect((await call()).statusCode).toBe(200)
    expect((await dispatch()).sent).toBe(0)
    await text(version)
    vi.setSystemTime(now += 2000)
    await call(undefined, 'completed', '45')
    expect((await dispatch()).sent).toBe(0)
    const event = sid('CA')
    for (const r of await Promise.all([call(event), call(event), call(undefined, 'completed', '3')])) {
      expect(r.statusCode, r.body).toBe(200)
    }
    const pending = await owner`select payload from outbox where org_id = ${org} and type = 'internal.missed-call-sms'`
    expect(pending).toHaveLength(2)
    expect(JSON.stringify(pending)).not.toContain(phone)
    await Promise.all([dispatch(), dispatch()])
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    expect(provider.deliverText).toHaveBeenCalledWith(number, phone, expect.stringContaining('https://panel.example.test/request/'))
    expect(provider.deliverText.mock.calls[0][2]).toContain('Reply STOP')
    await call()
    expect((await dispatch()).sent).toBe(0)
    await owner`update org_sms_preferences set reserved_at = ${new Date(now - 86400000)} where org_id = ${org}`
    await call()
    expect((await dispatch()).sent).toBe(1)
  })
  it('honours STOP across profiles, queued calls, stale consent, CRM deletion, Redis loss and key rotation', async () => {
    await prepare()
    await call()
    const stopId = sid('SM')
    await text('stop', stopId)
    await text('stop', stopId)
    await text(version) // The authenticated provider date precedes STOP.
    expect((await dispatch()).sent).toBe(0)
    const { assertPanelSmsAllowed } = await import('../../src/services/sms/preferences')
    const [stored] = await owner`select * from org_sms_preferences where org_id = ${org}`
    expect(stored.stopped_at).toBeTruthy()
    expect(JSON.stringify(stored)).not.toContain(phone)
    const { withTenant } = await import('@tradiemate/contracts/tenant-db')
    const { smsPreferences } = await import('../../src/db/schema/sms-preferences')
    expect(await withTenant(other, () => db.select().from(smsPreferences))).toEqual([])
    const customer = () => owner`insert into customers (org_id,tradie_id,name,phone)
      select id,owner_id,'Imported customer','0491570156' from organisations where id = ${org}`
    await customer()
    await owner`delete from customers where org_id = ${org}`
    await customer()
    for (const id of [profile, manager]) {
      const manual = await app.inject({ method: 'POST', url: `/internal/orgs/${org}/sms`, headers: auth(id),
        payload: { to: '0491570156', body: 'Fixture response', purpose: 'enquiry_reply' } })
      expect(manual.statusCode, manual.body).toBe(409)
      expect(manual.json().error.code).toBe('SMS_OPTED_OUT')
    }
    env.SMS_PREFERENCE_KEYS = JSON.stringify([next, secret])
    await expect(assertPanelSmsAllowed(org, '0491 570 156')).rejects.toMatchObject({ code: 'SMS_OPTED_OUT' })
    await expect(assertPanelSmsAllowed(other, phone)).resolves.toBeUndefined()
    env.SMS_PREFERENCE_KEYS = JSON.stringify([secret])
    await expect(assertPanelSmsAllowed(org, phone)).rejects.toMatchObject({ code: 'SMS_UNAVAILABLE' })
    env.SMS_PREFERENCE_KEYS = JSON.stringify([next, secret])
    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    const status = vi.spyOn(redis, 'status', 'get').mockReturnValue('end')
    try {
      await expect(sendTransactionalSms({ orgId: org, purpose: 'enquiry_reply', to: phone, body: 'test' }))
        .rejects.toMatchObject({ code: 'SMS_UNAVAILABLE' })
    } finally { status.mockRestore() }
    vi.setSystemTime(now += 5000)
    await text(version)
    await call()
    expect((await dispatch()).sent).toBe(1)
  })
  it('keeps unsubscribe valid for 30 days without a session even when disabled, rejects edits and expiry', async () => {
    env.SMS_TEXT_BACK_LINES = JSON.stringify([{ ...config, senderId: 'DemoTrade' }])
    await prepare()
    await call()
    expect((await dispatch()).sent).toBe(1)
    const body = provider.deliverText.mock.calls[0][2] as string
    expect(body).toContain('Replies not supported. Opt out any time: https://panel.example.test/sms/unsubscribe#')
    const token = body.split('#')[1]
    expect(token).not.toContain(phone)
    env.SMS_TEXT_BACK_ENABLED = 'false'
    env.SMS_PREFERENCE_KEYS = JSON.stringify([next, secret])
    vi.setSystemTime(now + 30 * 86400000)
    expect((await unsubscribe(token + 'x')).statusCode).toBe(422)
    for (let n = 0; n < 2; n++) expect((await unsubscribe(token)).json().data).toEqual({ stopped: true })
    const [row] = await owner`select stop_source from org_sms_preferences where org_id = ${org}`
    expect(row.stop_source).toBe('link')
    const initial = now
    vi.setSystemTime(now += 30 * 86400000 + 4000)
    await text(version)
    expect((await unsubscribe(token)).statusCode).toBe(200)
    const [updated] = await owner`select stopped_at, consent_at from org_sms_preferences where org_id = ${org}`
    expect(updated.stopped_at.getTime()).toBeGreaterThan(updated.consent_at.getTime())
    vi.setSystemTime(initial + 32 * 86400000)
    expect((await unsubscribe(token)).statusCode).toBe(422)
  })
  it('retains the legacy local-number block at queue and handoff without accepting a later replay', async () => {
    await prepare()
    const hash = createHmac('sha256', env.JWT_SECRET).update(org + ':0491570156').digest('hex')
    const key = 'sms:optout:' + org + ':' + hash
    const event = sid('CA')
    await call()
    await redis.set(key, '1', 'EX', 120)
    try {
      expect((await call(event)).statusCode).toBe(200)
      expect((await dispatch()).sent).toBe(0)
    } finally { await redis.del(key) }
    await call(event)
    expect((await dispatch()).sent).toBe(0)
    expect(provider.deliverText).not.toHaveBeenCalled()
  })
  it('honours signed STOP even after the owner turns the switch off', async () => {
    await prepare()
    await call()
    await setting(false, 1)
    expect((await text('STOP')).statusCode).toBe(200)
    expect((await setting(true, 2)).statusCode).toBe(200)
    vi.setSystemTime(now += 3000)
    await call()
    expect((await dispatch()).sent).toBe(0)
    expect(provider.deliverText).not.toHaveBeenCalled()
  })
  it.each(['rotate', 'revoke', 'switch', 'expired', 'unverified', 'quiet', 'timezone'] as const)(
    'rechecks %s before handoff', async reason => {
      await prepare()
      await call()
      if (reason === 'rotate') await owner`update organisations set intake_key_version=2 where id=${org}`
      if (reason === 'revoke') await owner`update organisations set intake_enabled=false where id=${org}`
      if (reason === 'switch') { await setting(false, 1); await setting(true, 2) }
      if (reason === 'expired') vi.setSystemTime(now += 360000)
      if (reason === 'unverified') env.SMS_TEXT_BACK_LINES = JSON.stringify([{ ...config, verified: false }])
      if (reason === 'quiet') await owner`update organisations set timezone='Europe/London' where id=${org}`
      if (reason === 'timezone') await owner`update organisations set timezone=null where id=${org}`
      expect((await dispatch()).sent).toBe(0)
      expect(provider.deliverText).not.toHaveBeenCalled()
    })
  it('blocks uncertain handoffs beyond 24 hours without leaking a provider error or retrying', async () => {
    provider.deliverText.mockRejectedValueOnce(Error('provider timeout'))
    await prepare()
    await call()
    await dispatch()
    await owner`update org_sms_preferences set reserved_at = ${new Date(now - 86401000)} where org_id = ${org}`
    await call()
    await dispatch()
    expect(provider.deliverText).toHaveBeenCalledTimes(1)
    const [row] = await owner`select uncertain_id from org_sms_preferences where org_id = ${org}`
    expect(row.uncertain_id).toBeTruthy()
  })
})
