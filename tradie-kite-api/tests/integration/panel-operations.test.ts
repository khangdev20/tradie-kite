import { randomUUID } from 'node:crypto'
import { priceBookLines } from '@tradiemate/contracts'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

  // Model the Panel CRM client separately from the existing tests (100 requests/min per IP).
  const crmPost = (path: 'customers' | 'imports/preview' | 'imports/commit' | 'quotes/from-enquiry' | 'jobs/from-enquiry',
    payload: object, key: string = randomUUID(), profileId = owner.profileId) => api.inject({
    method: 'POST', remoteAddress: '127.0.0.2', url: `/internal/orgs/${owner.orgId}/${path}`, payload,
    headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profileId },
  })

  it('imports only reviewed rows, rejects foreign or stale choices, and replays atomically', async () => {
    const csv = 'Company Name,Mobile,Email\r\n"East, Studio",0412 999 123,studio@example.test\r\nWrong,bad,\r\nShared,0400555000,'
    const preview = await crmPost('imports/preview', { csv })
    expect(preview.statusCode, preview.body).toBe(200)
    const { rows, revision } = preview.json().data
    expect(rows[0].customer).toMatchObject({ name: 'East, Studio', phone: '+61412999123' })
    expect(rows[1].error).toBeTruthy()
    expect(rows[2].matches).toEqual([])
    const decisions = [{ action: 'create' }, { action: 'skip' }, { action: 'skip' }]
    const body = { csv, revision, decisions }
    expect((await crmPost('imports/commit', body, randomUUID(), tradie)).statusCode).toBe(403)
    expect((await crmPost('imports/commit', { ...body, decisions: [decisions[0], decisions[1],
      { action: 'update', customerId: foreignId }] })).statusCode).toBe(409)
    const key = randomUUID()
    const saved = await crmPost('imports/commit', body, key)
    expect(saved.statusCode, saved.body).toBe(200)
    expect(saved.json().data).toEqual({ created: 1, updated: 0, skipped: 2 })
    expect((await crmPost('imports/commit', body, key)).json().data).toEqual(saved.json().data)
    expect((await crmPost('imports/commit', body)).statusCode).toBe(409)
    const after = await crmPost('imports/preview', { csv })
    expect(after.json().data.rows[0].matches).toHaveLength(1)
    const customerId = after.json().data.rows[0].matches[0].id
    const change = 'Name,Phone,Suburb\nStudio East,+61412999123,West End'
    const changes = await crmPost('imports/preview', { csv: change })
    const update = await crmPost('imports/commit', {
      csv: change, revision: changes.json().data.revision, decisions: [{ action: 'update', customerId }],
    }, randomUUID(), manager)
    expect(update.statusCode, update.body).toBe(200)
    expect(update.json().data).toEqual({ created: 0, updated: 1, skipped: 0 })
    const [updated] = await sql`select name, email, suburb from customers where id = ${customerId}`
    expect(updated).toMatchObject({ name: 'Studio East', email: 'studio@example.test', suburb: 'West End' })
  })

  it('requires a customer choice and links concurrent drafts and the unscheduled job to one customer', async () => {
    const created = await crmPost('customers', { name: 'Fixture', phone: '0412 123 456' })
    const duplicate = await crmPost('customers', { name: 'Taylor', phone: '+61412123456' })
    expect(duplicate.statusCode, duplicate.body).toBe(409)
    expect(duplicate.body).toContain(created.json().data.id)
    const input = { enquiryId: randomUUID(), customerName: 'Taylor', customerPhone: '+61412123456',
      intakeChannel: 'panel_manual', message: 'Fix tap', amountCents: 15900 }
    const ambiguous = await crmPost('quotes/from-enquiry', input)
    expect(ambiguous.statusCode, ambiguous.body).toBe(409)
    expect(ambiguous.body).toContain(created.json().data.id)
    expect((await crmPost('quotes/from-enquiry', { ...input, customerId: foreignId })).statusCode).toBe(404)
    const payload = { ...input, customerId: created.json().data.id }
    const results = await Promise.all([crmPost('quotes/from-enquiry', payload), crmPost('quotes/from-enquiry', payload)])
    for (const result of results) expect(result.statusCode, result.body).toBe(200)
    expect(results[0].json().data).toEqual(results[1].json().data)
    const accepted = await crmPost('jobs/from-enquiry', input)
    expect(accepted.statusCode, accepted.body).toBe(200)
    expect(accepted.json().data.customerId).toBe(payload.customerId)
    const [linked] = await sql`select total_cents from quotes where enquiry_id = ${input.enquiryId}`
    expect(linked.total_cents).toBe(input.amountCents)
  })

  it('exposes confirmed voice messages once, scoped to the org, with automatic SMS off', async () => {
    const { saveConfirmedMessage } = await import('../../src/services/missed-call/inbox')
    const record = { scope: owner, providerCallId: randomUUID(), confirmedAt: Date.now(),
      message: { name: 'Test Caller', callback: '+61491570156', request: 'Fix tap', suburb: 'West End', preferredTime: 'Morning' } }
    const { simulateConfirmedCall } = await import('../fixtures/missed-call-flow')
    const id = await simulateConfirmedCall(record, saveConfirmedMessage)
    expect(await saveConfirmedMessage(record)).toBe(id)
    const list = (org: Org) => api.inject({ remoteAddress: '127.0.0.2', url: `/internal/orgs/${org.orgId}/missed-calls`,
      headers: { ...auth, 'x-actor-profile-id': org.profileId } })
    const calls = await list(owner)
    expect(calls.statusCode, calls.body).toBe(200)
    expect(calls.json().data).toMatchObject({ textBackEnabled: false, items: [{ id, name: 'Test Caller' }] })
    expect((await list(other)).json().data.items).toEqual([])
    expect((await list({ ...owner, profileId: manager })).json().data.items).toEqual([])
    const moved = await api.inject({ method: 'POST', url: `/internal/orgs/${owner.orgId}/missed-calls/${id}/archive`,
      headers: { ...auth, 'x-actor-profile-id': owner.profileId }, payload: {} })
    expect(moved.statusCode).toBe(200)
    expect((await list(owner)).json().data.items).toEqual([])
    const [archived] = await sql`select "from", extracted_data from call_logs where id = ${id}`
    expect(archived).toMatchObject({ from: '[hidden]', extracted_data: null })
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
    expect((await post('customers', { name: inline.customerName, phone: inline.customerPhone, confirmDuplicate: true })).statusCode).toBe(201)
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
      const response = await post('customers', { name: 'Panel Customer', phone: '0410 555 121', confirmDuplicate: true })
      expect(response.statusCode, response.body).toBe(201)
      return response.json().data.id as string
    }
    const quote = (method: 'POST' | 'PUT' | 'GET', path: string, payload?: object, key: string = randomUUID(),
      profileId = manager) => api.inject({
      method, remoteAddress: '127.0.0.14', url: `/internal/orgs/${owner.orgId}/quotes${path}`, payload,
      headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profileId },
    })

    it('edits choices, rejects incomplete offers and invoices only the approved package, common work and extras', async () => {
      const customerId = await makeCustomer()
      const item = (description: string, unitPriceCents: number) => ({ kind: 'material', description, quantity: 1, unitPriceCents })
      const common = item('Visit', 500)
      const good = { ...item('Basic', 1000), optionGroup: 'good' }
      const better = { ...item('Plus', 2005), optionGroup: 'better' }
      const extra = { ...item('Hose', 105), isOptional: true }
      const unchosen = { ...item('Unused', 999), isOptional: true }
      for (const items of [[good], [extra], [{ ...good, isOptional: true }, better], [{ ...good, isSelected: true }, better]]) {
        expect((await quote('POST', '', { customerId, items })).statusCode).toBe(422)
      }
      await sql`update organisations set gst_registered = true, abn = '10000000000' where id = ${owner.orgId}`
      const { id, updatedAt } = (await quote('POST', '', { customerId, items: [common] })).json().data
      const items = [common, good, better, extra, unchosen]
      const path = '/' + id
      const edited = await quote('PUT', path, { updatedAt, draft: { customerId, items } })
      expect(edited.statusCode, edited.body).toBe(200)
      const detail = (await quote('GET', path)).json().data
      expect(detail).toMatchObject({ totalCents: 1650, gstCents: 150, items })
      const shared = await quote('POST', path + '/share', { updatedAt: detail.updatedAt })
      const token = new URL(shared.json().data.url).hash.slice(1)
      const approval = await api.inject({ method: 'POST', url: '/public/quote/decision', remoteAddress: '127.0.0.90',
        headers: { 'x-customer-link': token }, payload: { decision: 'accepted', selection: {
          optionGroup: 'better', optionalIndexes: [3], expectedTotalCents: 2871,
        } } })
      expect(approval.statusCode, approval.body).toBe(200)
      const accepted = (await quote('GET', path)).json().data
      expect(accepted).toMatchObject({ totalCents: 2871, gstCents: 261, items: [common, better, extra] })
      const [job] = await sql`select title from jobs where id = ${accepted.jobId}`
      expect(job.title).toBe(better.description)
      const stored = await sql`select is_selected, gst_cents from quote_items where quote_id = ${id} order by sort_order`
      expect(stored.map(row => row.is_selected)).toEqual([true, false, true, true, false])
      expect(stored.map(row => row.gst_cents)).toEqual([50, 0, 201, 10, 0])
      await sql`update jobs set status = 'COMPLETED' where id = ${accepted.jobId}`
      const pay = (path: string, payload?: object) => api.inject({
        method: payload ? 'POST' : 'GET', url: `/internal/orgs/${owner.orgId}/payments/${path}`, payload,
        remoteAddress: '127.0.0.90', headers: { ...auth, 'idempotency-key': randomUUID(), 'x-actor-profile-id': owner.profileId },
      })
      const bill = { customerId, jobId: accepted.jobId, quoteId: id, expectedGstRegistered: true,
        items: [common, better, extra].map(({ description, unitPriceCents, quantity }) => ({ description, unitPriceCents, quantity })) }
      expect((await pay('invoices/preview', { ...bill, items: bill.items.slice(0, 2) })).statusCode).toBe(409)
      expect((await pay('invoices/preview', bill)).json().data.totalCents).toBe(2871)
      const invoice = await pay('invoices', { ...bill, expectedTotalCents: 2871 })
      expect(invoice.statusCode, invoice.body).toBe(201)
      expect((await pay('invoices/' + invoice.json().data.id)).json().data)
        .toMatchObject({ approvedLineCount: 3, items: bill.items, totalCents: 2871 })
      await sql`update organisations set gst_registered = false, abn = null where id = ${owner.orgId}`
    })

    it.each(['job first', 'quote then job', 'approval first', 'concurrent'])(
      'keeps one enquiry, customer, quota slot and job for %s', async order => {
        const n = ['job first', 'quote then job', 'approval first', 'concurrent'].indexOf(order)
        const input = { enquiryId: randomUUID(), customerName: 'Intake fixture', customerPhone: '040000030' + n,
          address: '10 Service Rd', suburb: 'Parkside', intakeChannel: n === 2 ? 'missed_call' : 'panel_link',
          message: 'Tap repair', amountCents: 15900 }
        const usage = async () => (await sql`select coalesce(sum(count),0)::int n from usage_counters
          where tradie_id = ${owner.accountId} and key = 'jobsCreated'`)[0].n
        const before = await usage()
        const create = () => crmPost('jobs/from-enquiry', input)
        const first = n === 0 ? await create() : null
        const draft = await crmPost('quotes/from-enquiry', input)
        expect(draft.statusCode, draft.body).toBe(200)
        const { quoteId, customerId } = draft.json().data
        const path = '/' + quoteId
        const detail = (await quote('GET', path)).json().data
        expect(detail.fromEnquiry).toBe(true)
        if (n === 0) {
          const edit = await quote('PUT', path, { updatedAt: detail.updatedAt,
            draft: { customerId, jobId: null, items: lines } })
          expect(edit.statusCode).toBe(409)
        }
        const link = await quote('POST', path + '/share', { updatedAt: detail.updatedAt })
        expect(link.statusCode, link.body).toBe(200)
        const token = new URL(link.json().data.url).hash.slice(1)
        const approve = () => api.inject({ method: 'POST', url: '/public/quote/decision', remoteAddress: '127.0.0.16',
          headers: { 'x-customer-link': token }, payload: { decision: 'accepted' } })
        const created = first ?? (n === 1 ? await create() : null)
        const [accepted, jobRes] = n === 3 ? await Promise.all([approve(), create()]) : [await approve(), created ?? await create()]
        expect(accepted.statusCode, accepted.body).toBe(200)
        expect(accepted.body).not.toContain(input.address)
        expect(jobRes.statusCode, jobRes.body).toBe(200)
        const { jobId } = jobRes.json().data
        expect((await approve()).statusCode).toBe(200)
        expect((await create()).json().data.jobId).toBe(jobId)
        expect((await quote('GET', path)).json().data).toMatchObject({ jobId, customerId, status: 'accepted' })
        const rows = await sql`select id, source, address, enquiry_id, scheduled_at from jobs
          where org_id=${owner.orgId} and customer_id=${customerId}`
        expect(rows).toEqual([{ id: jobId, source: n === 2 ? 'PHONE_CALL' : 'PANEL',
          address: input.address, enquiry_id: input.enquiryId, scheduled_at: null }])
        expect((await sql`select total_jobs from customers where id=${customerId}`)[0].total_jobs).toBe(1)
        expect(await usage()).toBe(before + 1)
      })

    it('preserves a legacy linked job and refuses to merge two historical jobs for one enquiry', async () => {
      const input = { enquiryId: randomUUID(), customerName: 'Legacy fixture', customerPhone: '0400000388',
        intakeChannel: 'panel_manual', message: 'Repair sink', amountCents: 12000 }
      const draft = await crmPost('quotes/from-enquiry', input)
      const { quoteId, customerId } = draft.json().data
      const [legacy] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, source)
        values (${owner.orgId}, ${owner.accountId}, ${customerId}, 'Legacy quote job', 'WEBSITE') returning id`
      await sql`update quotes set status='accepted', job_id=${legacy.id} where id=${quoteId}`
      const projection = await api.inject({
        method: 'POST', url: `/internal/orgs/${owner.orgId}/enquiries/jobs`, remoteAddress: '127.0.0.15',
        headers: { ...auth, 'x-actor-profile-id': manager }, payload: { ids: [input.enquiryId] },
      })
      expect(projection.json().data).toMatchObject([{ jobId: legacy.id, scheduledAt: null }])
      const reuse = await crmPost('jobs/from-enquiry', input)
      expect(reuse.json().data).toEqual({ jobId: legacy.id, customerId })
      await sql`insert into jobs (org_id, tradie_id, customer_id, title, enquiry_id, source)
        values (${owner.orgId}, ${owner.accountId}, ${customerId}, 'Prior manual conversion', ${input.enquiryId}, 'PANEL')`
      const ambiguous = await crmPost('jobs/from-enquiry', input)
      expect(ambiguous.statusCode).toBe(409)
      expect(ambiguous.body).toContain('ENQUIRY_JOB_CONFLICT')
      expect(await sql`select id from jobs where customer_id=${customerId}`).toHaveLength(2)
      expect((await sql`select job_id from quotes where id=${quoteId}`)[0].job_id).toBe(legacy.id)
    })

    it('keeps waiting jobs across weeks and schedules the original once with actor, local time and version checks', async () => {
      const input = { enquiryId: randomUUID(), customerName: 'Queue fixture', customerPhone: '0400000366',
        intakeChannel: 'panel_manual', message: 'Test a valve' }
      const result = await crmPost('jobs/from-enquiry', input)
      expect(result.statusCode, result.body).toBe(200)
      const id = result.json().data.jobId
      const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', path: string, payload?: object,
        key = randomUUID(), profile = manager, org = owner.orgId) => api.inject({
        method, remoteAddress: '127.0.0.15', url: '/internal/orgs/' + org + '/' + path, payload,
        headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profile },
      })
      const board = async (day: string) => (await call('GET', 'schedule?from=' + day + '&to=' + day)).json().data
      const early = await board('2027-01-01')
      const pending = early.unscheduledJobs.find((j: { jobId: string }) => j.jobId === id)
      expect(pending).toMatchObject({ title: input.message, version: 1 })
      expect((await board('2027-01-25')).unscheduledJobs).toContainEqual(pending)
      expect(early.unassigned).not.toContainEqual(expect.objectContaining({ jobId: id }))
      const path = 'jobs/' + id
      const day = '2027-01-14'
      const body = { profileId: manager, day, time: '13:30', timezone, expectedVersion: pending.version }
      const patch = (extra: object, key = randomUUID(), actor = manager, org = owner.orgId) =>
        call('PATCH', path + '/schedule', { ...body, ...extra }, key, actor, org)
      expect((await call('PUT', path + '/assignment', { profileId: manager, day })).statusCode).toBe(409)
      expect((await patch({}, randomUUID(), tradie)).statusCode).toBe(403)
      expect((await patch({}, randomUUID(), other.profileId, other.orgId)).statusCode).toBe(404)
      expect((await patch({ profileId: other.profileId })).statusCode).toBe(404)
      expect((await patch({ expectedVersion: 0 })).statusCode).toBe(409)
      expect((await patch({ time: '' })).statusCode).toBe(422)
      expect((await patch({ timezone: 'Australia/Perth' })).statusCode).toBe(409)
      for (const transition of ['2027-04-04', '2027-10-03']) {
        expect((await patch({ day: transition, time: '02:30' })).statusCode).toBe(422)
      }
      const keys = [randomUUID(), randomUUID()]
      const replies = await Promise.all(keys.map(k => patch({}, k)))
      expect(replies.map(r => r.statusCode).sort()).toEqual([200, 409])
      const key = keys[replies.findIndex(r => r.statusCode === 200)]
      expect((await patch({}, key)).statusCode).toBe(200)
      expect((await patch({ time: '15:00' }, key)).statusCode).toBe(409)
      const saved = await board(day)
      expect(saved.unscheduledJobs).not.toContainEqual(expect.objectContaining({ jobId: id }))
      expect(saved.days[0].people.find((r: {profileId: string}) => r.profileId === manager).jobs)
        .toContainEqual(expect.objectContaining({ jobId: id, scheduledAt: '2027-01-14T02:30:00.000Z' }))
      expect((await call('POST', 'enquiries/jobs', { ids: [input.enquiryId] })).json().data)
        .toEqual([{ jobId: id, enquiryId: input.enquiryId, status: 'UPCOMING', scheduledAt: '2027-01-14T02:30:00.000Z' }])
      expect((await sql`select version from jobs where id=${id}`)[0].version).toBe(2)
      expect(await sql`select id from audit_log where entity_id=${id} and action='job.scheduled'`).toHaveLength(1)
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
      expect(current.sentAt).toBeNull()
      const [issuedOnly] = await sql`select count(*)::int n from quote_events where quote_id = ${id} and kind = 'sent'`
      expect(issuedOnly.n).toBe(0)
      expect((await quote('POST', path + '/sent', { updatedAt: '2020-01-01T00:00:00.000Z' })).statusCode).toBe(409)
      const mark = () => quote('POST', path + '/sent', { updatedAt: current.updatedAt })
      const [marked, replayed] = await Promise.all([mark(), mark()])
      expect(marked.statusCode, marked.body).toBe(200)
      expect(marked.json().data).toEqual({ id, sentAt: expect.any(String) })
      expect(replayed.json().data).toEqual(marked.json().data)
      expect((await quote('GET', path)).json().data.sentAt).toBe(marked.json().data.sentAt)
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
      expect((await quote('POST', path + '/sent', { updatedAt: detail.updatedAt })).statusCode).toBe(409)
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

  const book = (method: 'POST' | 'PUT' | 'GET' | 'DELETE', path = '', payload?: object,
    profileId = manager, key: string = randomUUID(), orgId = owner.orgId) => api.inject({
    method, remoteAddress: '127.0.0.80', url: `/internal/orgs/${orgId}/price-book${path}`, payload,
    headers: { ...auth, 'idempotency-key': key, 'x-actor-profile-id': profileId },
  })
  const kit = { name: 'Tap kit', itemKind: 'KIT', gstIncluded: true, kitLines: [
    { description: 'Install mixer', kind: 'labour', quantity: 1.5, unitPriceCents: 11000 },
    { description: 'Washer', kind: 'material', quantity: 2, unitPriceCents: 550 },
  ] }

  it('scopes Price Book paging, edits, retries and soft deletion to the current owner or manager', async () => {
    const item = { name: 'Visit', itemKind: 'LABOUR', gstIncluded: false, unitPriceCents: 6500 }
    for (const profile of [tradie, other.profileId]) {
      expect((await book('GET', '', undefined, profile)).statusCode).toBe(403)
      expect((await book('POST', '', item, profile)).statusCode).toBe(403)
    }
    for (const invalid of [
      { ...item, orgId: other.orgId }, { ...item, unitPriceCents: -1 }, { ...item, kitLines: kit.kitLines },
      { ...kit, kitLines: kit.kitLines.slice(0, 1) }, { ...kit, kitLines: [kit, kit] },
      { ...kit, kitLines: Array(51).fill(kit.kitLines[0]) },
      { ...kit, kitLines: kit.kitLines.map(line => ({ ...line, quantity: 1.0001 })) },
      { ...kit, kitLines: kit.kitLines.map(line => ({ ...line, quantity: 99999, unitPriceCents: 999999999 })) },
    ]) expect((await book('POST', '', invalid)).statusCode).toBe(422)

    const key = randomUUID()
    const [saved, retried] = await Promise.all([book('POST', '', item, manager, key), book('POST', '', item, manager, key)])
    expect(saved.statusCode, saved.body).toBe(201)
    const { id } = saved.json().data
    expect(retried.json().data).toEqual({ id })
    expect((await book('POST', '', kit, manager, key)).statusCode).toBe(409)
    await sql`insert into parts_library_items (org_id, trade_type, name, default_price_cents)
      values (${owner.orgId}, 'OTHER', 'Bolts', 55), (null, 'OTHER', 'Global', 90)`
    const first = (await book('GET', '?limit=1', undefined, owner.profileId)).json().data
    expect(first.items[0].item).toEqual({ name: 'Bolts', itemKind: 'MATERIAL', gstIncluded: true, unitPriceCents: 55 })
    const page = (await book('GET', '?limit=1&cursor=' + first.nextCursor)).json().data
    expect(page).toMatchObject({ items: [{ id, item }], nextCursor: null })
    const { revision } = page.items[0]
    const edit = { revision, item: { ...item, unitPriceCents: 8500 } }
    expect((await book('GET', '', undefined, other.profileId, randomUUID(), other.orgId)).json().data.items).toEqual([])
    expect((await book('PUT', '/' + id, edit, other.profileId, randomUUID(), other.orgId)).statusCode).toBe(404)
    expect((await book('PUT', '/' + id, edit, owner.profileId)).statusCode).toBe(200)
    expect((await book('PUT', '/' + id, { revision, item })).statusCode).toBe(409)
    expect((await book('DELETE', '/' + id + '?revision=' + revision)).statusCode).toBe(409)
    const latest = (await book('GET', '?q=visit')).json().data.items[0]
    const remove = () => book('DELETE', '/' + id + '?revision=' + latest.revision, undefined, manager, key)
    expect((await remove()).statusCode).toBe(200)
    expect((await remove()).statusCode).toBe(200)
    expect((await book('GET', '?q=visit')).json().data.items).toEqual([])
    expect(await sql`select is_active from parts_library_items where id = ${id}`).toEqual([{ is_active: false }])
    expect(await sql`select action from audit_log where entity_id = ${id} order by action`).toEqual([
      { action: 'price_book.archived' }, { action: 'price_book.created' }, { action: 'price_book.updated' },
    ])
  })

  describe('owner invoices', () => {
    let client = 150
    beforeEach(() => { client++ })
    const line = { description: 'Tap repair', quantity: 1.25, unitPriceCents: 8000 }
    const extra = { description: 'Additional work', quantity: 1.005, unitPriceCents: 100 }
    const request = (path: string, payload?: object, key: string = randomUUID(), actor = owner.profileId) =>
      api.inject({
        method: payload ? 'POST' : 'GET', url: `/internal/orgs/${owner.orgId}/payments/${path}`, payload,
        remoteAddress: `127.0.0.${client}`,
        headers: { ...auth, ...(key && { 'idempotency-key': key }), ...(actor && { 'x-actor-profile-id': actor }) },
      })
    async function invoiceJob(name: string, status = 'COMPLETED', org = owner) {
      const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
        values (${org.orgId}, ${org.accountId}, ${name}, '0400123456') returning id`
      const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, status)
        values (${org.orgId}, ${org.accountId}, ${customer.id}, ${'Repair ' + name}, ${status}) returning id`
      return { jobId: job.id as string, customerId: customer.id as string, expectedGstRegistered: false, items: [line] }
    }
    async function accepted(body: { jobId: string; customerId: string }, description: string) {
      const [quote] = await sql`insert into quotes (org_id, job_id, customer_id, status, total_cents, gst_cents)
        values (${owner.orgId}, ${body.jobId}, ${body.customerId}, 'accepted', 11000, 1000) returning id`
      await sql`insert into quote_items (org_id, quote_id, description, qty, kind, unit_price_cents, line_total_cents, gst_cents)
        values (${owner.orgId}, ${quote.id}, ${description}, 1.25, 'labour', 8000, 10000, 1000)`
      return quote.id as string
    }

    it('keeps saved quote and invoice values after a shared kit is repriced and archived', async () => {
      await sql`update organisations set abn = '10000000000', gst_registered = true where id = ${owner.orgId}`
      const job = await invoiceJob('Price Book')
      const saved = await book('POST', '', kit)
      expect(saved.statusCode, saved.body).toBe(201)
      const catalog = (await book('GET', '?q=WASHER')).json().data
      expect(catalog.gstRegistered).toBe(true)
      const [{ id, item, revision }] = catalog.items
      expect(item).toEqual(kit)
      const items = priceBookLines(item, catalog.gstRegistered)
      expect(items.map(line => line.unitPriceCents)).toEqual([10000, 500])
      const quote = await api.inject({
        method: 'POST', url: `/internal/orgs/${owner.orgId}/quotes`, remoteAddress: '127.0.0.80',
        headers: { ...auth, 'x-actor-profile-id': manager, 'idempotency-key': randomUUID() },
        payload: { customerId: job.customerId, items },
      })
      expect(quote.statusCode, quote.body).toBe(201)
      items[1].quantity = 3
      const invoice = await request('invoices', {
        ...job, expectedGstRegistered: true, expectedTotalCents: 18150,
        items: items.map(({ description, quantity, unitPriceCents }) => ({ description, quantity, unitPriceCents })),
      })
      expect(invoice.statusCode, invoice.body).toBe(201)
      const updated = await book('PUT', '/' + id, { revision, item: { ...kit,
        kitLines: kit.kitLines.map(line => ({ ...line, unitPriceCents: 100 })) } })
      expect(updated.statusCode, updated.body).toBe(200)
      const latest = (await book('GET', '?q=washer')).json().data.items[0]
      expect((await book('DELETE', '/' + id + '?revision=' + latest.revision)).statusCode).toBe(200)
      expect(await sql`select total_cents, gst_cents from quotes where id = ${quote.json().data.id}`)
        .toEqual([{ total_cents: 17600, gst_cents: 1600 }])
      expect((await request('invoices/' + invoice.json().data.id)).json().data)
        .toMatchObject({ totalCents: 18150, gstCents: 1650, items: [{ unitPriceCents: 10000 }, { quantity: 3, unitPriceCents: 500 }] })
      await sql`update organisations set abn = null, gst_registered = false where id = ${owner.orgId}`
    })

    it('requires a verified owner for every operation, including previews, details and job selection', async () => {
      const body = await invoiceJob('Access')
      const id = randomUUID()
      const amount = { expectedOutstandingCents: 10000 }
      for (const actor of ['', manager, tradie, other.profileId]) {
        const denied = (path: string, payload?: object) => request(path, payload, randomUUID(), actor)
        for (const res of [
          await denied('invoice-jobs'), await denied('invoice-jobs/' + body.jobId), await denied('invoices/' + id),
          await denied('invoices/preview', body), await denied('invoices', { ...body, expectedTotalCents: 10000 }),
          await denied(`invoices/${id}/issue`, amount),
          ...(actor === manager ? [] : [await denied(`invoices/${id}/link`, amount)]),
        ]) expect(res.statusCode, res.body).toBe(403)
      }
      const foreign = await invoiceJob('Private', 'COMPLETED', other)
      await sql`insert into invoices (id, org_id, tradie_id, customer_id, job_id, invoice_number, sequence_number,
        status, subtotal_cents, gst_cents, total_cents) values (${id}, ${other.orgId}, ${other.accountId}, ${foreign.customerId},
        ${foreign.jobId}, 'OTHER-7654', 7654, 'SENT', 10000, 0, 10000)`
      expect((await request('invoice-jobs/' + foreign.jobId)).statusCode).toBe(404)
      expect((await request('invoice-jobs?cursor=' + foreign.jobId)).statusCode).toBe(422)
      expect((await request('invoices/preview', foreign)).statusCode).toBe(404)
      expect((await request('invoices/preview', { ...body, customerId: foreign.customerId })).statusCode).toBe(404)
      expect((await request('invoices', { ...body, expectedTotalCents: 10000 }, '')).statusCode).toBe(422)
      expect((await request('invoices/preview', { ...body, totalCents: 1 })).statusCode).toBe(422)
      expect((await request('invoices/' + id)).statusCode).toBe(404)
      expect((await request(`invoices/${id}/issue`, amount)).statusCode).toBe(404)
      expect((await request(`invoices/${id}/link`, amount)).statusCode).toBe(404)
    })

    it('pages only completed work with customers, checks ABN, GST, preview amount and quota before numbering', async () => {
      const upcoming = await invoiceJob('Preview A', 'UPCOMING')
      const first = await invoiceJob('Preview B')
      const second = await invoiceJob('Preview C')
      const page = (cursor = '') => request('invoice-jobs?q=preview&limit=1' + (cursor && '&cursor=' + cursor))
      const start = (await page()).json().data
      const next = (await page(start.nextCursor)).json().data
      expect([start.items[0].jobId, next.items[0].jobId]).toEqual([second.jobId, first.jobId])
      expect(next.nextCursor).toBeNull()
      expect((await request('invoice-jobs?q=Repair%20Preview%20C')).json().data.items)
        .toMatchObject([{ jobId: second.jobId, invoiceId: null }])
      const preview = (body: object) => request('invoices/preview', body, '')
      expect((await preview(upcoming)).json().error.code).toBe('JOB_NOT_COMPLETED')
      expect((await preview({ ...first, customerId: second.customerId })).json().error.code).toBe('INVOICE_CUSTOMER_MISMATCH')
      await sql`update organisations set abn = null, gst_registered = false where id = ${owner.orgId}`
      expect((await preview(first)).json().error.code).toBe('INVOICE_ABN_REQUIRED')
      const job = 'invoice-jobs/' + first.jobId
      expect((await request(job)).json().data.hasAbn).toBe(false)
      await sql`update organisations set abn = '10000000000' where id = ${owner.orgId}`
      const counter = () => sql`select counter from invoice_sequence where org_id = ${owner.orgId}`
      const before = await counter()
      expect((await preview(first)).json().data).toEqual({ subtotalCents: 10000, gstCents: 0, totalCents: 10000 })
      expect((await request('invoices', { ...first, expectedTotalCents: 9900 })).json().error.code).toBe('INVOICE_TOTAL_CHANGED')
      const [override] = await sql`insert into entitlement_overrides (tradie_id, entitlements, reason)
        values (${owner.accountId}, '{"maxInvoicesPerMonth":0}', 'fixture') returning id`
      try {
        const denied = await request('invoices', { ...first, expectedTotalCents: 10000 })
        expect(denied.json().error.code).toBe('SUBSCRIPTION_LIMIT_REACHED')
      } finally {
        await sql`delete from entitlement_overrides where id = ${override.id}`
      }
      await sql`update organisations set gst_registered = true where id = ${owner.orgId}`
      expect((await request('invoices', { ...first, expectedTotalCents: 10000 })).json().error.code).toBe('INVOICE_GST_CHANGED')
      expect(await counter()).toEqual(before)
      expect((await request(job)).json().data).toMatchObject({ hasAbn: true, gstRegistered: true, invoiceId: null })
    })

    it('preserves the selected quote and extras and allocates one number despite retries or fresh keys', async () => {
      await sql`update organisations set abn = '10000000000', gst_registered = true where id = ${owner.orgId}`
      const job = await invoiceJob('Quote choice')
      const quoteId = await accepted(job, line.description)
      const another = await accepted(job, 'Alternative')
      const jobDetail = () => request('invoice-jobs/' + job.jobId)
      expect((await jobDetail()).json().data.acceptedQuotes).toMatchObject([
        { id: another }, { id: quoteId, items: [{ ...line, kind: 'labour' }] },
      ])
      const review = { ...job, expectedGstRegistered: true, items: [line, extra] }
      expect((await request('invoices/preview', review)).json().error.code).toBe('INVOICE_QUOTE_CHANGED')
      const payload = { ...review, quoteId }
      expect((await request('invoices/preview', payload)).json().data)
        .toEqual({ subtotalCents: 10101, gstCents: 1010, totalCents: 11111 })
      const create = { ...payload, expectedTotalCents: 11111 }
      for (const bad of [{ quoteId: another }, { items: [extra, line] }, { items: [{ ...line, unitPriceCents: 1 }] }]) {
        expect((await request('invoices', { ...create, ...bad })).json().error.code).toBe('INVOICE_QUOTE_CHANGED')
      }
      const key = randomUUID()
      const save = () => request('invoices', create, key)
      const [a, b] = await Promise.all([save(), save()])
      expect(a.statusCode, a.body).toBe(201)
      const { id } = a.json().data
      expect(b.json().data).toEqual({ id })
      expect((await save()).json().data).toEqual({ id })
      expect((await request('invoices', create, key, manager)).statusCode).toBe(403)
      expect((await request('invoices', { ...create, items: [line] }, key)).json().error.code).toBe('IDEMPOTENCY_CONFLICT')
      expect((await request('invoices', create)).json().error)
        .toMatchObject({ code: 'INVOICE_ALREADY_EXISTS', details: { invoiceId: id } })
      expect((await jobDetail()).json().data.invoiceId).toBe(id)
      const detail = await request('invoices/' + id)
      expect(detail.statusCode, detail.body).toBe(200)
      expect(detail.json().data).toMatchObject({
        id, status: 'DRAFT', quoteId, approvedLineCount: 1, totalCents: 11111, outstandingCents: 0,
        items: [{ ...line, lineTotalCents: 10000 }, { ...extra, lineTotalCents: 101 }],
      })
      expect(await sql`select kind from invoice_items where invoice_id = ${id} order by sort_order`)
        .toEqual([{ kind: 'labour' }, { kind: null }])
      expect(await sql`select id from invoices where job_id = ${job.jobId}`).toEqual([{ id }])
      expect(await sql`select action, profile_id from audit_log where entity_id = ${id}`)
        .toEqual([{ action: 'invoice.created', profile_id: owner.profileId }])
    })

    it('checks the locked balance, issues once and never replays or persists a private link', async () => {
      await sql`update organisations set abn = '10000000000', gst_registered = false where id = ${owner.orgId}`
      const job = await invoiceJob('Balance')
      const save = () => request('invoices', { ...job, expectedTotalCents: 10000 })
      const [created, duplicate] = (await Promise.all([save(), save()])).sort((a, b) => a.statusCode - b.statusCode)
      expect(created.statusCode, created.body).toBe(201)
      const { id } = created.json().data
      expect(duplicate.json().error).toMatchObject({ code: 'INVOICE_ALREADY_EXISTS', details: { invoiceId: id } })
      const path = 'invoices/' + id
      const issue = (expectedOutstandingCents: number, key: string = randomUUID()) =>
        request(path + '/issue', { expectedOutstandingCents }, key)
      const share = (expectedOutstandingCents: number, key: string = randomUUID()) =>
        request(path + '/link', { expectedOutstandingCents }, key)
      expect((await share(10000)).json().error.code).toBe('INVOICE_NOT_ISSUED')
      expect((await issue(0)).json().error.code).toBe('INVOICE_BALANCE_CHANGED')
      const issueKey = randomUUID()
      const issued = await Promise.all([issue(10000, issueKey), issue(10000, issueKey)])
      expect(issued.map(r => r.json().data)).toEqual([{ id }, { id }])
      expect((await request(path)).json().data).toMatchObject({ status: 'SENT', sentAt: expect.any(String) })
      expect((await request('invoice-jobs/' + job.jobId)).json().data.invoiceId).toBe(id)
      expect(await sql`select status from jobs where id = ${job.jobId}`).toEqual([{ status: 'INVOICED' }])
      await sql`update invoices set paid_cents = 3000 where id = ${id}`
      expect((await request(path)).json().data).toMatchObject({ paidCents: 3000, outstandingCents: 7000 })
      expect((await share(10000)).json().error.code).toBe('INVOICE_BALANCE_CHANGED')
      const key = randomUUID()
      const [shared, retry] = (await Promise.all([share(7000, key), share(7000, key)])).sort((a, b) => a.statusCode - b.statusCode)
      expect(shared.statusCode).toBe(200)
      expect(shared.headers['cache-control']).toContain('no-store')
      const link = new URL(shared.json().data.url)
      expect(link.pathname + link.search).toBe('/invoice')
      const token = link.hash.slice(1)
      expect(token.length).toBe(43)
      expect(retry.json().error.code).toBe('LINK_ALREADY_ISSUED')
      expect((await share(7000, key)).json().error.code).toBe('LINK_ALREADY_ISSUED')
      const stored = await sql`select response from idempotency_keys where key = ${key}`
      const audit = await sql`select * from audit_log where entity_id = ${id} order by at`
      expect(stored).toEqual([{ response: { id } }])
      expect(audit.map(r => r.action)).toEqual(['invoice.created', 'invoice.issued', 'invoice.link_issued'])
      expect(JSON.stringify([stored, audit, retry.json(), (await request(path)).json()]).includes(token)).toBe(false)
      await sql`update invoices set paid_cents = total_cents where id = ${id}`
      expect((await share(0)).json().error.code).toBe('INVOICE_NOT_PAYABLE')
      await sql`update invoices set status = 'PAID', paid_cents = 0, paid_at = now() where id = ${id}`
      expect((await request(path)).json().data).toMatchObject({ paidCents: 10000, outstandingCents: 0 })
      expect((await share(7000)).statusCode).toBe(409)
      expect((await share(0)).statusCode).toBe(200)
      expect((await issue(10000)).json().error.code).toBe('INVOICE_CANNOT_SEND')
    })

    it('rejects a void document and permits a replacement for the completed job', async () => {
      await sql`update organisations set abn = '10000000000', gst_registered = false where id = ${owner.orgId}`
      const job = await invoiceJob('Replacement')
      const [voided] = await sql`insert into invoices (org_id, tradie_id, customer_id, job_id, invoice_number, sequence_number,
        status, subtotal_cents, gst_cents, total_cents) values (${owner.orgId}, ${owner.accountId}, ${job.customerId},
        ${job.jobId}, 'VOID-7654', 7654, 'VOID', 10000, 0, 10000) returning id`
      const path = 'invoices/' + voided.id
      expect((await request(path)).json().data).toMatchObject({ status: 'VOID', outstandingCents: 0 })
      expect((await request(path + '/issue', { expectedOutstandingCents: 10000 })).statusCode).toBe(409)
      expect((await request(path + '/link', { expectedOutstandingCents: 0 })).statusCode).toBe(409)
      expect((await request('invoice-jobs/' + job.jobId)).json().data.invoiceId).toBeNull()
      const newDraft = await request('invoices', { ...job, expectedTotalCents: 10000 })
      expect(newDraft.statusCode, newDraft.body).toBe(201)
      expect(newDraft.json().data.id).not.toBe(voided.id)
    })
  })
})
