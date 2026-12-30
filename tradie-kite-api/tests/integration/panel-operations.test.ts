import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: { geocodeAddress: vi.fn(async () => null) } }))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL
const timezone = 'Australia/Sydney'
const job = { title: 'Replace tap', address: '1 Example St', day: '2027-01-11', time: '08:45', timezone }
const inline = { ...job, customerName: 'Inline Customer', customerPhone: '0400 000 001' }
type Org = { accountId: string; orgId: string; profileId: string }

describe.skipIf(!fixtureUrl)('ADR-0156 Panel operations', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let auth: { authorization: string }
  let owner: Org
  let other: Org
  let manager: string
  let tradie: string
  let foreignId: string

  async function register(): Promise<Org> {
    const res = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: { email: `p156-${randomUUID()}@example.test`, password: 'LocalPanelFixture123!',
        first_name: 'Panel', last_name: 'Fixture', trade_type: 'OTHER' },
    })
    expect(res.statusCode, res.body).toBe(201)
    const accountId = res.json().data.tradie_id as string
    const [p] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    return { accountId, orgId: p.org_id, profileId: p.id }
  }

  const post = (path: 'customers' | 'jobs', payload: object, key: string = randomUUID(),
    profileId = owner.profileId, orgId = owner.orgId) => api.inject({
    method: 'POST', url: `/internal/orgs/${orgId}/${path}`, payload,
    headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profileId },
  })

  async function read(path: string) {
    const res = await api.inject({ url: `/internal/orgs/${owner.orgId}/${path}`, headers: auth })
    expect(res.statusCode, res.body).toBe(200)
    return res.json().data
  }

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 2 })
    const { env } = await import('../../src/config/env')
    auth = { authorization: `Bearer ${env.INTERNAL_SERVICE_TOKEN}` }
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
    owner = await register()
    other = await register()
    const crew = await register()
    await sql`update organisations set timezone = ${timezone} where id = ${owner.orgId}`
    await sql`update tradies set is_onboarded = true where id = ${owner.accountId}`
    const members = await sql`insert into profiles (org_id, account_id, role, display_name, status)
      values (${owner.orgId}, ${other.accountId}, 'manager', 'Manager', 'active'),
             (${owner.orgId}, ${crew.accountId}, 'tradie', 'Crew', 'active') returning id, role`
    manager = members.find(p => p.role === 'manager')!.id
    tradie = members.find(p => p.role === 'tradie')!.id
    const [foreign] = await sql`insert into customers (org_id, tradie_id, name, phone, suburb)
      values (${other.orgId}, ${other.accountId}, 'North Private', '0400555000', 'North Park') returning id`
    foreignId = foreign.id
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  it('resolves the timezone of the active organisation only', async () => {
    const context = (id: string) => api.inject({
      url: `/internal/accounts/${other.accountId}/panel-context?profileId=${id}`, headers: auth,
    })
    expect((await context(manager)).json().data.timezone).toBe(timezone)
    expect((await context(owner.profileId)).json().data.timezone).toBeNull()
  })

  it('checks service credentials, the actor, tenant and write shape before accepting a create', async () => {
    const body = { name: 'Hidden Customer', phone: '0400555999' }
    const route = `/internal/orgs/${owner.orgId}/customers`
    expect((await api.inject({ method: 'POST', url: route, payload: body })).statusCode).toBe(401)
    expect((await api.inject({ method: 'POST', url: route, headers: auth, payload: body })).statusCode).toBe(403)
    expect((await post('customers', body, '')).statusCode).toBe(422)
    expect((await post('customers', { ...body, orgId: other.orgId })).statusCode).toBe(422)
    for (const profile of [tradie, other.profileId, randomUUID()]) {
      expect((await post('customers', body, randomUUID(), profile)).statusCode).toBe(403)
      expect((await post('jobs', inline, randomUUID(), profile)).statusCode).toBe(403)
    }
    expect((await post('jobs', { ...job, customerId: foreignId })).statusCode).toBe(404)
    expect((await post('jobs', { ...inline, customerId: foreignId })).statusCode).toBe(422)
    expect((await post('jobs', { ...inline, status: 'COMPLETED' })).statusCode).toBe(422)
    expect((await post('jobs', job)).statusCode).toBe(422)
    const rejected = await post('jobs', { ...inline, timezone: 'Australia/Brisbane' }, randomUUID(),
      other.profileId, other.orgId)
    expect(rejected.json().error.code).toBe('ONBOARDING_INCOMPLETE')
    expect((await read('customers?q=Hidden')).items).toEqual([])
  })

  it('creates one customer for concurrent saves, replays only the ID and rejects key reuse with changed fields', async () => {
    const key = randomUUID()
    const body = { name: 'Savings 50%', phone: '0410 000 999', notes: 'Private note' }
    const save = () => post('customers', body, key, manager)
    const [first, second] = await Promise.all([save(), save()])
    expect(first.statusCode, first.body).toBe(201)
    expect(second.statusCode, second.body).toBe(201)
    expect(second.json()).toEqual(first.json())
    const { id } = first.json().data
    expect((await save()).json().data).toEqual({ id })
    const conflict = await post('customers', { ...body, name: 'Different' }, key, manager)
    expect(conflict.statusCode).toBe(409)
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT')
    expect(await sql`select id from customers where org_id = ${owner.orgId} and name = ${body.name}`).toEqual([{ id }])
    expect(await sql`select response from idempotency_keys where org_id = ${owner.orgId} and key = ${key}`)
      .toEqual([{ response: { id } }])
    expect(await sql`select profile_id, account_id from audit_log where org_id = ${owner.orgId} and entity_id = ${id}`)
      .toEqual([{ profile_id: manager, account_id: other.accountId }])
    expect((await read('customers?q=%25')).items).toEqual([expect.objectContaining({ id })])
  })

  it('filters across the org before paging and matches formatted Australian phones and suburbs', async () => {
    const ids = []
    for (const body of [
      { name: 'North A', phone: '+61 400 555 000' },
      { name: 'Second', phone: '0400555001', suburb: 'North Park' },
      { name: 'South B', phone: '0400555002' },
    ]) {
      const result = await post('customers', body)
      expect(result.statusCode, result.body).toBe(201)
      ids.push(result.json().data.id)
    }
    const first = await read('customers?q=north&limit=1')
    const second = await read(`customers?q=north&limit=1&cursor=${first.nextCursor}`)
    expect([...first.items, ...second.items].map(c => c.id)).toEqual([ids[1], ids[0]])
    expect(second.nextCursor).toBeNull()
    expect((await read('customers?q=0400%20555%20000')).items).toEqual([expect.objectContaining({ id: ids[0] })])
  })

  it('creates one unassigned job on the right local day, even after a lost response and a retry', async () => {
    const customer = await post('customers', { name: 'Pat', phone: '0410 123 456' })
    const customerId = customer.json().data.id
    const key = randomUUID()
    const save = () => post('jobs', { ...job, customerId }, key, manager)
    const [first, second] = await Promise.all([save(), save()])
    expect(first.statusCode, first.body).toBe(201)
    expect(second.statusCode, second.body).toBe(201)
    const saved = first.json().data
    expect(saved).toEqual({ customerId, jobId: expect.any(String), scheduledAt: '2027-01-10T21:45:00.000Z' })
    expect(second.json().data).toEqual(saved)
    expect((await save()).json().data).toEqual(saved)
    expect((await post('jobs', { ...job, customerId, time: '09:30' }, key, manager)).statusCode).toBe(409)
    const schedule = await read(`schedule?from=${job.day}&to=${job.day}`)
    expect(schedule.unassigned).toContainEqual(expect.objectContaining({ ...saved, status: 'UPCOMING' }))
    expect((await read(`customers/${customerId}/jobs`)).items).toEqual([expect.objectContaining({ jobId: saved.jobId })])
    expect((await read(`customers/${customerId}`)).jobsCount).toBe(1)
    expect(await sql`select profile_id from audit_log where org_id = ${owner.orgId} and entity_id = ${saved.jobId}`)
      .toEqual([{ profile_id: manager }])
    expect(await sql`select tradie_id, source from jobs where id = ${saved.jobId}`)
      .toEqual([{ tradie_id: owner.accountId, source: 'MANUAL' }])
  })

  it('rejects stale timezone, missing and duplicated daylight-saving times', async () => {
    expect((await post('jobs', { ...inline, timezone: 'Australia/Brisbane' })).json().error.code).toBe('TIMEZONE_CHANGED')
    for (const day of ['2027-04-04', '2027-10-03']) {
      const rejected = await post('jobs', { ...inline, day, time: '02:15' })
      expect(rejected.statusCode, rejected.body).toBe(422)
      expect(rejected.json().error.code).toBe('INVALID_LOCAL_TIME')
    }
  })

  it('matches only an unambiguous name and phone pair and rolls back any failed create', async () => {
    const first = await post('jobs', inline)
    expect(first.statusCode, first.body).toBe(201)
    const second = await post('jobs', { ...inline, customerPhone: '+61400000001' })
    expect(second.json().data.customerId).toBe(first.json().data.customerId)
    const otherName = await post('jobs', { ...inline, customerName: 'Other Name' })
    expect(otherName.json().data.customerId).not.toBe(first.json().data.customerId)
    await post('customers', { name: inline.customerName, phone: inline.customerPhone })
    const usage = () => sql`select count from usage_counters where tradie_id = ${owner.accountId} and key = 'jobsCreated'`
    const before = await usage()
    const key = randomUUID()
    const failed = await post('jobs', inline, key)
    expect(failed.json().error.code).toBe('CUSTOMER_AMBIGUOUS')
    expect(await usage()).toEqual(before)
    expect(await sql`select id from idempotency_keys where key = ${key}`).toEqual([])
  })

  it('checks the owner quota for a manager and creates neither a customer nor a job when exhausted', async () => {
    const [override] = await sql`insert into entitlement_overrides (tradie_id, entitlements, reason)
      values (${owner.accountId}, '{"maxJobsPerMonth":0}', 'fixture') returning id`
    try {
      const result = await post('jobs', { ...inline, customerName: 'At Limit' }, randomUUID(), manager)
      expect(result.statusCode).toBe(403)
      expect(result.json().error.code).toBe('SUBSCRIPTION_LIMIT_REACHED')
      expect((await read('customers?q=Limit')).items).toEqual([])
    } finally {
      await sql`delete from entitlement_overrides where id = ${override.id}`
    }
  })

  describe('quotes', () => {
    const lines = [{ description: 'Tap repair', kind: 'labour', quantity: 1.5, unitPriceCents: 10000 }]
    const draft = (customerId: string) => ({ customerId, items: lines })
    async function makeCustomer() {
      const response = await post('customers', { name: 'Panel Customer', phone: '0410 555 121' })
      expect(response.statusCode, response.body).toBe(201)
      return response.json().data.id as string
    }
    const quote = (method: 'POST' | 'PUT' | 'GET', path: string, payload?: object, key: string = randomUUID(),
      profileId = manager) => api.inject({
      method, url: `/internal/orgs/${owner.orgId}/quotes${path}`, payload,
      headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profileId },
    })

    it('checks profile, customer, job, ownership and line prices before storing a draft', async () => {
      const customerId = await makeCustomer()
      const { jobId } = (await post('jobs', { ...job, customerId })).json().data
      for (const actor of [tradie, other.profileId]) {
        expect((await quote('POST', '', draft(customerId), randomUUID(), actor)).statusCode).toBe(403)
      }
      expect((await quote('POST', '', draft(foreignId))).statusCode).toBe(404)
      expect((await quote('POST', '', draft(customerId), '')).statusCode).toBe(422)
      expect((await quote('POST', '', { ...draft(customerId), items: [{ ...lines[0], quantity: 1.0001 }] })).statusCode).toBe(422)
      expect((await quote('POST', '', { ...draft(customerId), items: [{ ...lines[0], unitPriceCents: 0 }] })).statusCode).toBe(422)
      const otherCustomerId = await makeCustomer()
      expect((await quote('POST', '', { ...draft(otherCustomerId), jobId })).statusCode).toBe(409)
      const created = await quote('POST', '', { ...draft(customerId), jobId })
      expect(created.statusCode, created.body).toBe(201)
      const { id, updatedAt } = created.json().data
      expect((await quote('GET', '/' + id, undefined, randomUUID(), tradie)).statusCode).toBe(403)
      expect((await quote('GET', '/' + id)).json().data).toMatchObject({ jobId, jobTitle: job.title })
      await sql`update jobs set status = 'CANCELLED' where id = ${jobId}`
      const conflict = await quote('POST', '/' + id + '/share', { updatedAt })
      expect(conflict.statusCode).toBe(409)
      expect(conflict.json().error.code).toBe('QUOTE_JOB_UNAVAILABLE')
    })

    it('reopens only requested drafts and rejects stale edits, changed retry payloads and stale share', async () => {
      const customerId = await makeCustomer()
      const key = randomUUID()
      const save = () => quote('POST', '', draft(customerId), key)
      const [first, replay] = await Promise.all([save(), save()])
      expect(first.statusCode, first.body).toBe(201)
      expect(replay.json()).toEqual(first.json())
      const { id, updatedAt } = first.json().data
      const path = '/' + id
      expect((await read('quotes')).items.some((q: { id: string }) => q.id === id)).toBe(false)
      expect((await read('quotes?state=draft')).items).toContainEqual(expect.objectContaining({
        id, customerId, jobId: null, state: 'draft', sentAt: null,
      }))
      const detail = await quote('GET', path)
      expect(detail.statusCode, detail.body).toBe(200)
      expect(detail.json().data).toMatchObject({
        id, updatedAt, status: 'draft', items: lines, customerId, totalCents: 15000,
      })
      const changed = { customerId, items: [{ ...lines[0], quantity: 1.125 }] }
      expect((await quote('POST', '', changed, key)).json().error.code).toBe('IDEMPOTENCY_CONFLICT')
      const updateKey = randomUUID()
      const update = () => quote('PUT', path, { updatedAt, draft: changed }, updateKey)
      const edit = await update()
      expect(edit.statusCode, edit.body).toBe(200)
      expect((await update()).json()).toEqual(edit.json())
      expect((await quote('PUT', path, { updatedAt, draft: draft(customerId) })).json().error.code).toBe('QUOTE_CHANGED')
      expect((await quote('POST', path + '/share', { updatedAt })).json().error.code).toBe('QUOTE_CHANGED')
      expect((await quote('GET', path)).json().data).toMatchObject({ totalCents: 11250, items: changed.items })
      expect(await sql`select action, profile_id from audit_log where entity_id = ${id} order by at`).toEqual([
        { action: 'quote.created', profile_id: manager }, { action: 'quote.updated', profile_id: manager },
      ])
    })

    it('returns each private link once, keeps expiry on re-share and shows the decision and linked job', async () => {
      const customerId = await makeCustomer()
      const created = await quote('POST', '', draft(customerId), randomUUID(), owner.profileId)
      const { id, updatedAt } = created.json().data
      const path = '/' + id
      const key = randomUUID()
      const share = () => quote('POST', path + '/share', { updatedAt }, key)
      const [issued, duplicate] = (await Promise.all([share(), share()])).sort((a, b) => a.statusCode - b.statusCode)
      expect(issued.statusCode).toBe(200)
      expect(issued.headers['cache-control']).toContain('no-store')
      expect(duplicate.statusCode).toBe(409)
      expect(duplicate.json().error.code).toBe('LINK_ALREADY_ISSUED')
      expect((await share()).json().error.code).toBe('LINK_ALREADY_ISSUED')
      const link = issued.json().data
      const token = new URL(link.url).hash.slice(1)
      const current = (await quote('GET', path)).json().data
      expect(current.status).toBe('sent')
      expect(current.validUntil).toBe(link.validUntil)
      const again = await quote('POST', path + '/share', { updatedAt: current.updatedAt })
      expect(again.statusCode).toBe(200)
      expect(again.json().data.validUntil).toBe(link.validUntil)
      expect(new URL(again.json().data.url).hash.slice(1) === token).toBe(false)
      const [count] = await sql`select count(*)::int n from quote_events where quote_id = ${id} and kind = 'sent'`
      expect(count.n).toBe(1)
      const stored = await sql`select response from idempotency_keys where org_id = ${owner.orgId} and key = ${key}`
      expect(stored).toEqual([{ response: { id } }])
      const audit = await sql`select * from audit_log where entity_id = ${id}`
      expect(JSON.stringify([stored, audit, current, duplicate.json()]).includes(token)).toBe(false)
      const accepted = await api.inject({ method: 'POST', url: '/public/quote/decision',
        headers: { 'x-customer-link': token }, payload: { decision: 'accepted' } })
      expect(accepted.statusCode, accepted.body).toBe(200)
      const detail = (await quote('GET', path)).json().data
      expect(detail).toMatchObject({ id, status: 'accepted', jobId: expect.any(String), jobTitle: lines[0].description })
      expect((await read('quotes?state=accepted')).items)
        .toContainEqual(expect.objectContaining({ id, state: 'accepted', jobId: detail.jobId, sentAt: expect.any(String) }))
      expect((await quote('POST', path + '/share', { updatedAt: detail.updatedAt })).statusCode).toBe(409)
    })

    it('filters expired rows by organisation date without inventing a send time for legacy data', async () => {
      const customerId = await makeCustomer()
      const [legacy] = await sql`insert into quotes (org_id, customer_id, status, valid_until, total_cents, gst_cents)
        values (${owner.orgId}, ${customerId}, 'sent', current_date - 2, 1000, 0) returning id`
      expect((await read('quotes?state=expired')).items)
        .toContainEqual(expect.objectContaining({ id: legacy.id, state: 'expired', sentAt: null }))
      expect((await read('quotes?state=notOpened')).items.some((q: { id: string }) => q.id === legacy.id)).toBe(false)
    })
  })
})
