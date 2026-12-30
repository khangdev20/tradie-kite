import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VoiceScope } from '../../src/services/missed-call/eligibility'
import type { ConfirmedMessage } from '../../src/services/missed-call/message'
import { invoiceFixture } from '../fixtures/invoice-ai'
import { voiceAccess } from '../fixtures/missed-call-scope'
import { sampleMessage, simulateConfirmedCall, simulation } from '../fixtures/missed-call-flow'
import type { missedCallStore } from '../fixtures/missed-call-store'

const fixture = process.env.C1_TEST_DATABASE_URL
const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL

describe.skipIf(!fixture || !runtime)('ADR-0152 simulated review with restricted Core and PostgreSQL', () => {
  let owner: postgres.Sql
  let api: FastifyInstance
  let store: Awaited<ReturnType<typeof missedCallStore>>
  let actor: VoiceScope, other: VoiceScope
  let customerId: string, foreignCustomer: string
  let now: number
  const push = vi.fn()

  async function pilot(gst: boolean) {
    const { orgId, tradieId: accountId, profileId, customerId } = await invoiceFixture(api, gst)
    const [config] = await owner`
      insert into ${store.namespace}.voice_agent_configs
        (org_id, profile_id, tradie_id, session_id, pilot_enabled, verified_line)
      select ${orgId}, ${profileId}, ${accountId}, s.id, true, ${randomUUID()}
      from "session" s join tradies t on t.auth_user_id::text = s.user_id
      where t.id = ${accountId} and s.active_profile_id = ${profileId} limit 1 returning id`
    if (!config) throw Error('Active fixture session required')
    return { scope: { orgId, accountId, profileId }, customerId }
  }

  beforeAll(async () => {
    for (const [value, user] of [[fixture!, 'c1_test'], [runtime!, 'tm_core_api_fixture']]) {
      const url = new URL(value)
      if (url.hostname !== '127.0.0.1' || url.username !== user) throw Error('Loopback fixture required')
    }
    vi.stubEnv('DATABASE_URL', runtime!)
    owner = postgres(fixture!, { onnotice: () => {} })
    await (await import('../../src/config/db.js')).assertCoreRole('tm_core_runtime')
    api = await (await import('../../src/app.js')).buildApp()
    store = await (await import('../fixtures/missed-call-store.js')).missedCallStore(owner, push, () => now)
    const first = await pilot(true)
    const second = await pilot(false)
    actor = first.scope
    customerId = first.customerId
    other = second.scope
    foreignCustomer = second.customerId
  })

  beforeEach(async () => {
    now = Date.now()
    push.mockReset().mockResolvedValue(undefined)
    await owner`truncate ${store.namespace}.call_logs, ${store.namespace}.notifications`
  })

  afterAll(async () => {
    await store?.close()
    await api?.close()
    await owner?.end()
    vi.unstubAllEnvs()
  })

  function confirmed(): ConfirmedMessage {
    return { scope: actor, confirmedAt: now, providerCallId: randomUUID(), message: { ...sampleMessage } }
  }

  const selected = () => ({ title: 'Tap repair', address: '1 Example St', customerId,
    scheduledAt: new Date(now + 86400_000).toISOString() })

  async function counts() {
    const [totals] = await owner`
      select (select count(*)::int from jobs where org_id = ${actor.orgId}) jobs,
             (select coalesce(sum(count),0)::int from usage_counters
              where tradie_id = ${actor.accountId} and key = 'jobsCreated') slots,
             (select count(*)::int from customers where org_id = ${actor.orgId}) customers`
    return totals
  }

  it('persists nothing before confirmation, including a premature 5 followed by hangup', async () => {
    const access = voiceAccess(now, actor)
    const run = simulation({ access: () => access, save: store.save }, now)
    const call = run.forward('no-answer')
    const readBack = await call.propose(await call.begin())
    expect((await call.send({ kind: 'key', digit: '5', receivedAt: now })).kind).toBe('ignore')
    await call.play(readBack)
    expect(await owner`select id from ${store.namespace}.call_logs`).toHaveLength(0)
    run.pilot.disconnect(call.inbound.sessionId, 'hangup')
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    expect(await owner`select id from ${store.namespace}.call_logs`).toHaveLength(0)
    expect(await owner`select id from ${store.namespace}.notifications`).toHaveLength(0)
    expect(push).not.toHaveBeenCalled()
  })

  it('commits one generic notification before push, survives push failure and charges exactly once on approval', async () => {
    const input = confirmed()
    let committed = false
    push.mockImplementation(async () => {
      const [row] = await owner`select count(*)::int n from ${store.namespace}.notifications`
      committed = row.n === 1
      throw Error('Simulated notification outage')
    })
    const before = await counts()
    const id = await simulateConfirmedCall(input, store.save, 'busy')
    expect(await store.save(input)).toBe(id)
    expect(committed).toBe(true)
    expect(push).toHaveBeenCalledExactlyOnceWith(actor, { type: 'MISSED_CALL_MESSAGE', messageId: id })
    expect(await counts()).toEqual(before)
    const inbox = await store.inbox(actor)
    expect(inbox.unread).toBe(1)
    expect(inbox.messages).toHaveLength(1)
    expect(inbox.messages[0].details.callback === input.message.callback).toBe(true)
    const [alert] = await owner`select type, data, actions from ${store.namespace}.notifications`
    expect(alert).toEqual({ type: 'MISSED_CALL_MESSAGE', data: { type: 'MISSED_CALL_MESSAGE', messageId: id }, actions: null })
    await store.review(actor, id, 'read')
    expect((await store.inbox(actor)).unread).toBe(0)

    const fields = selected()
    const approve = () => store.review(actor, id, 'approve', fields)
    const [jobId, retry] = await Promise.all([approve(), approve()])
    expect(retry).toEqual(jobId)
    expect(await counts()).toEqual({ jobs: before.jobs + 1, slots: before.slots + 1, customers: before.customers })
    const [job] = await owner`select customer_id, source, status, scheduled_at, address from jobs where id = ${jobId}`
    expect(job).toMatchObject({ customer_id: customerId, source: 'PHONE_CALL', status: 'UPCOMING',
      scheduled_at: new Date(fields.scheduledAt), address: fields.address })
    const [log] = await owner`select status, job_id, extracted_data from ${store.namespace}.call_logs where id = ${id}`
    expect(log).toEqual({ status: 'approved', job_id: jobId, extracted_data: null })
    expect(await store.save(input)).toEqual(id)
    expect((await store.inbox(actor)).messages).toHaveLength(0)
  })

  it('prevents cross-profile reads, actions, duplicate delivery and stale session writes', async () => {
    const input = confirmed()
    const ids = await Promise.all([store.save(input), store.save(input)])
    const id = ids[0]
    expect(ids[1]).toBe(id)
    expect(push).toHaveBeenCalledTimes(1)
    await expect(store.save({ ...input, scope: other })).rejects.toThrow('Pilot access denied')
    expect((await store.inbox(other)).unread).toBe(0)
    for (const action of ['read', 'dismiss', 'approve'] as const) {
      await expect(store.review(other, id, action, selected())).rejects.toThrow('Message unavailable')
    }
    await expect(store.inbox({ ...actor, profileId: other.profileId })).rejects.toThrow('Pilot access denied')
    const [team] = await owner`insert into organisations (owner_id, name, kind)
      values (${other.accountId}, 'Fixture crew', 'business') returning id`
    await owner`insert into tradie_group_members (group_id, tradie_id, role) values (${team.id}, ${actor.accountId}, 'ADMIN')`
    const [alternate] = await owner`select id from profiles where org_id = ${team.id} and account_id = ${actor.accountId}`
    await owner`update "session" set active_profile_id = ${alternate.id} where active_profile_id = ${actor.profileId}`
    try {
      await expect(store.inbox({ ...actor, profileId: alternate.id, orgId: team.id })).rejects.toThrow('Pilot access denied')
      await expect(store.save(confirmed())).rejects.toThrow('Pilot access denied')
      await expect(store.inbox(actor)).rejects.toThrow('Pilot access denied')
      await expect(store.review(actor, id, 'approve', selected())).rejects.toThrow('Pilot access denied')
    } finally {
      await owner`update "session" set active_profile_id = ${actor.profileId}
        where id in (select session_id from ${store.namespace}.voice_agent_configs where tradie_id = ${actor.accountId})`
    }
    expect((await store.inbox(actor)).unread).toBe(1)
  })

  it('rolls back on notification failure and never uses legacy Vapi enablement as permission', async () => {
    const input = confirmed()
    const extra = { ...input.message, transcript: 'Do not store this.' }
    await expect(store.save({ ...input, message: extra })).rejects.toThrow('Invalid message')
    await owner`alter table ${store.namespace}.notifications add constraint simulate_failure check (false)`
    try {
      await expect(store.save(input)).rejects.toThrow()
    } finally {
      await owner`alter table ${store.namespace}.notifications drop constraint simulate_failure`
    }
    expect(await owner`select id from ${store.namespace}.call_logs`).toHaveLength(0)
    await owner`update ${store.namespace}.voice_agent_configs set is_enabled = true, pilot_enabled = false`
    try {
      await expect(store.save(input)).rejects.toThrow('Pilot access denied')
    } finally {
      await owner`update ${store.namespace}.voice_agent_configs set is_enabled = false, pilot_enabled = true`
    }
    expect(push).not.toHaveBeenCalled()
  })

  it('rolls back the job and quota if the final call update fails', async () => {
    const before = await counts()
    const id = await store.save(confirmed())
    await owner`alter table ${store.namespace}.call_logs add constraint simulate_failure check (status <> 'approved')`
    try {
      await expect(store.review(actor, id, 'approve', selected())).rejects.toThrow()
    } finally {
      await owner`alter table ${store.namespace}.call_logs drop constraint simulate_failure`
    }
    expect(await counts()).toEqual(before)
    expect((await store.inbox(actor)).unread).toBe(1)
  })

  it('requires an explicit customer, address and appointment and keeps the request when quota is exhausted', async () => {
    const before = await counts()
    const id = await store.save(confirmed())
    for (const missing of [{ customerId: undefined }, { address: ' ' }, { scheduledAt: undefined }]) {
      await expect(store.review(actor, id, 'approve', { ...selected(), ...missing })).rejects.toThrow()
    }
    await expect(store.review(actor, id, 'approve', { ...selected(), customerId: foreignCustomer }))
      .rejects.toThrow('Customer unavailable')
    const [limit] = await owner`insert into entitlement_overrides (tradie_id, entitlements, reason)
      values (${actor.accountId}, '{"maxJobsPerMonth":0}', 'Fixture') returning id`
    try {
      await expect(store.review(actor, id, 'approve', selected())).rejects.toMatchObject({ code: 'SUBSCRIPTION_LIMIT_REACHED' })
    } finally {
      await owner`delete from entitlement_overrides where id = ${limit.id}`
    }
    expect(await counts()).toEqual(before)
    expect((await store.inbox(actor)).unread).toBe(1)
    await store.review(actor, id, 'dismiss')
    const [log] = await owner`select status, extracted_data from ${store.namespace}.call_logs where id = ${id}`
    expect(log).toEqual({ status: 'dismissed', extracted_data: null })
    await expect(store.review(actor, id, 'approve', selected())).rejects.toThrow('Message unavailable')
  })

  it('removes confirmed no-answer details immediately during Core account closure', async () => {
    const { scope } = await pilot(false)
    const input = { ...confirmed(), scope }
    const id = await simulateConfirmedCall(input, store.save, 'no-answer')
    expect((await store.inbox(scope)).unread).toBe(1)
    await store.closeFixtureAccount(scope)
    await expect(store.inbox(scope)).rejects.toThrow('Pilot access denied')
    const [row] = await owner`select "from", "to", extracted_data from ${store.namespace}.call_logs where id = ${id}`
    expect(row).toEqual({ from: 'removed', to: 'removed', extracted_data: null })
    expect(await owner`select id from ${store.namespace}.notifications where message_id = ${id}`).toHaveLength(0)
    expect(await owner`select id from ${store.namespace}.voice_agent_configs where tradie_id = ${scope.accountId}`).toHaveLength(0)
  })

  it('hides stale requests immediately and clears details after seven days or account deactivation', async () => {
    const id = await store.save(confirmed())
    now += 7 * 86400_000
    expect((await store.inbox(actor)).unread).toBe(0)
    await expect(store.review(actor, id, 'approve', selected())).rejects.toThrow('Message unavailable')
    await store.purge()
    now = Date.now()
    await store.save(confirmed())
    await owner`update tradies set is_active = false where id = ${actor.accountId}`
    try {
      await expect(store.inbox(actor)).rejects.toThrow('Pilot access denied')
      await store.purge()
    } finally {
      await owner`update tradies set is_active = true where id = ${actor.accountId}`
    }
    expect(await owner`select id from ${store.namespace}.call_logs
      where extracted_data is null and status = 'expired'`).toHaveLength(2)
    expect(await owner`select id from ${store.namespace}.notifications`).toHaveLength(0)
  })
})
