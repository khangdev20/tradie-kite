import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { verifySignature } from '@tradiemate/contracts'
import { hashApiKey } from '../../src/services/api-key.service'

vi.mock('../../src/services/mapbox.service', () => ({
  MapboxService: { geocodeAddress: async () => ({ latitude: -27.5, longitude: 153.0 }) },
}))
vi.mock('../../src/services/pdf.service', () => ({
  generateInvoicePdf: async () => ({ pdfUrl: 'https://example.test/invoice.pdf' }),
}))
vi.mock('../../src/services/storage.service', () => ({
  StorageService: { uploadSignature: async () => 'https://example.test/signature.png' },
}))
vi.mock('../../src/services/notification.service', () => ({
  NotificationService: { notifyTradie: vi.fn() },
}))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('phase 3 pricing, CAS, partner foundation', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>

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

  async function actor() {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register',
      payload: {
        email: `phase3-${randomUUID()}@example.test`,
        password: 'LocalPhaseThreeFixture!',
        first_name: 'Phase', last_name: 'Three', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    return {
      id: accountId as string,
      orgId: profile.org_id as string,
      profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  it('shares a single last Free job between concurrent saves, an HTTP retry and offline sync', async () => {
    const a = await actor()
    const key = randomUUID()
    const job = { title: 'Repair', address: '2 Site St', customerName: 'Sam Lee', customerPhone: '0400111222' }
    const save = (id: string, payload = job) => api.inject({
      method: 'POST', url: '/jobs', headers: { ...a.auth, 'idempotency-key': id }, payload,
    })
    expect((await save(randomUUID())).statusCode).toBe(201)
    await sql`update usage_counters set count = 29 where tradie_id = ${a.id} and key = 'jobsCreated'`

    const [first, concurrent] = await Promise.all([save(key), save(key, { ...job, title: ' Repair ' })])
    expect([first.statusCode, concurrent.statusCode]).toEqual([201, 201])
    const { id } = first.json().data
    for (const result of [first, concurrent, await save(key)]) {
      expect(result.statusCode).toBe(201)
      expect(result.json().data).toMatchObject({ id, ...job })
    }
    const replay = await api.inject({
      method: 'POST', url: '/sync', headers: a.auth,
      payload: { orgId: a.orgId, profileId: a.profileId, queue: [
        { action: 'CREATE_JOB', idempotencyKey: key, payload: { ...job, id: 'local-job-' + randomUUID() } },
      ] },
    })
    expect(replay.json().data.results).toMatchObject([{ status: 'SUCCESS', serverId: id }])
    const conflict = await save(key, { ...job, title: 'Other' })
    expect(conflict.statusCode).toBe(409)
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT')
    expect((await save(randomUUID())).statusCode).toBe(403)
    expect(await sql`select id from jobs where org_id = ${a.orgId}`).toHaveLength(2)
    expect(await sql`select total_jobs from customers where org_id = ${a.orgId}`).toEqual([{ total_jobs: 2 }])
    expect(await sql`select count from usage_counters where tradie_id = ${a.id} and key = 'jobsCreated'`)
      .toEqual([{ count: 30 }])
  })

  it('deduplicates only the same customer save and isolates keys across accounts and operations', async () => {
    const a = await actor()
    const b = await actor()
    const key = randomUUID()
    const save = (id: string, name = 'Sam Lee', auth = a.auth) => api.inject({
      method: 'POST', url: '/customers', headers: { ...auth, 'idempotency-key': id },
      payload: { name, phone: '0400111222' },
    })
    const [first, next] = await Promise.all([save(key), save(key, ' Sam Lee ')])
    expect([first.statusCode, next.statusCode]).toEqual([201, 201])
    const { id } = first.json().data
    expect(next.json().data.id).toBe(id)
    const conflict = await save(key, 'Other person')
    expect(conflict.statusCode).toBe(409)
    expect(conflict.json().error.code).toBe('IDEMPOTENCY_CONFLICT')
    expect((await save(randomUUID())).json().data.id).not.toBe(id)
    const other = await save(key, 'Sam Lee', b.auth)
    expect(other.statusCode).toBe(201)
    expect(other.json().data.orgId).toBe(b.orgId)
    expect(other.json().data.id).not.toBe(id)
    expect(await sql`select id from customers where org_id = ${a.orgId}`).toHaveLength(2)
    const job = await api.inject({ method: 'POST', url: '/jobs', headers: { ...a.auth, 'idempotency-key': key },
      payload: { title: 'Repair', address: '1 Site St', customerId: id } })
    expect(job.statusCode).toBe(201)
  })

  it('rejects invalid save keys instead of silently creating without replay protection', async () => {
    const a = await actor()
    for (const key of [' ', 'x'.repeat(129)]) {
      const headers = { ...a.auth, 'idempotency-key': key }
      const job = await api.inject({ method: 'POST', url: '/jobs', headers, payload: { title: 'Repair', address: '1 Site St' } })
      const customer = await api.inject({ method: 'POST', url: '/customers', headers, payload: { name: 'Test', phone: '0400111222' } })
      expect([job.statusCode, customer.statusCode]).toEqual([422, 422])
    }
  })

  it('keeps Quick Job customers with a shared number separate and leaves their addresses alone', async () => {
    const a = await actor()
    const [original] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${a.orgId}, ${a.id}, 'First customer', '0400111222') returning id`
    const job = { title: 'Repair', address: '2 Site St', customerName: 'Second customer', customerPhone: '0400 111 222' }
    const created = await api.inject({ method: 'POST', url: '/jobs', headers: a.auth, payload: job })
    expect(created.statusCode).toBe(201)
    const second = created.json().data
    expect(second.customerId).not.toBe(original.id)
    expect(second.customerName).toBe(job.customerName)

    const queue = ['Second customer', 'Third customer'].map(customerName => ({
      action: 'CREATE_JOB', idempotencyKey: randomUUID(),
      payload: { ...job, id: 'local-job-' + randomUUID(), customerName, customerPhone: '+61 400 111 222' },
    }))
    const result = await api.inject({ method: 'POST', url: '/sync', headers: a.auth,
      payload: { orgId: a.orgId, profileId: a.profileId, queue } })
    expect(result.json().data.results).toMatchObject([{ status: 'SUCCESS' }, { status: 'SUCCESS' }])
    expect(await sql`select name, address, total_jobs from customers where org_id = ${a.orgId} order by name`).toEqual([
      { name: 'First customer', address: null, total_jobs: 0 },
      { name: 'Second customer', address: null, total_jobs: 2 },
      { name: 'Third customer', address: null, total_jobs: 1 },
    ])
    expect(await sql`select id from jobs where org_id = ${a.orgId} and address = ${job.address}`).toHaveLength(3)
  })

  it('requires an explicit customer when the same name and number identify two profiles', async () => {
    const a = await actor()
    const [chosen] = await sql`insert into customers (org_id, tradie_id, name, phone, address)
      values (${a.orgId}, ${a.id}, 'Sam Lee', '0400111222', 'Home'),
             (${a.orgId}, ${a.id}, 'SAM LEE', '+61 400 111 222', 'Office') returning id, address`
    const job = { title: 'Repair', address: '2 Site St', customerName: 'Sam Lee', customerPhone: '0400 111 222' }
    const create = (payload: object) => api.inject({ method: 'POST', url: '/jobs', headers: a.auth, payload })
    expect((await create(job)).statusCode).toBe(409)
    expect(await sql`select id from jobs where org_id = ${a.orgId}`).toHaveLength(0)
    const response = await create({ ...job, customerId: chosen.id })
    expect(response.statusCode).toBe(201)
    expect(response.json().data.customerId).toBe(chosen.id)
    expect(await sql`select id, address from customers where id = ${chosen.id}`).toEqual([chosen])
  })

  it('replays lost offline creates, links the original customer and resolves dependent IDs', async () => {
    const account = await actor()
    await sql`update organisations set abn = '51824753556' where id = ${account.orgId}`
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${account.orgId}, ${account.id}, 'Offline customer', '0400222111') returning id`
    const jobId = 'local-job-' + randomUUID()
    const invoiceId = 'local-invoice-' + randomUUID()
    const queue = [
      { action: 'CREATE_JOB', payload: { id: jobId, title: 'Offline sink', customerId: customer.id, address: '2 Test St' } },
      { action: 'UPDATE_STATUS', payload: { jobId, status: 'IN_PROGRESS', expectedVersion: 1 } },
      { action: 'UPDATE_NOTES', payload: { jobId, baseNotes: '', notes: 'Fixed' } },
      { action: 'UPDATE_STATUS', payload: { jobId, status: 'COMPLETED', expectedVersion: 2 } },
      { action: 'CREATE_INVOICE', payload: {
        jobId, invoiceId, items: [{ description: 'Labour', quantity: 1, unitPriceCents: 10000 }],
      } },
      { action: 'SAVE_SIGNATURE', payload: { invoiceId, signatureData: 'a'.repeat(220) } },
    ].map(item => ({ ...item, idempotencyKey: randomUUID() }))
    const sync = async (items = queue) => {
      const res = await api.inject({
        method: 'POST', url: '/sync', headers: account.auth,
        payload: { orgId: account.orgId, profileId: account.profileId, queue: items },
      })
      expect(res.statusCode, res.body).toBe(200)
      return res.json().data.results
    }
    const [first, retry] = await Promise.all([sync([queue[0]]), sync([queue[0]])])
    expect(first[0]).toMatchObject({ status: 'SUCCESS', serverId: expect.any(String) })
    expect(retry).toEqual(first)
    const accepted = await sync()
    expect(accepted.map((row: { status: string }) => row.status)).toEqual(Array(queue.length).fill('SUCCESS'))
    const replay = await sync()
    expect(replay[0].serverId).toBe(first[0].serverId)
    expect(replay[4].serverId).toBe(accepted[4].serverId)
    expect(await sql`select customer_id, notes, status from jobs where org_id = ${account.orgId}`)
      .toEqual([{ customer_id: customer.id, notes: 'Fixed', status: 'COMPLETED' }])
    expect(await sql`select job_id, signed_at is not null as signed from invoices where org_id = ${account.orgId}`)
      .toEqual([{ job_id: first[0].serverId, signed: true }])
    const foreign = await actor()
    const rejected = await api.inject({
      method: 'POST', url: '/sync', headers: foreign.auth,
      payload: { orgId: foreign.orgId, profileId: foreign.profileId, queue: [queue[0]] },
    })
    expect(rejected.json().data.results[0]).toMatchObject({ status: 'FAILED', error: 'CUSTOMER_NOT_FOUND' })
  })

  it('validates, isolates and deduplicates replayed field photos in private object storage', async () => {
    const account = await actor()
    const foreign = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status)
      values (${account.orgId}, ${account.id}, 'Site photo', 'Test street', 'UPCOMING') returning id`
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXpoAAAAASUVORK5CYII='
    const r2 = await import('../../src/config/r2')
    const store = new Map<string, Buffer>()
    const mock = vi.spyOn(r2, 'getR2Client').mockReturnValue({
      send: async ({ input }: { input: { Key: string; Body?: Buffer } }) => {
        if (input.Body) store.set(input.Key, input.Body)
        return { Body: { transformToByteArray: () => store.get(input.Key) } }
      },
    } as unknown as ReturnType<typeof r2.getR2Client>)
    try {
      const url = `/jobs/${job.id}/photos`
      const upload = (image: string, headers = account.auth) =>
        api.inject({ method: 'PUT', url, headers, payload: { dataUrl: image } })
      expect((await upload('data:image/png;base64,SGVsbG8=')).statusCode).toBe(422)
      expect((await upload(dataUrl, foreign.auth)).statusCode).toBe(404)
      expect(store.size).toBe(0)
      const [first, retry] = await Promise.all([upload(dataUrl), upload(dataUrl)])
      expect(first.statusCode, first.body).toBe(200)
      expect(first.json()).toEqual(retry.json())
      const key = first.json().data.key
      const [saved] = await sql`select photos from jobs where id = ${job.id}`
      expect(saved.photos).toEqual([key])
      const path = url + '/' + key.split('/').pop()
      const read = await api.inject({ url: path, headers: account.auth })
      expect(read.json().data.dataUrl).toBe(dataUrl)
      expect(read.headers['cache-control']).toContain('no-store')
      expect((await api.inject({ url: path, headers: foreign.auth })).statusCode).toBe(404)
    } finally {
      mock.mockRestore()
    }
  })

  it('matches GST totals for sync and POST /invoices with gst_registered true/false', async () => {
    const account = await actor()
    for (const gstRegistered of [true, false]) {
      await sql`update organisations set gst_registered = ${gstRegistered}, abn = '51824753556' where id = ${account.orgId}`
      const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
        values (${account.orgId}, ${account.id}, 'GST Contact', ${`0400${Math.floor(Math.random() * 1e6)}`}) returning id`
      const [jobA] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status)
        values (${account.orgId}, ${account.id}, ${customer.id}, 'Online job', '1 Test St', 'COMPLETED') returning id`
      const [jobB] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status)
        values (${account.orgId}, ${account.id}, ${customer.id}, 'Sync job', '1 Test St', 'COMPLETED') returning id`

      const items = [{ description: 'Labour', quantity: 1, unitPriceCents: 10_000 }]
      const online = await api.inject({
        method: 'POST', url: '/invoices',
        headers: { ...account.auth, 'idempotency-key': randomUUID() },
        payload: { jobId: jobA.id, customerId: customer.id, items },
      })
      expect(online.statusCode).toBe(201)
      const onlineInvoice = online.json().data

      const offlineId = randomUUID()
      const sync = await api.inject({
        method: 'POST', url: '/sync',
        headers: account.auth,
        payload: {
          orgId: account.orgId,
          profileId: account.profileId,
          queue: [{
            action: 'CREATE_INVOICE',
            idempotencyKey: randomUUID(),
            payload: { jobId: jobB.id, customerId: customer.id, invoiceId: offlineId, items },
          }],
        },
      })
      expect(sync.statusCode).toBeLessThan(300)
      const [syncInvoice] = await sql`select * from invoices where id = ${offlineId}`

      const expectedGst = gstRegistered ? 1000 : 0
      const expectedTotal = 10_000 + expectedGst
      expect(onlineInvoice.gstCents).toBe(expectedGst)
      expect(onlineInvoice.totalCents).toBe(expectedTotal)
      expect(onlineInvoice.gstRegisteredAtIssue).toBe(gstRegistered)
      expect(syncInvoice.gst_cents).toBe(expectedGst)
      expect(syncInvoice.total_cents).toBe(expectedTotal)
      expect(syncInvoice.gst_registered_at_issue).toBe(gstRegistered)
    }
  })

  it('ADR-0187 keeps the appointment day and requires a valid offset across both Sydney clock changes', async () => {
    const a = await actor()
    const headers = { ...a.auth, 'x-expected-profile-id': a.profileId }
    const created = await api.inject({ method: 'POST', url: '/jobs', headers, remoteAddress: '127.0.0.26',
      payload: { title: 'Late visit', address: 'Test St', scheduledAt: '2026-12-30T23:30:00+10:00',
        appointmentTimeZone: 'Australia/Brisbane' } })
    expect(created.statusCode, created.body).toBeLessThan(300)
    const { id, version } = created.json().data
    expect(created.json().data).toMatchObject({
      appointmentTimeZone: 'Australia/Brisbane', scheduledAt: '2026-12-30T13:30:00.000Z',
    })
    const move = (scheduledAt: string, expectedVersion = version, appointmentTimeZone = 'Australia/Sydney') =>
      api.inject({ method: 'PATCH', url: '/jobs/' + id + '/reschedule', headers, remoteAddress: '127.0.0.26',
        payload: { expectedVersion, appointmentTimeZone, scheduledAt } })
    expect((await move('2027-10-03T02:30:00+10:00')).statusCode).toBe(422)
    expect((await move('2027-04-04T02:30:00Z')).statusCode).toBe(422)
    expect((await move('2027-04-04T02:30:00+10:00', version, 'Test/Missing')).statusCode).toBe(422)
    expect((await move('2027-04-04T02:30:00+11:00')).json().data).toMatchObject({
      appointmentTimeZone: 'Australia/Sydney', scheduledAt: '2027-04-03T15:30:00.000Z',
    })
    expect((await move('2027-04-04T02:30:00+10:00', version + 1)).json().data.scheduledAt)
      .toBe('2027-04-03T16:30:00.000Z')
  })

  it('only moves an existing appointment once for the version both devices saw', async () => {
    const owner = await actor()
    const other = await actor()
    const [job] = await sql`insert into jobs
      (org_id, tradie_id, title, address, scheduled_at, estimated_duration_min, notes, reminder_sent_at)
      values (${owner.orgId}, ${owner.id}, 'Repair', 'Test St', now(), 45, 'Keep this', now()) returning id, version`
    const url = '/jobs/' + job.id + '/reschedule'
    const move = (scheduledAt: string, expectedVersion?: number, headers = owner.auth) =>
      api.inject({ method: 'PATCH', url, headers, payload: { scheduledAt, expectedVersion }, remoteAddress: '127.0.0.8' })
    const times = ['2027-01-02T08:00:00+10:00', '2027-01-02T13:30:00+10:00']
    expect((await move(times[0])).statusCode).toBe(422)
    expect((await move(times[0], job.version, other.auth)).statusCode).toBe(404)
    const results = await Promise.all(times.map(time => move(time, job.version)))
    expect(results.map(r => r.statusCode).sort()).toEqual([200, 409])
    const winner = results.findIndex(r => r.statusCode === 200)
    const saved = new Date(times[winner]).toISOString()
    expect(results[winner].json().data).toMatchObject({ id: job.id, scheduledAt: saved, version: 2, estimatedDurationMin: 45 })
    expect(results[1 - winner].json().error.code).toBe('VERSION_CONFLICT')
    expect((await move(times[winner], job.version)).statusCode).toBe(409)
    const [row] = await sql`select scheduled_at, reminder_sent_at, version, notes from jobs where id = ${job.id}`
    expect(row).toEqual({ scheduled_at: new Date(saved), reminder_sent_at: null, version: 2, notes: 'Keep this' })
    expect((await move(times[1 - winner], 2)).json().data.version).toBe(3)
  })

  it('cannot reschedule an unscheduled request or a job that has already started or closed', async () => {
    const a = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address)
      values (${a.orgId}, ${a.id}, 'Repair', 'Test St') returning id`
    const move = () => api.inject({
      method: 'PATCH', url: '/jobs/' + job.id + '/reschedule', headers: a.auth, remoteAddress: '127.0.0.8',
      payload: { scheduledAt: '2027-01-01T02:00:00Z', expectedVersion: 1 },
    })
    expect((await move()).statusCode).toBe(409)
    const original = new Date('2027-01-01T00:00:00Z')
    await sql`update jobs set source = 'WEBSITE', address = 'Milton', suburb = 'Milton', scheduled_at = ${original}
      where id = ${job.id}`
    expect((await move()).json().error.code).toBe('SCHEDULE_REQUIRED')
    for (const status of ['COMMUTING', 'IN_PROGRESS', 'CANCELLED', 'COMPLETED', 'INVOICED']) {
      await sql`update jobs set source = 'MANUAL', status = ${status} where id = ${job.id}`
      const rejected = await move()
      expect(rejected.statusCode).toBe(409)
      expect(rejected.json().error.code).toBe('INVALID_JOB_TRANSITION')
    }
    expect(await sql`select scheduled_at, version from jobs where id = ${job.id}`).toEqual([{ scheduled_at: original, version: 1 }])
  })

  it('protects both notes routes against competing edits and treats exact retries as reads', async () => {
    const a = await actor()
    const b = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title) values (${a.orgId}, ${a.id}, 'Repair') returning id`
    const patch = (path: string, payload: object, headers = a.auth) => api.inject({
      method: 'PATCH', url: '/jobs/' + job.id + path, payload, headers, remoteAddress: '127.0.0.8',
    })
    expect((await patch('', { notes: 'Legacy' })).statusCode).toBe(409)
    expect((await patch('/notes', { baseNotes: '', notes: 'Other' }, b.auth)).statusCode).toBe(404)
    expect((await patch('', { baseNotes: null, notes: 'Invalid' })).statusCode).toBe(422)
    expect((await patch('/notes', { baseNotes: '', notes: 'x'.repeat(5001) })).statusCode).toBe(422)
    const drafts = ['First device', 'Second device']
    const edits = await Promise.all(drafts.map((notes, i) => patch(i ? '/notes' : '', { baseNotes: '', notes })))
    expect(edits.map(r => r.statusCode).sort()).toEqual([200, 409])
    const winner = edits.findIndex(r => r.statusCode === 200)
    const notes = drafts[winner]
    expect(edits[winner].json().data).toMatchObject({ id: job.id, notes })
    expect(edits[1 - winner].json().error.code).toBe('NOTES_CONFLICT')
    expect(edits[1 - winner].body).not.toContain(notes)
    const read = async () => (await sql`select notes, version, updated_at from jobs where id = ${job.id}`)[0]
    const saved = await read()
    expect(saved).toMatchObject({ notes, version: 1 })
    expect((await patch('', { notes })).statusCode).toBe(200)
    expect((await patch('/notes', { notes, baseNotes: '' })).json().data).toEqual({ id: job.id, notes })
    expect(await read()).toEqual(saved)
    expect((await patch('', { notes: '', baseNotes: 'Stale' })).statusCode).toBe(409)
    expect((await patch('/notes', { notes: '', baseNotes: notes })).statusCode).toBe(200)
    expect(await read()).toMatchObject({ notes: '', version: 1 })
  })

  it('keeps rejected offline notes retryable without blocking a queued status change', async () => {
    const a = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, notes)
      values (${a.orgId}, ${a.id}, 'Repair', 'New on server') returning id`
    const sync = async (queue: object[]) => {
      const res = await api.inject({
        method: 'POST', url: '/sync', headers: a.auth, remoteAddress: '127.0.0.8',
        payload: { orgId: a.orgId, profileId: a.profileId, queue },
      })
      expect(res.statusCode).toBe(200)
      expect(res.body).not.toContain('New on server')
      return res.json().data.results
    }
    const note = (baseNotes?: string) => ({
      action: 'UPDATE_NOTES', idempotencyKey: randomUUID(), payload: { jobId: job.id, notes: 'On device', baseNotes },
    })
    const stale = note('Before')
    const status = { action: 'UPDATE_STATUS', idempotencyKey: randomUUID(), payload: { jobId: job.id, status: 'IN_PROGRESS', expectedVersion: 1 } }
    const conflict = { status: 'FAILED', error: 'NOTES_CONFLICT' }
    expect(await sync([stale, status])).toMatchObject([conflict, { status: 'SUCCESS' }])
    expect(await sync([stale, note()])).toMatchObject([conflict, conflict])
    const read = () => sql`select notes, status, version from jobs where id = ${job.id}`
    expect(await read()).toEqual([{ notes: 'New on server', status: 'IN_PROGRESS', version: 2 }])
    expect(await sync([note('New on server'), note()])).toMatchObject([{ status: 'SUCCESS' }, { status: 'SUCCESS' }])
    expect(await read()).toEqual([{ notes: 'On device', status: 'IN_PROGRESS', version: 2 }])
  })

  it('ADR-0187 rejects stale, unversioned and wrong-profile commands including sync after a move', async () => {
    const a = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, scheduled_at, status, version)
      values (${a.orgId}, ${a.id}, 'Review', 'Test St', now(), 'UPCOMING', 7) returning id`
    const url = '/jobs/' + job.id
    const headers = { ...a.auth, 'x-expected-profile-id': a.profileId }
    const move = await api.inject({ method: 'PATCH', url: url + '/reschedule', headers,
      payload: { scheduledAt: '2027-01-02T13:00:00+10:00', expectedVersion: 7 } })
    expect(move.statusCode, move.body).toBe(200)
    const start = (expectedVersion?: number, profile = a.profileId) => api.inject({
      method: 'PATCH', url: url + '/status',
      headers: { ...headers, 'x-expected-profile-id': profile, 'idempotency-key': randomUUID() },
      payload: { status: 'IN_PROGRESS', expectedVersion },
    })
    expect((await start()).statusCode).toBe(422)
    expect((await start(8, randomUUID())).statusCode).toBe(409)
    expect((await start(7)).json().error.code).toBe('JOB_VERSION_CONFLICT')
    const sync = await api.inject({ method: 'POST', url: '/sync', headers,
      payload: { orgId: a.orgId, profileId: a.profileId,
        queue: [7, undefined, 8].map(expectedVersion => ({ action: 'UPDATE_STATUS', idempotencyKey: randomUUID(),
          payload: { jobId: job.id, status: 'IN_PROGRESS', expectedVersion, timestamp: '2099-01-01T00:00:00Z' } })) } })
    expect(sync.json().data.results.map((r: { error: string }) => r.error))
      .toEqual(['JOB_VERSION_CONFLICT', 'JOB_VERSION_REQUIRED', 'Waiting for earlier change'])
    expect(await sql`select status, version from jobs where id = ${job.id}`).toEqual([{ status: 'UPCOMING', version: 8 }])
    expect((await start(8)).json().data).toMatchObject({ status: 'IN_PROGRESS', version: 9 })
  })

  it('ADR-0187 replays across transports without rewinding the job or trusting a changed request', async () => {
    const a = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status)
      values (${a.orgId}, ${a.id}, 'Retry', 'Test St', 'UPCOMING') returning id`
    const url = '/jobs/' + job.id + '/status'
    const key = randomUUID()
    const headers = { ...a.auth, 'x-expected-profile-id': a.profileId, 'idempotency-key': key }
    const payload = { status: 'IN_PROGRESS', expectedVersion: 1 }
    const send = () => api.inject({ method: 'PATCH', url, headers, payload })
    const attempts = await Promise.all([send(), send()])
    expect(attempts.map(r => r.json().replay).sort()).toEqual([false, true])
    expect((await api.inject({ method: 'PATCH', url, headers,
      payload: { status: 'CANCELLED', expectedVersion: 1 } })).json().error.code).toBe('IDEMPOTENCY_CONFLICT')
    await sql`update jobs set status = 'COMPLETED', version = 3 where id = ${job.id}`
    const queued = await api.inject({ method: 'POST', url: '/sync', headers: a.auth,
      payload: { orgId: a.orgId, profileId: a.profileId, queue: [
        { action: 'UPDATE_STATUS', idempotencyKey: key, payload: { jobId: job.id, ...payload } },
      ] } })
    expect(queued.json().data.results[0]).toMatchObject({ status: 'SUCCESS', version: 3, appliedVersion: 2, replay: true })
    expect((await send()).json().data).toMatchObject({ status: 'COMPLETED', version: 3 })
    await sql`update idempotency_keys set created_at = now() - interval '31 days', expires_at = now() - interval '1 hour'
      where org_id = ${a.orgId} and key = ${key}`
    expect((await send()).json().error.code).toBe('JOB_COMMAND_REVIEW')
  })

  it('returns 409 when concurrent status transitions race', async () => {
    const account = await actor()
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status, version)
      values (${account.orgId}, ${account.id}, 'Race job', '1 Test St', 'IN_PROGRESS', 1) returning id, version`

    const [a, b] = await Promise.all([
      api.inject({
        method: 'PATCH', url: `/jobs/${job.id}/status`,
        headers: { ...account.auth, 'x-expected-profile-id': account.profileId, 'idempotency-key': randomUUID() },
        payload: { status: 'COMPLETED', expectedVersion: 1 },
      }),
      api.inject({
        method: 'PATCH', url: `/jobs/${job.id}/status`,
        headers: { ...account.auth, 'x-expected-profile-id': account.profileId, 'idempotency-key': randomUUID() },
        payload: { status: 'COMPLETED', expectedVersion: 1 },
      }),
    ])

    const codes = [a.statusCode, b.statusCode].sort()
    expect(codes).toEqual([200, 409])
    const loser = a.statusCode === 409 ? a : b
    expect(loser.json().error.code).toBe('JOB_VERSION_CONFLICT')
    const [final] = await sql`select status, version from jobs where id = ${job.id}`
    expect(final.status).toBe('COMPLETED')
    expect(final.version).toBe(2)
  })

  it('enforces partner scopes, revocation, and webhook HMAC delivery', async () => {
    const account = await actor()
    const pubRaw = `pk_live_${randomUUID().replace(/-/g, '')}`
    const secRaw = `sk_live_${randomUUID().replace(/-/g, '')}`
    await sql`insert into api_keys (org_id, name, key_prefix, key_hash, key_type, scopes)
      values
      (${account.orgId}, 'pub', ${pubRaw.slice(0, 16)}, ${hashApiKey(pubRaw)}, 'publishable', ${sql`ARRAY['leads:write']`}),
      (${account.orgId}, 'sec', ${secRaw.slice(0, 16)}, ${hashApiKey(secRaw)}, 'secret', ${sql`ARRAY['jobs:read','leads:write']`})`

    const leadOk = await api.inject({
      method: 'POST', url: '/api/v1/partner/leads',
      headers: { authorization: `Bearer ${pubRaw}` },
      payload: { name: 'Partner Lead', phone: '0400111222', address: '9 Partner St', message: 'Need a quote' },
    })
    expect(leadOk.statusCode).toBe(201)
    expect(leadOk.json().data.jobId).toBeTruthy()
    expect(leadOk.json().success).toBeUndefined()

    const denied = await api.inject({
      method: 'GET', url: `/api/v1/partner/jobs/${leadOk.json().data.jobId}`,
      headers: { authorization: `Bearer ${pubRaw}` },
    })
    expect(denied.statusCode).toBe(403)
    expect(denied.json().error.code).toBe('SCOPE_DENIED')

    const allowed = await api.inject({
      method: 'GET', url: `/api/v1/partner/jobs/${leadOk.json().data.jobId}`,
      headers: { authorization: `Bearer ${secRaw}` },
    })
    expect(allowed.statusCode).toBe(200)
    expect(allowed.json().data.id).toBe(leadOk.json().data.jobId)

    await sql`update api_keys set revoked_at = now() where key_prefix = ${pubRaw.slice(0, 16)}`
    const revoked = await api.inject({
      method: 'POST', url: '/api/v1/partner/leads',
      headers: { authorization: `Bearer ${pubRaw}` },
      payload: { name: 'Nope', phone: '0400111333' },
    })
    expect(revoked.statusCode).toBe(401)
    expect(revoked.json().error.code).toBe('API_KEY_REVOKED')

    let received: { body: string; signature: string | null } | null = null
    const server = createServer((req, res) => {
      const chunks: Buffer[] = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        received = {
          body: Buffer.concat(chunks).toString('utf8'),
          signature: (req.headers['x-tradiemate-signature'] as string) ?? null,
        }
        res.writeHead(200)
        res.end('ok')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('no port')
    const hookUrl = `http://127.0.0.1:${address.port}/hook`
    const secret = 'whsec_partner_test_secret_value'
    const [endpoint] = await sql`insert into webhook_endpoints (org_id, url, secret, subscribed_events)
      values (${account.orgId}, ${hookUrl}, ${secret}, ${sql`ARRAY['job.completed']`}) returning id`

    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status, version)
      values (${account.orgId}, ${account.id}, 'Webhook job', '1 Test St', 'IN_PROGRESS', 1) returning id`

    const completed = await api.inject({
      method: 'PATCH', url: `/jobs/${job.id}/status`,
      headers: { ...account.auth, 'x-expected-profile-id': account.profileId, 'idempotency-key': randomUUID() },
      payload: { status: 'COMPLETED', expectedVersion: 1 },
    })
    expect(completed.statusCode).toBe(200)

    const { PartnerWebhookService } = await import('../../src/services/partner-webhook.service')
    const summary = await PartnerWebhookService.dispatchPending(10)
    expect(summary.sent).toBeGreaterThanOrEqual(1)
    expect(received).toBeTruthy()
    expect(verifySignature(received!.body, received!.signature ?? undefined, secret)).toBe(true)
    expect(JSON.parse(received!.body).type).toBe('job.completed')
    await sql`delete from webhook_deliveries where endpoint_id = ${endpoint.id}`
    await sql`delete from webhook_endpoints where id = ${endpoint.id}`
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()))
  })
})
