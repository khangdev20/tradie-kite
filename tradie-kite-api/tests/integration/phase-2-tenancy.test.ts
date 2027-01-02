import type Stripe from 'stripe'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { encodeCreatedCursor } from '../../src/utils/cursor'

const fixture = process.env.C1_TEST_DATABASE_URL
const runtimeFixture = process.env.CORE_RUNTIME_TEST_DATABASE_URL

describe.skipIf(!fixture || !runtimeFixture)('ADR-0041 Core tenancy using a restricted login', () => {
  let owner: ReturnType<typeof postgres>
  let runtime: ReturnType<typeof postgres>
  let app: FastifyInstance
  let serviceHeaders: { authorization: string }
  let tenant: typeof import('@tradiemate/contracts/tenant-db')
  let billingAccount: string | undefined
  let runtimeDb: typeof import('../../src/config/db').db

  beforeAll(async () => {
    for (const [connection, user] of [[fixture!, 'c1_test'], [runtimeFixture!, 'tm_core_api_fixture']]) {
      const url = new URL(connection)
      if (url.hostname !== '127.0.0.1' || url.username !== user) throw new Error('Use disposable loopback fixtures.')
    }
    owner = postgres(fixture!)
    runtime = postgres(runtimeFixture!, { max: 1, prepare: false })
    vi.resetModules()
    vi.stubEnv('DATABASE_URL', runtimeFixture!)
    const { buildApp } = await import('../../src/app')
    const { env } = await import('../../src/config/env')
    const database = await import('../../src/config/db')
    runtimeDb = database.db
    tenant = await import('@tradiemate/contracts/tenant-db')
    await database.assertCoreRole('tm_core_runtime')
    const { EntitlementService } = await import('../../src/services/entitlement.service')
    vi.spyOn(EntitlementService, 'requireEntitlement').mockResolvedValue(undefined)
    const resolveEntitlements = EntitlementService.getEffectiveEntitlements.bind(EntitlementService)
    vi.spyOn(EntitlementService, 'getEffectiveEntitlements').mockImplementation(async (accountId, executor) => {
      if (accountId === billingAccount) return resolveEntitlements(accountId, executor)
      return {
        entitlements: { teamMembersLimit: 10, maxInvoicesPerMonth: 100 },
        currentPeriodStart: new Date('2026-12-01T00:00:00.000Z'),
        currentPeriodEnd: new Date('2026-12-31T23:59:59.999Z'),
      } as Awaited<ReturnType<typeof EntitlementService.getEffectiveEntitlements>>
    })
    serviceHeaders = { authorization: `Bearer ${env.INTERNAL_SERVICE_TOKEN}` }
    app = await buildApp()
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await app?.close()
    await owner?.end()
    await runtime?.end()
  })

  async function account() {
    const registered = await app.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `${randomUUID()}@example.test`, password: 'FixturePassword123!',
        first_name: 'Tenant', last_name: 'Fixture', trade_type: 'OTHER' },
    })
    expect(registered.statusCode, registered.body).toBe(201)
    const { tradie_id: id, access_token: token } = registered.json().data
    await owner`update tradies set is_onboarded = true where id = ${id}`
    const [profile] = await owner`select id, org_id from profiles where account_id = ${id}`
    return { id: id as string, orgId: profile.org_id as string, profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` } }
  }

  async function work(orgId: string, accountId: string, title: string) {
    const [customer] = await owner`insert into customers (org_id, tradie_id, name, phone)
      values (${orgId}, ${accountId}, ${title}, '0400111222') returning id`
    const [job] = await owner`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${orgId}, ${accountId}, ${customer.id}, ${title}, '1 Test St') returning id`
    return { customerId: customer.id as string, jobId: job.id as string }
  }

  it('keeps Today totals, next job and unread count scoped, including an empty schedule', async () => {
    const a = await account()
    const b = await account()
    const summary = async () => {
      const response = await app.inject({ url: '/tradies/dashboard', headers: a.auth })
      expect(response.statusCode, response.body).toBe(200)
      return response.json().data
    }
    for (const actor of [b, a]) {
      const { jobId, customerId } = await work(actor.orgId, actor.id, actor === a ? 'Local' : 'Other')
      await owner`update jobs set scheduled_at = now(), status = 'IN_PROGRESS' where id = ${jobId}`
      await owner`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
        status, subtotal_cents, gst_cents, total_cents)
        values (${actor.orgId}, ${actor.id}, ${customerId}, 'INV-1', 1, 'SENT', 1000, 100, 1100)`
      await owner`insert into notifications (tradie_id, type, title, body) values
        (${actor.id}, 'JOB_REMINDER', 'Job', 'Reminder')`
      if (actor === b) {
        expect(await summary()).toMatchObject({ jobs_today: 0, next_job: null, outstanding_cents: 0 })
      } else {
        expect(await summary()).toMatchObject({
          jobs_today: 1, next_job: { id: jobId, customerName: 'Local' },
          pending_invoices: 1, outstanding_cents: 1100,
        })
      }
    }
    const badge = await app.inject({ url: '/notifications?limit=0', headers: a.auth })
    expect(badge.json().data).toEqual({ notifications: [], unreadCount: 1 })
  })

  // Keep the paging scenarios on a separate simulated client from the other tenancy tests.
  const pagingClient = '127.0.0.9'
  async function getData(headers: { authorization: string }, url: string) {
    const response = await app.inject({ url, headers, remoteAddress: pagingClient })
    expect(response.statusCode, response.body).toBe(200)
    return response.json().data
  }

  it('F12 assigns the last Sydney microsecond and Monday midnight to different days and weeks', async () => {
    const a = await account()
    const { customerId } = await work(a.orgId, a.id, 'Weekend')
    await owner`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
        status, subtotal_cents, gst_cents, total_cents, paid_cents, paid_at) values
      (${a.orgId}, ${a.id}, ${customerId}, 'SUN', 1, 'PAID', 10000, 1000, 11000, 11000, '2026-10-04 12:59:59.999999+00'),
      (${a.orgId}, ${a.id}, ${customerId}, 'MON', 2, 'PAID', 20000, 2000, 22000, 22000, '2026-10-04 13:00:00+00')`
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      for (const [time, cents, day] of [
        ['2026-10-04T12:59:59.999Z', 11000, 'Sun'],
        ['2026-10-04T13:00:00.000Z', 22000, 'Mon'],
      ] as const) {
        vi.setSystemTime(new Date(time))
        expect((await getData(a.auth, '/tradies/dashboard')).estimated_revenue_today_cents).toBe(cents)
        const week = await getData(a.auth, '/earnings/stats?period=week')
        expect(week.totalEarned).toBe(cents)
        expect(week.chartData).toContainEqual({ label: day, amount: cents })
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('F13 keeps the full customer total when a payment falls outside the latest 50 invoices', async () => {
    const a = await account()
    const { customerId } = await work(a.orgId, a.id, 'Recent')
    await owner`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
      status, subtotal_cents, gst_cents, total_cents, paid_cents, paid_at, created_at)
      values (${a.orgId}, ${a.id}, ${customerId}, 'PAID-1', 1, 'PAID', 10000, 1000, 11000, 11000, now(), now() - interval '1 month')`
    await owner`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
      status, subtotal_cents, gst_cents, total_cents)
      select ${a.orgId}, ${a.id}, ${customerId}, 'DRAFT-' || n, n, 'DRAFT', 1000, 100, 1100 from generate_series(2, 51) n`
    const customer = await getData(a.auth, '/customers/' + customerId)
    expect(customer.invoices).toHaveLength(50)
    expect(customer.invoices.every((row: { status: string }) => row.status === 'DRAFT')).toBe(true)
    expect(customer.totalSpentCents).toBe(11000)
    expect((await getData(a.auth, '/invoices?limit=100')).invoices[50].invoiceNumber).toBe('PAID-1')
  })

  it('F08 keeps all 101 invoices, 26 customers and 26 expenses on ties, including legacy cursors', async () => {
    const a = await account()
    const time = '2026-12-28T00:00:00.123456Z'
    const [customer] = await owner`insert into customers (org_id, tradie_id, name, phone, created_at)
      select ${a.orgId}, ${a.id}, 'Customer ' || n, '04000000' || n, ${time}::timestamptz
      from generate_series(1, 26) n returning id`
    await owner`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
      status, subtotal_cents, gst_cents, total_cents, created_at)
      select ${a.orgId}, ${a.id}, ${customer.id}, 'INV-' || n, n, 'SENT', 1000, 100, 1100, ${time}::timestamptz
      from generate_series(1, 101) n`
    await owner`insert into expenses (org_id, supplier, amount_cents, spent_on, created_at)
      select ${a.orgId}, 'Supplier ' || n, 1100, current_date, ${time}::timestamptz from generate_series(1, 26) n`

    for (const [table, path, limit] of [
      ['invoices', '/invoices', 100], ['customers', '/customers', 25], ['expenses', '/earnings/expenses', 25],
    ] as const) {
      const url = path + '?limit=' + limit
      const first = await getData(a.auth, url)
      const cursor = (first.meta ?? first).nextCursor
      expect(first[table]).toHaveLength(limit)
      expect(first[table][0]).not.toHaveProperty('cursorTime')
      const next = (token: string) => getData(a.auth, url + '&cursor=' + encodeURIComponent(token))
      const second = await next(cursor)
      expect(second[table]).toHaveLength(1)
      expect((second.meta ?? second).nextCursor).toBeNull()
      const rows = [...first[table], ...second[table]]
      const expected = await owner`select id from ${owner(table)} where org_id = ${a.orgId} order by id desc`
      expect(rows.map(row => row.id)).toEqual(expected.map(row => row.id))
      const id = first[table][limit - 1].id
      const createdAt = new Date(time).toISOString()
      const legacy = table === 'expenses' ? createdAt + '|' + id : encodeCreatedCursor({ createdAt, id })
      expect((await next(legacy))[table]).toEqual(second[table])
      if (table === 'invoices') {
        const total = rows.reduce((sum, row) => sum + row.totalCents, 0)
        expect(total).toBe(111100)
        expect((await getData(a.auth, '/tradies/dashboard')).outstanding_cents).toBe(total)
        expect((await getData(a.auth, '/customers/' + customer.id)).outstandingCents).toBe(total)
      }
    }
  })

  it('F08 distinguishes adjacent microseconds and stops on an exactly full last page', async () => {
    const a = await account()
    const url = '/customers?limit=1'
    expect(await getData(a.auth, url)).toMatchObject({ customers: [], meta: { nextCursor: null } })
    await owner`insert into customers (org_id, tradie_id, name, phone, created_at) values
      (${a.orgId}, ${a.id}, 'Earlier', '0400000001', '2026-12-28 00:00:00.123455+00'),
      (${a.orgId}, ${a.id}, 'Later', '0400000002', '2026-12-28 00:00:00.123456+00')`
    const first = await getData(a.auth, url)
    expect(first.customers).toMatchObject([{ name: 'Later' }])
    const second = await getData(a.auth, url + '&cursor=' + encodeURIComponent(first.meta.nextCursor))
    expect(second).toMatchObject({ customers: [{ name: 'Earlier' }], meta: { nextCursor: null } })
  })

  it.each([30, 31, 61])('F11 finds the unread item last among %i tied notifications and clears Today', async count => {
    const a = await account()
    expect(await getData(a.auth, '/notifications')).toEqual({ notifications: [], unreadCount: 0 })
    const inserted = await owner`insert into notifications (tradie_id, type, title, body, is_read)
      select ${a.id}, 'JOB_REMINDER', 'Visit ' || n, 'Reminder', true from generate_series(1, ${count}::int) n
      returning id`
    const ids = inserted.map(row => row.id).sort().reverse()
    const last = ids[count - 1]
    await owner`update notifications set is_read = false where id = ${last}`
    const badge = () => getData(a.auth, '/notifications?limit=0')
    expect(await badge()).toEqual({ notifications: [], unreadCount: 1 })
    for (let offset = 0; offset < count; offset += 30) {
      const page = await getData(a.auth, '/notifications?offset=' + offset)
      expect(page.unreadCount).toBe(1)
      expect(page.notifications).toMatchObject(ids.slice(offset, offset + 30).map(id => ({ id, isRead: id !== last })))
    }
    expect(await getData(a.auth, '/notifications?offset=' + count)).toEqual({ notifications: [], unreadCount: 1 })
    const read = await app.inject({
      method: 'PATCH', url: '/notifications/' + last + '/read', headers: a.auth, remoteAddress: pagingClient,
    })
    expect(read.statusCode, read.body).toBe(200)
    expect((await badge()).unreadCount).toBe(0)
    const after = await getData(a.auth, '/notifications?offset=' + (count - 1))
    expect(after.notifications).toMatchObject([{ id: last, isRead: true }])
  })

  it('reads every job exactly once across page boundaries, even with equal sub-millisecond timestamps', async () => {
    const a = await account()
    await owner`insert into jobs (org_id, tradie_id, title, created_at)
      select ${a.orgId}, ${a.id}, 'Visit ' || n, '2026-12-28 00:00:00.123456+00'::timestamptz
      from generate_series(1, 28) n`
    const first = await app.inject({ url: '/jobs', headers: a.auth })
    expect(first.statusCode, first.body).toBe(200)
    const { jobs: firstPage, meta } = first.json().data
    expect(meta.total).toBe(28)
    expect(firstPage).toHaveLength(25)
    const second = await app.inject({ url: '/jobs?cursor=' + encodeURIComponent(meta.nextCursor), headers: a.auth })
    expect(second.statusCode, second.body).toBe(200)
    expect(second.json().data.jobs).toHaveLength(3)
    expect(second.json().data.meta.total).toBe(28)
    expect(second.json().data.meta.nextCursor).toBeNull()
    const all = [...firstPage, ...second.json().data.jobs]
    expect(new Set(all.map(job => job.id)).size).toBe(28)
  })

  it('ADR-0097 requires a fresh matching login and revokes all devices for that account only', async () => {
    const a = await account()
    const b = await account()
    const [session] = await owner`select * from "session" where user_id = (select auth_user_id::text from tradies where id = ${a.id})`
    const other = randomUUID()
    await owner`insert into fcm_tokens (tradie_id,token) values (${a.id},${randomUUID()}),(${b.id},${randomUUID()})`
    const { jobId } = await work(a.orgId, a.id, 'Personal link')
    await owner`insert into customer_link_tokens (token_hash,org_id,target_id,purpose,expires_at)
      values (${randomUUID().replaceAll('-','').repeat(2)},${a.orgId},${jobId},'track',now()+interval '1 hour')`
    await owner`insert into "session" (id,user_id,token,expires_at,created_at,updated_at)
      values (${randomUUID()},${session.user_id},${other},now()+interval '1 day',now(),now())`
    const revoke = (accountId: string) => app.inject({ method: 'POST', url: '/auth/logout-all',
      headers: a.auth, payload: { accountId } })
    expect((await revoke(b.id)).statusCode).toBe(403)
    await owner`update "session" set created_at=now()-interval '10 minutes 1 second', updated_at=now() where id=${session.id}`
    const stale = await revoke(a.id)
    expect(stale.json().error.code).toBe('STEP_UP_REQUIRED')
    expect(await owner`select id from "session" where user_id=${session.user_id}`).toHaveLength(2)
    await owner`update "session" set created_at=now()-interval '9 minutes' where id=${session.id}`
    const result = await revoke(a.id)
    expect(result.statusCode, result.body).toBe(200)
    expect(await owner`select id from "session" where user_id=${session.user_id}`).toHaveLength(0)
    expect(await owner`select id from fcm_tokens where tradie_id=${a.id}`).toHaveLength(0)
    expect(await owner`select id from fcm_tokens where tradie_id=${b.id}`).toHaveLength(1)
    expect(await owner`select target_id from customer_link_tokens where org_id=${a.orgId} and revoked_at is null`).toHaveLength(0)
    expect((await revoke(a.id)).statusCode).toBe(401)
    expect((await app.inject({ url: '/auth/me', headers: b.auth })).statusCode).toBe(200)
    expect(await owner`select id from audit_log where account_id=${a.id} and action='account.logout_all'`).toHaveLength(1)
  })

  it('ADR-0097 blocks shared ownership then redacts only the closing account and retries storage', async () => {
    const a = await account()
    await owner`update organisations set abn = '51824753556' where id = ${a.orgId}`
    const b = await account()
    const [identity] = await owner`select auth_user_id from tradies where id=${a.id}`
    const remove = () => app.inject({ method: 'DELETE', url: '/api/v1/account', headers: a.auth,
      payload: { accountId: a.id, confirm: 'DELETE' } })
    await owner`insert into profiles (org_id,account_id,role,status,display_name)
      values (${a.orgId},${b.id},'tradie','active','Other member')`
    const noConfirmation = await app.inject({ method: 'DELETE', url: '/account', headers: a.auth, payload: { accountId: a.id } })
    expect(noConfirmation.statusCode).toBe(400)
    const wrongAccount = await app.inject({ method: 'DELETE', url: '/account', headers: a.auth,
      payload: { accountId: b.id, confirm: 'DELETE' } })
    expect(wrongAccount.statusCode).toBe(403)
    const blocked = await remove()
    expect(blocked.json().error.code).toBe('ORG_HANDOVER_REQUIRED')
    expect((await app.inject({url:'/auth/me',headers:a.auth})).statusCode).toBe(200)
    await owner`update profiles set status='removed',removed_at=now() where account_id=${b.id} and org_id=${a.orgId}`
    const [membership] = await owner`insert into profiles (org_id,account_id,role,status,display_name)
      values (${b.orgId},${a.id},'tradie','active','Real name') returning id`
    const own = await work(a.orgId, a.id, 'Sensitive')
    const invoice = await app.inject({ method: 'POST', url: '/invoices',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...own, items: [{ description: 'Retained work', quantity: 1, unitPriceCents: 1000 }] } })
    expect(invoice.statusCode).toBe(201)
    const amounts = () => owner`select id,invoice_number,total_cents from invoices where job_id=${own.jobId}`
    const before = await amounts()
    expect(before).toHaveLength(1)
    const theirs = await work(b.orgId, b.id, 'Keep this')
    await owner`update jobs set assigned_profile_id=${membership.id} where id=${theirs.jobId}`
    const path = 'documents/' + a.id + '/OTHER/file.pdf'
    await owner`insert into trade_documents (tradie_id,doc_type,storage_path) values (${a.id},'OTHER',${path})`
    await owner`insert into customer_link_tokens (token_hash,org_id,target_id,purpose,expires_at)
      values (${randomUUID().replaceAll('-','').repeat(2)},${a.orgId},${own.jobId},'track',now()+interval '1 hour')`
    const result = await remove()
    expect(result.statusCode, result.body).toBe(202)
    expect(result.json().data.status).toBe('cleanup_pending')
    expect(await amounts()).toEqual(before)
    expect(await owner`select id from audit_log where account_id=${a.id} and action='account.deleted'`).toHaveLength(1)
    expect((await remove()).statusCode).toBe(401)
    expect(await owner`select id from "user" where id=${identity.auth_user_id}`).toHaveLength(0)
    expect(await owner`select id from trade_documents where tradie_id=${a.id}`).toHaveLength(0)
    expect(await owner`select id from jobs where id=${own.jobId} and address is null`).toHaveLength(1)
    expect(await owner`select target_id from customer_link_tokens where org_id=${a.orgId} and revoked_at is null`).toHaveLength(0)
    expect(await owner`select j.title,p.display_name,p.status from jobs j join profiles p on j.assigned_profile_id=p.id
      where j.id=${theirs.jobId}`).toMatchObject([{ title:'Keep this',display_name:'Former team member',status:'removed' }])
    const r2 = await import('../../src/config/r2')
    const send = vi.fn().mockResolvedValueOnce({ Contents: [{ Key: path }] }).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ Contents: [{ Key: path }] }).mockResolvedValueOnce({}).mockResolvedValueOnce({ KeyCount: 0 })
    const storage = vi.spyOn(r2, 'getR2Client').mockReturnValue({ send } as unknown as ReturnType<typeof r2.getR2Client>)
    try {
      const { sweepDeletedAccounts } = await import('../../src/services/account-cleanup.service')
      const due = () => owner`update tradies set document_cleanup_due_at=now() where id=${a.id}`
      await due()
      expect((await sweepDeletedAccounts()).pending).toBe(1)
      await due()
      expect((await sweepDeletedAccounts()).completed).toBe(1)
      expect(send.mock.calls[1][0].input.Key).toBe(path)
      expect(await owner`select id from tradies where id=${a.id} and document_cleanup_due_at is null`).toHaveLength(1)
    } finally {
      storage.mockRestore()
    }
  })

  it('ADR-0096 revokes previous trips and cancelled jobs without storing the URL', async () => {
    const { firestore } = await import('../../src/config/firebase')
    const collection = vi.spyOn(firestore, 'collection').mockReturnValue({
      doc: () => ({ set: async () => undefined, get: async () => ({ exists: false }) }),
    } as unknown as ReturnType<typeof firestore.collection>)
    try {
      const a = await account()
      const { jobId } = await work(a.orgId, a.id, 'Trip')
      await owner`update jobs set customer_id = null where id = ${jobId}`
      const start = async () => {
        const response = await app.inject({ method: 'POST', url: '/jobs/' + jobId + '/start-commute',
          headers: { ...a.auth, 'x-expected-profile-id': a.profileId, 'idempotency-key': randomUUID() },
          payload: { expectedVersion: (await app.inject({ url: '/jobs/' + jobId, headers: a.auth })).json().data.version } })
        expect(response.statusCode, response.body).toBe(201)
        return new URL(response.json().data.trackingUrl).hash.slice(1)
      }
      const first = await start()
      const track = (token: string) => app.inject({ url: '/public/track/live', headers: { 'x-customer-link': token } })
      const second = await start()
      expect((await track(first)).statusCode).toBe(404)
      expect((await track(second)).statusCode).toBe(200)
      const detail = await app.inject({ url: '/jobs/' + jobId, headers: a.auth })
      expect(detail.body).not.toContain(second)
      expect(detail.json().data.trackingUrl).toBeUndefined()
      await owner`update jobs set status = 'CANCELLED' where id = ${jobId}`
      expect((await track(second)).statusCode).toBe(404)
    } finally {
      collection.mockRestore()
    }
  })

  it('ADR-0096 isolates trip links, limits their lifetime and consumes reviews once', async () => {
    const a = await account()
    await owner`update organisations set abn = '51824753556' where id = ${a.orgId}`
    const b = await account()
    const job = await work(a.orgId, a.id, 'Customer links')
    const id = job.jobId
    await owner`update jobs set status = 'COMMUTING' where id = ${id}`
    await owner`insert into tracking_sessions (tradie_id, job_id, is_active) values (${a.id},${id},true)`
    const issue = (purpose: string, headers = a.auth) => app.inject({ method: 'POST',
      url: '/jobs/' + id + '/customer-link', headers, payload: { purpose } })
    const track = (token: string) => app.inject({ url: '/public/track/live', headers: { 'x-customer-link': token } })
    const review = (token: string, jobId = id) => app.inject({ method: 'POST', url: '/reviews',
      headers: { 'x-customer-link': token }, payload: { jobId, rating: 5, reviewText: 'Very good work.' } })
    expect((await issue('track', b.auth)).statusCode).toBe(404)
    expect((await issue('review')).statusCode).toBe(409)
    const first = await issue('track')
    expect(first.statusCode, first.body).toBe(200)
    const token = new URL(first.json().data.url).hash.slice(1)
    expect(token).toHaveLength(43)
    expect((await issue('track')).statusCode).toBe(200)
    expect(await runtime`select * from customer_link_tokens`).toEqual([])
    const rows = await owner`select token_hash from customer_link_tokens where target_id = ${id}`
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.token_hash).toMatch(/^[a-f0-9]{64}$/)
    expect((await review(token)).statusCode).toBe(401)
    expect((await track(randomUUID())).statusCode).toBe(404)
    await owner`update tracking_sessions set is_active = false where job_id = ${id}`
    const ended = await track(token)
    expect(ended.statusCode, ended.body).toBe(200)
    expect(ended.json().data).toMatchObject({ isActive: false, latitude: null, longitude: null })
    expect((await issue('track')).statusCode).toBe(409)
    await owner`update customer_link_tokens set expires_at = now() where target_id = ${id}`
    expect((await track(token)).statusCode).toBe(404)

    await owner`update jobs set status = 'COMPLETED' where id = ${id}`
    const invoice = await app.inject({ method: 'POST', url: '/invoices',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...job, items: [{ description: 'Work', quantity: 1, unitPriceCents: 1000 }] } })
    expect(invoice.statusCode, invoice.body).toBe(201)
    await owner`update invoices set status = 'PAID' where job_id = ${id}`
    const invite = await issue('review')
    expect(invite.statusCode, invite.body).toBe(200)
    const key = new URL(invite.json().data.url).hash.split('/')[1]
    expect((await track(key)).statusCode).toBe(404)
    expect((await review(key, randomUUID())).statusCode).toBe(401)
    const results = await Promise.all([review(key), review(key)])
    expect(results.map(r => r.statusCode).sort()).toEqual([201, 401])
    expect(await owner`select id from reviews where job_id = ${id}`).toHaveLength(1)
    expect((await issue('review')).statusCode).toBe(409)
  })

  it('restricts unfiltered reads, updates and deletes and clears pooled context on commit and rollback', async () => {
    const a = await account()
    const [b] = await owner`insert into organisations (name, kind, owner_id)
      values ('Second workspace', 'business', ${a.id}) returning id`
    await work(a.orgId, a.id, 'Tenant A')
    await work(b.id, a.id, 'Tenant B')
    expect(await runtime`select id from jobs`).toEqual([])
    await runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      expect(await tx`select title from jobs`).toEqual([{ title: 'Tenant A' }])
      expect(await tx`update jobs set title = 'Updated' returning title`).toEqual([{ title: 'Updated' }])
      expect(await tx`delete from jobs returning title`).toEqual([{ title: 'Updated' }])
    })
    expect(await runtime`select id from jobs`).toEqual([])
    await expect(runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      await tx`insert into customers (org_id, tradie_id, name, phone) values (${b.id}, ${a.id}, 'Forbidden', '0400111222')`
    })).rejects.toMatchObject({ code: '42501' })
    await expect(runtime.begin(async (tx) => {
      await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
      await tx`update customers set org_id = ${b.id}`
    })).rejects.toMatchObject({ code: '42501' })
    expect(await runtime`select id from customers`).toEqual([])
    expect(await owner`select title from jobs where org_id = ${b.id}`).toEqual([{ title: 'Tenant B' }])
  })

  it('serialises concurrent enquiry replays per org with stable jobs and 409 on a mismatched key', async () => {
    const a = await account()
    const [b] = await owner`insert into organisations (name, kind, owner_id)
      values ('Second workspace', 'business', ${a.id}) returning id`
    const enquiryId = randomUUID()
    const payload = { enquiryId, customerName: 'Web enquiry', customerPhone: '0400222111', message: 'Service request', sourceChannel: 'search' }
    const accept = (orgId: string, key: string, id = enquiryId) => app.inject({
      method: 'POST', url: `/internal/orgs/${orgId}/jobs/from-enquiry`,
      headers: { ...serviceHeaders, 'idempotency-key': key }, payload: { ...payload, enquiryId: id },
    })
    const key = randomUUID()
    const responses = await Promise.all([accept(a.orgId, key), accept(a.orgId, key), accept(a.orgId, randomUUID())])
    for (const response of responses) expect(response.statusCode, response.body).toBeLessThan(300)
    expect(new Set(responses.map((response) => response.json().data.jobId)).size).toBe(1)
    expect(new Set(responses.map((response) => response.json().data.customerId)).size).toBe(1)
    expect((await accept(a.orgId, key, randomUUID())).statusCode).toBe(409)
    const other = await accept(b.id, key)
    expect(other.json().data.jobId).not.toBe(responses[0].json().data.jobId)
    expect(await owner`select org_id from jobs where enquiry_id = ${enquiryId}`).toHaveLength(2)
    const jobsResult = await app.inject({ method: 'GET', url: '/jobs', headers: a.auth })
    expect(jobsResult.statusCode, jobsResult.body).toBe(200)
    expect(jobsResult.body).toContain(responses[0].json().data.jobId)
    expect(jobsResult.body).not.toContain(other.json().data.jobId)
  })

  it('rolls back a new customer and key when the enquiry job write fails', async () => {
    const a = await account()
    const enquiryId = randomUUID()
    const key = randomUUID()
    const payload = { enquiryId, customerName: 'Rollback fixture', customerPhone: '0400333000', message: 'Service request' }
    const accept = () => app.inject({
      method: 'POST', url: `/internal/orgs/${a.orgId}/jobs/from-enquiry`,
      headers: { ...serviceHeaders, 'idempotency-key': key }, payload,
    })
    await owner.unsafe(
      `alter table jobs add constraint phase2_enquiry_rollback_fixture check (enquiry_id <> '${enquiryId}'::uuid) not valid`,
    )
    try {
      expect((await accept()).statusCode).toBe(500)
      expect(await owner`select id from customers where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select id from idempotency_keys where key = ${key}`).toEqual([])
    } finally {
      await owner`alter table jobs drop constraint phase2_enquiry_rollback_fixture`
    }
    expect((await accept()).statusCode).toBeLessThan(300)
    expect(await owner`select id from customers where org_id = ${a.orgId}`).toHaveLength(1)
  })

  it('preserves invoice numbers and the current profile when Solo promotes in place', async () => {
    const a = await account()
    await owner`update organisations set abn = '51824753556' where id = ${a.orgId}`
    const invoice = async () => app.inject({ method: 'POST', url: '/invoices',
      headers: { ...a.auth, 'idempotency-key': randomUUID() },
      payload: { ...(await work(a.orgId, a.id, 'Invoice fixture')), items: [{ description: 'Test service', quantity: 1, unitPriceCents: 1000 }] },
    })
    const first = await invoice()
    expect(first.statusCode, first.body).toBe(201)
    const addMember = () => app.inject({ method: 'POST', url: '/admin/members/invite', headers: a.auth,
      payload: { email: 'member@example.test' } })
    for (const response of await Promise.all([addMember(), addMember()])) expect(response.statusCode, response.body).toBe(201)
    // organisation_kind enum order is personal < business
    expect(await owner`select id, kind from organisations where owner_id = ${a.id} order by kind`).toEqual([
      { id: expect.not.stringMatching(a.orgId), kind: 'personal' }, { id: a.orgId, kind: 'business' },
    ])
    expect(await owner`select id from profiles where org_id = ${a.orgId} and account_id = ${a.id}`).toEqual([{ id: a.profileId }])
    const second = await invoice()
    expect(second.statusCode, second.body).toBe(201)
    expect(await owner`select sequence_number from invoices where org_id = ${a.orgId} order by sequence_number`)
      .toEqual([{ sequence_number: 1 }, { sequence_number: 2 }])
  })

  it('sets an irreversible publication epoch for a suspended owner and keeps private identity outside snapshots', async () => {
    const a = await account()
    const patch = await app.inject({ method: 'PATCH', url: '/tradies/profile/storefront', headers: a.auth,
      payload: { name: 'Public work', publicPhone: '+61755550123', publicAddress: '10 Public St' } })
    expect(patch.statusCode, patch.body).toBe(200)
    const read = (kind: 'status' | 'snapshot') => app.inject({
      method: 'GET', url: `/internal/orgs/${a.orgId}/storefront-${kind}`, headers: serviceHeaders,
    })
    const active = await read('snapshot')
    expect(active.statusCode, active.body).toBe(200)
    expect(active.json().data).toMatchObject({ active: true, publicationEpoch: 0,
      profile: { name: 'Public work', phone: '+61755550123', address: '10 Public St', abn: null } })
    await owner`update tradies set is_active = false where id = ${a.id}`
    expect((await read('status')).json().data.active).toBe(false)
    await owner`update tradies set is_active = true where id = ${a.id}`
    expect((await read('status')).json().data).toEqual({ active: true, publicationEpoch: 1 })
    expect((await owner`select type from outbox where org_id = ${a.orgId} order by version`).map(({ type }) => type))
      .toEqual(['organization.updated', 'organization.suspended', 'organization.updated'])
    const { sql } = await import('drizzle-orm')
    const [{ leaked }] = await runtimeDb.execute<{ leaked: number }>(sql`select count(*)::int as leaked from jobs`)
    expect(leaked).toBe(0)
    await tenant.withTenant(a.orgId, () => runtimeDb.transaction(async (tx) => {
      const [row] = await tx.execute<{ org: string }>(sql`select current_setting('app.current_org_id') as org`)
      expect(row.org).toBe(a.orgId)
    }))
  })
  it('sees uncommitted subscription flags in the outbox and rolls back the subscription, version and event together', async () => {
    const a = await account()
    const plan = `fixture-${randomUUID()}`
    billingAccount = a.id
    await owner`insert into subscription_plans (code, display_name, price_cents, stripe_price_id)
      values (${plan}, 'Fixture', 0, ${plan})`
    await owner`insert into plan_entitlements (plan_code, entitlements) values (${plan}, '{"website": true}'::jsonb)`
    const subscription = {
      id: `sub_${randomUUID()}`, customer: `cus_${randomUUID()}`,
      items: { data: [{ price: { id: plan }, current_period_start: Math.floor(Date.now() / 1000),
        current_period_end: Math.floor(Date.now() / 1000) + 86400 }] },
      status: 'active', metadata: { tradieId: a.id, planCode: plan }, trial_end: null, cancel_at_period_end: false,
    } as unknown as Stripe.Subscription
    const { sql } = await import('drizzle-orm')
    const { upsertTradieSubscriptionAndEmit } = await import('../../src/services/billing-webhook.service')
    const abort = new Error('Fixture rollback')
    const route = () => app.inject({
      url: `/internal/orgs/${a.orgId}/storefront-snapshot`, headers: serviceHeaders,
    })
    try {
      await expect(runtimeDb.transaction(async (tx) => {
        await upsertTradieSubscriptionAndEmit(tx, subscription)
        await tx.execute(sql`select set_config('app.current_org_id', ${a.orgId}, true)`)
        const [event] = await tx.execute<{ website: boolean; version: number }>(
          sql`select (payload->'flags'->>'website')::boolean as website, version from outbox where org_id = ${a.orgId}`,
        )
        expect(event).toEqual({ website: true, version: 1 })
        expect((await route()).json().data).toMatchObject({ version: 0 })
        expect(await owner`select * from tradie_subscriptions where tradie_id = ${a.id}`).toEqual([])
        throw abort
      })).rejects.toBe(abort)
      expect(await owner`select * from outbox where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select * from org_versions where org_id = ${a.orgId}`).toEqual([])
      expect(await owner`select * from tradie_subscriptions where tradie_id = ${a.id}`).toEqual([])
      await runtimeDb.transaction((tx) => upsertTradieSubscriptionAndEmit(tx, subscription))
      expect((await route()).json().data).toMatchObject({ version: 1, flags: { website: true } })
    } finally {
      billingAccount = undefined
      await owner`delete from tradie_subscriptions where tradie_id = ${a.id}`
      await owner`delete from subscription_plans where code = ${plan}`
    }
  })

})
