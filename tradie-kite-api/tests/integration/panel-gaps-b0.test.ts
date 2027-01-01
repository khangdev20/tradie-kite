import { createHash, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * ADR-0042 step B0: Core defects D6 (nudge count), D9 (review customer name), D13 (idempotency in progress).
 * Runs only against the disposable loopback database (role c1_test).
 */
const sms = vi.hoisted(() => ({ send: vi.fn(), blocked: false }))
vi.mock('../../src/services/sms.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/services/sms.service')>()),
  sendTransactionalSms: async (input: { beforeQuoteSend: () => Promise<string>; beforeScheduleSend?: () => Promise<string> }) => {
    if (sms.blocked) { sms.blocked = false; throw new (await import('../../src/utils/errors')).AppError('Quiet hours.', 409, 'SMS_QUIET_HOURS') }
    await (input.beforeScheduleSend ?? input.beforeQuoteSend)()
    return sms.send(input)
  },
}))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('ADR-0042 B0 Core defects', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let headers: Record<string, string>

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 2 })
    const { env } = await import('../../src/config/env')
    env.SMS_PREFERENCE_KEYS = JSON.stringify(['quote-preferences-for-integration-tests-only'])
    env.SMS_WEBHOOK_ORIGIN = 'https://hooks.example.test'
    headers = { authorization: `Bearer ${env.INTERNAL_SERVICE_TOKEN}` }
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    vi.useRealTimers()
    await api?.close()
    await sql?.end()
  })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date().setUTCHours(2, 0, 0, 0))
    sms.send.mockReset()
    sms.send.mockImplementation(async () => ({ messageId: `SM${randomUUID().replace(/-/g, '')}` }))
  })

  async function org() {
    const registered = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `b0-${randomUUID()}@example.test`, password: 'LocalB0Fixture123!',
        first_name: 'Bee', last_name: 'Zero', trade_type: 'OTHER' },
    })
    expect(registered.statusCode, registered.body).toBe(201)
    const accountId = registered.json().data.tradie_id as string
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    const { env } = await import('../../src/config/env')
    env.SMS_TEXT_BACK_LINES = JSON.stringify([{ orgId: profile.org_id, number: '+61491570158',
      verified: true, optOutVerified: true, historyReviewed: true }])
    const { inboundChoice } = await import('../../src/services/sms/preferences')
    await inboundChoice(profile.org_id, '+61400111222', randomUUID(), new Date(), 'quote_nudge')
    await sql`update organisations set timezone='Australia/Sydney' where id=${profile.org_id}`
    return { accountId, orgId: profile.org_id as string, profileId: profile.id as string }
  }

  async function customerAndJob(o: { accountId: string; orgId: string }, name: string) {
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${o.orgId}, ${o.accountId}, ${name}, '0400111222') returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${o.orgId}, ${o.accountId}, ${customer.id}, 'Leaking tap', '1 Test St') returning id`
    return { customerId: customer.id as string, jobId: job.id as string }
  }

  async function quote(orgId: string, customerId: string, status: string, ageDays: number, validUntil: string | null = '2099-12-31') {
    const [row] = await sql`insert into quotes (org_id, customer_id, status, total_cents, gst_cents, valid_until, created_at)
      values (${orgId}, ${customerId}, ${status}, 110000, 10000, ${validUntil}, now() - make_interval(days => ${ageDays}))
      returning id`
    if (status === 'sent') {
      await sql`update quotes set sent_at = now() - make_interval(days => ${ageDays}) where id = ${row.id}`
      await sql`insert into quote_events (org_id, quote_id, kind, at)
        values (${orgId}, ${row.id}, 'sent', now() - make_interval(days => ${ageDays}))`
    }
    return row.id as string
  }

  type Business = Awaited<ReturnType<typeof org>>
  const selections = new Map<string, string[]>()
  async function preview(o: Business) {
    const res = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}/quotes/summary`, headers })
    expect(res.statusCode, res.body).toBe(200)
    const data = res.json().data
    selections.set(data.nudgeRevision, data.nudgeRecipients.map((r: {quoteId: string}) => r.quoteId))
    return data as { nudgeRevision: string; nudgeRecipients: { quoteId: string; customerName: string; message: string; reference: string; segments: number }[]; nudgeEligibleCount: number }
  }
  const nudge = (o: Business, key: string, nudgeRevision: string, quoteIds = selections.get(nudgeRevision) ?? [randomUUID()]) => api.inject({
    method: 'POST', url: `/internal/orgs/${o.orgId}/quotes/nudge`,
    headers: { ...headers, 'idempotency-key': key, 'x-actor-profile-id': o.profileId }, payload: { nudgeRevision, quoteIds },
  })

  it('D9: a review stored without customer_id shows the job customer name', async () => {
    const o = await org()
    const { jobId } = await customerAndJob(o, 'Priya Shah')
    await sql`insert into reviews (org_id, tradie_id, job_id, rating, body, source)
      values (${o.orgId}, ${o.accountId}, ${jobId}, 5, 'Quick and tidy.', 'in_app')`

    const res = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}/reviews`, headers })
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json().data.items).toEqual([expect.objectContaining({ customerName: 'Priya Shah' })])
  })

  it('checks the worker heartbeat, permission, shared 3/7 day schedule and reservation again before SMS', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Test')
    const { dispatchQuoteReminders } = await import('../../src/services/quote-reminders')
    const { env } = await import('../../src/config/env')
    const { redis } = await import('../../src/utils/redis')
    const id = await quote(o.orgId, customerId, 'sent', 2)
    const set = async (autoNudgeEnabled: boolean) => {
      const [row] = await sql`select updated_at from quotes where id = ${id}`
      return api.inject({ method: 'POST', url: `/internal/orgs/${o.orgId}/quotes/${id}/sent`,
        headers: { ...headers, 'idempotency-key': randomUUID(), 'x-actor-profile-id': o.profileId },
        payload: { updatedAt: row.updated_at.toISOString(), autoNudgeEnabled } })
    }
    await sql`update tradies set is_onboarded=true where id=${o.accountId}`
    await redis.del('worker:quote-reminders:v1')
    env.SMS_QUOTE_AUTOMATION_ENABLED = 'true'
    try {
      expect((await set(true)).statusCode).toBe(409)
      expect(await dispatchQuoteReminders()).toBe(0)
      const enabled = await set(true)
      expect(enabled.statusCode, enabled.body).toBe(200)
      expect(await dispatchQuoteReminders()).toBe(0)
      await sql`update quotes set sent_at=now()-interval '4 days' where id=${id}`
      expect((await set(false)).statusCode).toBe(200)
      expect(await dispatchQuoteReminders()).toBe(0)
      expect((await set(true)).statusCode).toBe(200)
      await Promise.all([dispatchQuoteReminders(), dispatchQuoteReminders()])
      expect(sms.send).toHaveBeenCalledTimes(1)
      await sql`update quotes set sent_at=now()-interval '6 days', last_nudged_at=now()-interval '3 days' where id=${id}`
      expect(await dispatchQuoteReminders()).toBe(0)
      await sql`update quotes set sent_at=now()-interval '8 days', last_nudged_at=now()-interval '4 days' where id=${id}`
      expect(await dispatchQuoteReminders()).toBe(1)
      expect(await dispatchQuoteReminders()).toBe(0)
      const stopped = await quote(o.orgId, customerId, 'sent', 4)
      await sql`update quotes set auto_nudge_enabled=true, auto_nudge_profile_id=${o.profileId} where id=${stopped}`
      const { inboundChoice } = await import('../../src/services/sms/preferences')
      await inboundChoice(o.orgId, '+61400111222', randomUUID(), null, 'quote_nudge')
      expect(await dispatchQuoteReminders()).toBe(0)
      expect(sms.send).toHaveBeenCalledTimes(2)
    } finally {
      env.SMS_QUOTE_AUTOMATION_ENABLED = 'false'
      await redis.del('worker:quote-reminders:v1')
    }
  })

  it('D6: the quotes summary counts exactly the quotes a nudge would text', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Sam Lee')
    const eligible = await quote(o.orgId, customerId, 'sent', 4)
    const recentlyNudged = await quote(o.orgId, customerId, 'sent', 5)
    await quote(o.orgId, customerId, 'sent', 1) // too new
    await quote(o.orgId, customerId, 'accepted', 6) // answered
    await quote(o.orgId, customerId, 'sent', 6, '2020-01-01') // no longer valid
    await sql`insert into audit_log (id, org_id, action, entity, entity_id, request_id, source, at)
      values (${randomUUID()}, ${o.orgId}, 'quote.nudged', 'quote', ${recentlyNudged}, 'fixture', 'panel', now() - interval '1 day')`

    await sql`update quotes set last_nudged_at = now() - interval '1 day', nudge_count=1 where id=${recentlyNudged}`
    const summary = await api.inject({ method: 'GET', url: `/internal/orgs/${o.orgId}/quotes/summary`, headers })
    expect(summary.statusCode, summary.body).toBe(200)
    expect(summary.json().data.nudgeEligibleCount).toBe(1)
    expect(summary.json().data.waitingCount).toBe(3)

    expect(summary.json().data.nudgeRecipients).toMatchObject([{ quoteId: eligible, customerName: 'Sam Lee', phoneEnding: '1222' }])
    const sent = await nudge(o, randomUUID(), summary.json().data.nudgeRevision, [eligible])
    expect(sent.statusCode, sent.body).toBe(200)
    expect(sent.json().data.nudged).toBe(1)
    expect((await preview(o)).nudgeEligibleCount).toBe(0)
    const [audited] = await sql`select entity_id from audit_log where org_id = ${o.orgId} and action = 'quote.nudged' and request_id <> 'fixture'`
    expect(audited.entity_id).toBe(eligible)
  })

  it('requires a first sent event over 72 hours ago, never the draft age, and caps the oldest batch at 20', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Jo Tan')
    const missing = await quote(o.orgId, customerId, 'sent', 10)
    const fresh = await quote(o.orgId, customerId, 'sent', 10)
    await sql`update quotes set sent_at = null where id = ${missing}`
    await sql`update quotes set sent_at = now() - interval '71 hours 59 minutes' where org_id = ${o.orgId} and id = ${fresh}`
    expect((await preview(o)).nudgeEligibleCount).toBe(0)
    const oldest = await quote(o.orgId, customerId, 'sent', 9)
    await sql`insert into quote_events (org_id, quote_id, kind) values (${o.orgId}, ${oldest}, 'sent')`
    for (let i = 0; i < 20; i++) await quote(o.orgId, customerId, 'sent', 4)
    const group = await preview(o)
    expect(group.nudgeEligibleCount).toBe(20)
    expect(group.nudgeRecipients).toHaveLength(20)
    expect(group.nudgeRecipients[0].quoteId).toBe(oldest)
    const sent = await nudge(o, randomUUID(), group.nudgeRevision)
    expect(sent.statusCode, sent.body).toBe(200)
    expect(sms.send).toHaveBeenCalledTimes(20)
    expect((await preview(o)).nudgeEligibleCount).toBe(1)
  })

  it('requires confirmation again when a phone changes even with the same name, quote and count', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Lin Wu')
    await quote(o.orgId, customerId, 'sent', 5)
    const group = await preview(o)
    expect(JSON.stringify(group)).not.toContain('0400111222')
    await sql`update customers set phone = '0400222111' where id = ${customerId}`
    const res = await nudge(o, randomUUID(), group.nudgeRevision)
    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe('NUDGE_GROUP_CHANGED')
    expect(sms.send).not.toHaveBeenCalled()
    expect((await preview(o)).nudgeEligibleCount).toBe(0)
    const { inboundChoice } = await import('../../src/services/sms/preferences')
    await inboundChoice(o.orgId, '+61400222111', randomUUID(), new Date(), 'quote_nudge')
    const fresh = await preview(o)
    expect(fresh.nudgeRecipients[0].quoteId).toBe(group.nudgeRecipients[0].quoteId)
    expect(fresh.nudgeRevision).not.toBe(group.nudgeRevision)
    expect((await nudge(o, randomUUID(), fresh.nudgeRevision)).statusCode).toBe(200)
    expect(sms.send.mock.calls[0][0].to).toBe('+61400222111')
  })

  it('releases a blocked send but does not retry an ambiguous delivery', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Rae Wu')
    await quote(o.orgId, customerId, 'sent', 4)
    const { nudgeRevision } = await preview(o)
    const { AppError } = await import('../../src/utils/errors')
    sms.blocked = true
    const blocked = await nudge(o, randomUUID(), nudgeRevision)
    expect(blocked.statusCode).toBe(409)
    expect((await preview(o)).nudgeEligibleCount).toBe(1)
    sms.send.mockRejectedValueOnce(new AppError('Unknown delivery.', 502, 'SMS_UNKNOWN'))
    const key = randomUUID()
    expect((await nudge(o, key, nudgeRevision)).statusCode).toBe(502)
    expect((await preview(o)).nudgeEligibleCount).toBe(0)
    expect((await nudge(o, key, nudgeRevision)).statusCode).toBe(409)
    expect(sms.send).toHaveBeenCalledTimes(1)
  })

  it('F09 counts local midnight once even across month boundaries without a stored expiry event', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Local day')
    const [days] = await sql`select (date_trunc('month', now() at time zone 'Australia/Sydney')::date - 1)::text as previous_end,
      (now() at time zone 'Australia/Sydney')::date::text as today`
    await quote(o.orgId, customerId, 'accepted', 1)
    const last = await quote(o.orgId, customerId, 'sent', 10, days.previous_end)
    const valid = await quote(o.orgId, customerId, 'sent', 7, days.today)
    const read = async (path: string) => (await api.inject({ url: `/internal/orgs/${o.orgId}/quotes${path}`, headers })).json().data
    expect((await read('?state=expired')).items.map((q: {id: string}) => q.id)).toEqual([last])
    expect((await read('?state=notOpened')).items.map((q: {id: string}) => q.id)).toEqual([valid])
    expect(await read('/summary')).toMatchObject({ winRate: 0.5, waitingCount: 1, averageReplyHours: null })
    await sql`update quotes set status='expired' where id = ${last}`
    expect((await read('/summary')).winRate).toBe(0.5)
  })

  it('F10 binds the chosen quote, amount, title and SMS for two quotes to one customer and caps reminders at two', async () => {
    const o = await org()
    const { customerId, jobId } = await customerAndJob(o, 'Two jobs')
    const one = await quote(o.orgId, customerId, 'sent', 9)
    const two = await quote(o.orgId, customerId, 'sent', 5)
    await sql`update quotes set job_id = ${jobId} where id = ${two}`
    const first = await preview(o)
    const smsRow = first.nudgeRecipients[1]
    expect(smsRow).toMatchObject({ quoteId: two, jobTitle: 'Leaking tap', totalCents: 110000, phoneEnding: '1222' })
    expect(smsRow.message).toContain(smsRow.reference)
    expect(smsRow.message).toContain('Leaking tap (AUD $1100.00 incl. GST)')
    expect(smsRow.message).toContain('Reply STOP')
    expect(smsRow.segments).toBeGreaterThan(0)
    expect((await nudge(o, randomUUID(), first.nudgeRevision, [])).statusCode).toBe(422)
    expect((await nudge(o, randomUUID(), first.nudgeRevision, [two, two])).statusCode).toBe(422)
    expect((await nudge(o, randomUUID(), first.nudgeRevision, [randomUUID()])).statusCode).toBe(409)
    await sql`update jobs set title = 'Another job' where id=${jobId}`
    expect((await nudge(o, randomUUID(), first.nudgeRevision, [two])).statusCode).toBe(409)
    expect(sms.send).not.toHaveBeenCalled()
    const current = await preview(o)
    const key = randomUUID()
    const result = await nudge(o, key, current.nudgeRevision, [two])
    expect(result.json().data).toEqual({ nudged: 1 })
    expect(sms.send).toHaveBeenCalledWith(expect.objectContaining({ body: current.nudgeRecipients[1].message }))
    expect((await nudge(o, key, current.nudgeRevision, [one])).statusCode).toBe(409)
    expect((await preview(o)).nudgeRecipients.map(row => row.quoteId)).toEqual([one])
    await sql`update quotes set last_nudged_at = now() - interval '4 days' where id=${two}`
    const second = await preview(o)
    expect((await nudge(o, randomUUID(), second.nudgeRevision, [two])).statusCode).toBe(200)
    await sql`update quotes set last_nudged_at = now() - interval '4 days' where id=${two}`
    expect((await preview(o)).nudgeRecipients.map(row => row.quoteId)).toEqual([one])
    expect(sms.send).toHaveBeenCalledTimes(2)
  })

  it('rechecks each selected quote if the customer accepts while the first text is being sent', async () => {
    const o = await org()
    const { customerId } = await customerAndJob(o, 'Decision')
    await quote(o.orgId, customerId, 'sent', 9)
    const later = await quote(o.orgId, customerId, 'sent', 5)
    const group = await preview(o)
    sms.send.mockImplementationOnce(async () => {
      await sql`update quotes set status='accepted' where id=${later}`
      return { messageId: 'SM-one' }
    })
    expect((await nudge(o, randomUUID(), group.nudgeRevision)).statusCode).toBe(409)
    expect(sms.send).toHaveBeenCalledTimes(1)
  })

  describe('D13: a key that is still processing', () => {
    async function seedKey({ orgId, profileId }: Business, nudgeRevision: string, key: string, status: 'processing' | 'failed', ageSeconds: number) {
      const hash = createHash('sha256').update(JSON.stringify({ profileId, nudgeRevision, quoteIds: selections.get(nudgeRevision) })).digest('hex')
      await sql`insert into idempotency_keys (org_id, scope, key, request_hash, status, created_at, expires_at)
        values (${orgId}, ${`internal.quotes.nudge:${orgId}`}, ${key}, ${hash}, ${status},
          now() - make_interval(secs => ${ageSeconds}), now() + interval '1 day')`
    }

    it('returns 409 and does not run the side effect again', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Alex Kim')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      const { nudgeRevision } = await preview(o)
      await seedKey(o, nudgeRevision, key, 'processing', 5)

      const res = await nudge(o, key, nudgeRevision)
      expect(res.statusCode, res.body).toBe(409)
      expect(res.json().error.code).toBe('IDEMPOTENCY_IN_PROGRESS')
      expect(sms.send).not.toHaveBeenCalled()
    })

    it('lets a retry run once the processing key is stale (over 60 s)', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Jo Park')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      const { nudgeRevision } = await preview(o)
      await seedKey(o, nudgeRevision, key, 'processing', 61)

      const res = await nudge(o, key, nudgeRevision)
      expect(res.statusCode, res.body).toBe(200)
      expect(res.json().data.nudged).toBe(1)
      const [row] = await sql`select status from idempotency_keys where key = ${key}`
      expect(row.status).toBe('completed')
    })

    it('lets a retry run after a failure and then replays the stored result', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Lee Wu')
      await quote(o.orgId, customerId, 'sent', 4)
      const key = randomUUID()
      const { nudgeRevision } = await preview(o)
      await seedKey(o, nudgeRevision, key, 'failed', 5)

      const first = await nudge(o, key, nudgeRevision)
      expect(first.statusCode, first.body).toBe(200)
      const replay = await nudge(o, key, nudgeRevision)
      expect(replay.statusCode, replay.body).toBe(200)
      expect(replay.json().data).toEqual(first.json().data)
      const different = await nudge(o, key, (await preview(o)).nudgeRevision, selections.get(nudgeRevision))
      expect(different.statusCode).toBe(409)
      expect(different.json().error.code).toBe('IDEMPOTENCY_CONFLICT')
      expect(sms.send).toHaveBeenCalledTimes(1)
      const [row] = await sql`select status from idempotency_keys where key = ${key}`
      expect(row.status).toBe('completed')
    })

    it('two concurrent first requests with the same key text once', async () => {
      const o = await org()
      const { customerId } = await customerAndJob(o, 'Kai Ito')
      await quote(o.orgId, customerId, 'sent', 4)
      let release: () => void = () => {}
      const gate = new Promise<void>((resolve) => { release = resolve })
      sms.send.mockImplementationOnce(async () => { await gate; return { messageId: 'SM-first' } })
      const key = randomUUID()
      const { nudgeRevision } = await preview(o)

      const first = nudge(o, key, nudgeRevision)
      await vi.waitFor(() => expect(sms.send).toHaveBeenCalledTimes(1))
      const second = await nudge(o, key, nudgeRevision)
      const otherTab = await nudge(o, randomUUID(), nudgeRevision)
      release()
      expect(otherTab.statusCode).toBe(409)
      expect(otherTab.json().error.code).toBe('NUDGE_GROUP_CHANGED')
      expect(second.statusCode, second.body).toBe(409)
      expect((await first).statusCode).toBe(200)
      expect(sms.send).toHaveBeenCalledTimes(1)
    })
  })

  it('serialises competing bookings, treats touching appointments as disjoint and rechecks the exact override', async () => {
    const o = await org()
    await sql`update tradies set is_onboarded=true where id=${o.accountId}`
    const ids = await Promise.all(['First', 'Second', 'Third'].map(async name => (await customerAndJob(o, name)).jobId))
    const common = { profileId: o.profileId, day: '2030-03-02', time: '23:30', timezone: 'Australia/Sydney', expectedVersion: 1 }
    function book(id: string, extra = {}) {
      return api.inject({ method: 'PATCH', url: '/internal/orgs/' + o.orgId + '/jobs/' + id + '/schedule',
        headers: { ...headers, 'x-actor-profile-id': o.profileId, 'idempotency-key': randomUUID() },
        payload: { ...common, ...extra } })
    }
    const results = await Promise.all(ids.slice(0, 2).map(id => book(id)))
    expect(results.map(r => r.statusCode).sort(), results.map(r => r.body).join()).toEqual([200, 409])
    const first = ids[results.findIndex(r => r.statusCode === 200)]
    const second = ids[results.findIndex(r => r.statusCode === 409)]
    const conflict = results.find(r => r.statusCode === 409)!.json().error
    expect(conflict.code).toBe('SCHEDULE_OVERLAP')
    expect(conflict.details).toMatchObject({ count: 1, durationMinutes: 60 })
    const nextDay = { day: '2030-03-03', time: '00:29' }
    expect((await book(second, { ...nextDay, overrideRevision: conflict.details.revision })).statusCode).toBe(409)
    expect((await book(ids[2], { ...nextDay, time: '00:30' })).statusCode).toBe(200)
    await sql`update jobs set estimated_duration_min=45, version=version+1 where id=${first}`
    const retry = await book(second, { overrideRevision: conflict.details.revision })
    expect(retry.statusCode).toBe(409)
    expect(retry.json().error.details.durationMinutes).toBe(45)
    expect((await book(second, { overrideRevision: retry.json().error.details.revision })).statusCode).toBe(200)
    expect(sms.send).not.toHaveBeenCalled()
  })

  it('previews only the schedule-specific consent, binds the reviewed SMS and never resends on replay', async () => {
    const o = await org()
    const { jobId, customerId } = await customerAndJob(o, 'Appointment')
    const other = await customerAndJob(o, 'Other')
    await sql`update tradies set is_onboarded=true where id=${o.accountId}`
    await sql`update jobs set assigned_profile_id=${o.profileId}, scheduled_at='2030-03-01 10:00+11', estimated_duration_min=45
      where id=${jobId} or id=${other.jobId}`
    const url = '/internal/orgs/' + o.orgId + '/jobs/' + jobId + '/assignment'
    const send = (extra = {}, key = randomUUID(), preview = false) => api.inject({ method: preview ? 'POST' : 'PUT', url: preview ? url + '/preview' : url,
      headers: { ...headers, 'x-actor-profile-id': o.profileId, 'idempotency-key': key },
      payload: { profileId: o.profileId, day: '2030-03-01', time: '10:20', timezone: 'Australia/Sydney', expectedVersion: 1, ...extra } })
    const review = async () => {
      const response = await send({}, randomUUID(), true)
      expect(response.statusCode, response.body).toBe(200)
      return response.json().data.review
    }
    expect((await review()).sms).toBeUndefined()
    const { inboundChoice } = await import('../../src/services/sms/preferences')
    await inboundChoice(o.orgId, '+61400111222', randomUUID(), new Date(), 'schedule_change')
    const { sms: preview, overlap } = await review()
    expect(preview).toMatchObject({ suffix: '1222', text: expect.stringContaining('10:20') })
    expect((await send()).json().error.code).toBe('SCHEDULE_OVERLAP')
    const move = { notifyCustomer: true, overrideRevision: overlap.revision, smsRevision: preview.revision }
    expect((await send({ ...move, time: '11:00' })).json().error.code).toBe('SCHEDULE_SMS_CHANGED')
    await sql`update customers set phone='0400000001' where id=${customerId}`
    expect((await send(move)).json().error.code).toBe('SCHEDULE_SMS_CHANGED')
    await sql`update customers set phone='0400111222' where id=${customerId}`
    expect(sms.send).not.toHaveBeenCalled()
    const key = randomUUID()
    const saved = await send(move, key)
    expect(saved.json().data, saved.body).toEqual({ ok: true, notification: 'submitted' })
    expect((await send(move, key)).json().data).toEqual(saved.json().data)
    expect((await send(move)).json().error.code).toBe('JOB_CHANGED')
    expect(sms.send).toHaveBeenCalledTimes(1)
    expect(sms.send).toHaveBeenCalledWith(expect.objectContaining({ body: preview.text, to: '+61400111222' }))
    await inboundChoice(o.orgId, '+61400111222', randomUUID(), null)
    const next = { ...move, time: '12:00', expectedVersion: 2 }
    expect((await send(next)).json().error.code).toBe('SCHEDULE_SMS_CHANGED')
    expect((await send({ time: '12:00', expectedVersion: 2, notifyCustomer: false })).json().data).toEqual({ ok: true })
    expect(sms.send).toHaveBeenCalledTimes(1)
  })

})
