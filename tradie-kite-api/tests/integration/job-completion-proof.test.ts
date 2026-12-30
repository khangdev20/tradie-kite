import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { jobCompletionProofResponseSchema, removeJobPhotoResponseSchema } from '@tradiemate/contracts'

const ownerUrl = process.env.C1_TEST_DATABASE_URL
const runtimeUrl = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const workerUrl = process.env.CORE_WORKER_TEST_DATABASE_URL
const before = { name: 'a'.repeat(64) + '.jpg', kind: 'before' }
const after = { name: 'b'.repeat(64) + '.png', kind: 'after' }
const summary = 'Replaced the cartridge and tested for leaks.'
const report = { summary, photos: [before, after] }
const path = (id: string) => '/jobs/' + id + '/completion-proof'

describe.skipIf(!ownerUrl || !runtimeUrl)('ADR-0147 private completion proof under restricted Core roles', () => {
  let app: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let runtime: ReturnType<typeof postgres>

  function fixture(url: string, role: string) {
    const target = new URL(url)
    if (target.hostname !== '127.0.0.1' || target.username !== role) throw Error('Disposable fixture required')
    return postgres(url, { max: 2 })
  }

  beforeAll(async () => {
    sql = fixture(ownerUrl!, 'c1_test')
    runtime = fixture(runtimeUrl!, 'tm_core_api_fixture')
    vi.stubEnv('DATABASE_URL', runtimeUrl!)
    vi.stubEnv('WEB_APP_URL', 'https://web.example.test')
    await (await import('../../src/config/db')).assertCoreRole('tm_core_runtime')
    app = await (await import('../../src/app')).buildApp()
  })

  afterEach(() => { vi.restoreAllMocks() })
  afterAll(async () => {
    await app?.close()
    await sql?.end()
    await runtime?.end()
    vi.unstubAllEnvs()
  })

  // Give the phone its own client budget, separate from registration and proof requests.
  function removePhoto(url: string, headers: Record<string, string>) {
    return app.inject({ method: 'DELETE', url, headers, remoteAddress: '127.0.0.3' })
  }

  async function actor() {
    const registration = await app.inject({ method: 'POST', url: '/auth/email/register', remoteAddress: '127.0.0.2', payload: {
      email: randomUUID() + '@example.test', password: 'LocalFixtureProof123!',
      first_name: 'Proof', last_name: 'Fixture', trade_type: 'PLUMBER',
    } })
    expect(registration.statusCode).toBe(201)
    const { tradie_id: accountId, access_token: token } = registration.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select org_id, id from profiles where account_id = ${accountId}`
    const headers = { authorization: 'Bearer ' + token, 'x-expected-profile-id': profile.id as string }
    return { accountId, orgId: profile.org_id as string, profileId: profile.id as string, headers }
  }

  async function work(a: Awaited<ReturnType<typeof actor>>, status = 'COMPLETED', photos = report.photos) {
    const id = randomUUID()
    const keys = photos.map(p => 'job-photos/' + a.orgId + '/' + id + '/' + p.name)
    const completedAt = ['COMPLETED', 'INVOICED'].includes(status) ? new Date() : null
    await sql`insert into jobs (id, org_id, tradie_id, title, address, status, completed_at, photos)
      values (${id}, ${a.orgId}, ${a.accountId}, 'Kitchen tap', 'Test street', ${status}, ${completedAt}, ${keys})`
    const put = (payload: object = report) => app.inject({ method: 'PUT', url: path(id), headers: a.headers, payload })
    const read = () => app.inject({ url: '/api/v1' + path(id), headers: a.headers })
    return { id, put, read, keys, completedAt }
  }

  it('serializes simultaneous writes and replays reordered photos without replacing the original', async () => {
    const a = await actor()
    const job = await work(a)
    const initial = await job.read()
    expect(initial.headers['cache-control']).toBe('private, no-store')
    expect(initial.json().data).toEqual({ jobId: job.id, completedAt: job.completedAt!.toISOString(), proof: null })
    const [one, two] = await Promise.all([
      job.put(), app.inject({ method: 'PUT', url: '/api/v1' + path(job.id), headers: a.headers,
        payload: { summary: '  ' + summary, photos: [after, before] } }),
    ])
    expect([one.statusCode, two.statusCode].sort()).toEqual([200, 201])
    expect(one.headers['cache-control']).toBe('private, no-store')
    expect(one.json()).toEqual(two.json())
    const result = jobCompletionProofResponseSchema.parse(one.json())
    expect(result.data.proof).toMatchObject({ ...report, recordedByProfileId: a.profileId })
    expect(one.body).not.toContain('job-photos/')
    expect((await job.put({ ...report, summary: 'Different' })).json().error.code).toBe('COMPLETION_PROOF_CONFLICT')
    expect((await job.put({ photos: [{ ...after, kind: 'before' }], summary })).statusCode).toBe(409)
    expect((await job.read()).json()).toEqual(result)
    expect(await sql`select file_key from job_media where job_id = ${job.id} and not show_on_site`).toHaveLength(2)
    const other = await work(a)
    const race = await Promise.all([other.put({ summary }), other.put({ photos: [after] })])
    expect(race.map(r => r.statusCode).sort()).toEqual([201, 409])
    expect((await other.read()).json()).toEqual(race.find(r => r.statusCode === 201)!.json())
  })

  it('requires the active profile, correct owner and organisation for both reads and writes', async () => {
    const a = await actor()
    const b = await actor()
    const job = await work(a)
    expect((await job.put()).statusCode).toBe(201)
    const [other] = await sql`insert into profiles (org_id,account_id,role,status,display_name)
      values (${a.orgId},${b.accountId},'tradie','active','Other member') returning id`
    const switchTo = (profileId: string) => app.inject({ method: 'POST', url: '/auth/profile',
      headers: { authorization: b.headers.authorization }, payload: { profileId } })
    for (const method of ['GET', 'PUT', 'DELETE'] as const) {
      const request = (headers: Record<string, string>) => method === 'DELETE'
        ? removePhoto(`/jobs/${job.id}/photos/${before.name}`, headers)
        : app.inject({ url: path(job.id), method, headers, payload: method === 'PUT' ? report : undefined })
      expect((await request({})).statusCode).toBe(401)
      expect((await request({ authorization: a.headers.authorization })).statusCode).toBe(422)
      expect((await request({ ...a.headers, 'x-expected-profile-id': b.profileId })).statusCode).toBe(409)
      expect((await request(b.headers)).statusCode).toBe(404)
      expect((await switchTo(other.id)).statusCode).toBe(200)
      expect((await request(b.headers)).statusCode).toBe(409)
      expect((await request({ ...b.headers, 'x-expected-profile-id': other.id })).statusCode).toBe(404)
      expect((await switchTo(b.profileId)).statusCode).toBe(200)
    }
  })

  it('detaches only the selected photo and safely repeats after a lost response', async () => {
    const a = await actor()
    const job = await work(a, 'IN_PROGRESS')
    const other = await work(a)
    const legacyKey = job.keys[0].replace(job.id, job.id.toUpperCase())
    await sql`update jobs set photos = ${[legacyKey, job.keys[1]]} where id = ${job.id}`
    const { headers } = a
    const url = `/jobs/${job.id}/photos/`
    const remove = (name: string) => removePhoto(url + name, headers)
    for (const bad of ['image.png', 'a'.repeat(64) + '.pdf']) {
      expect((await remove(bad)).statusCode).toBe(422)
    }
    // A full object key exceeds the router's maximum path parameter length.
    expect((await remove(encodeURIComponent(legacyKey))).statusCode).toBe(404)
    const response = await removePhoto('/api/v1' + url + before.name, headers)
    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(removeJobPhotoResponseSchema.parse(response.json())).toEqual({
      success: true, data: { jobId: job.id, name: before.name },
    })
    const read = () => sql`select photos, updated_at, status, version from jobs where id = ${job.id}`
    const saved = await read()
    expect(saved[0]).toMatchObject({ photos: [job.keys[1]], status: 'IN_PROGRESS' })
    expect((await remove(before.name)).json()).toEqual(response.json())
    expect(await read()).toEqual(saved)
    expect((await app.inject({ url: url + before.name, headers })).json().error.code).toBe('JOB_PHOTO_NOT_FOUND')
    expect((await sql`select photos from jobs where id = ${other.id}`)[0].photos).toEqual(other.keys)
    expect((await remove(after.name)).statusCode).toBe(200)
    expect((await read())[0].photos).toEqual([])
  })

  async function photoUploader(headers: Record<string, string>) {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXpoAAAAASUVORK5CYII='
    const r2 = await import('../../src/config/r2')
    const send = vi.fn().mockResolvedValue({})
    vi.spyOn(r2, 'getR2Client').mockReturnValue({ send } as unknown as ReturnType<typeof r2.getR2Client>)
    const upload = (id: string) =>
      app.inject({ method: 'PUT', url: '/jobs/' + id + '/photos', headers, payload: { dataUrl } })
    return { upload, send }
  }

  it('releases exactly one slot in a full job and permits reattaching the same image', async () => {
    const a = await actor()
    const originals = Array.from({ length: 12 }, (_, i) => ({
      name: i.toString(16).repeat(64) + '.jpg', kind: 'before',
    }))
    const job = await work(a, 'IN_PROGRESS', originals)
    const { upload, send } = await photoUploader(a.headers)
    const detach = (name: string) => removePhoto(`/jobs/${job.id}/photos/${name}`, a.headers)
    expect((await upload(job.id)).json().error.code).toBe('JOB_PHOTO_LIMIT')
    expect((await detach(originals[6].name)).statusCode).toBe(200)
    const added = await upload(job.id)
    expect(added.statusCode).toBe(200)
    const key = added.json().data.key
    expect((await detach(key.split('/').pop())).statusCode).toBe(200)
    expect((await upload(job.id)).json()).toEqual(added.json())
    const [saved] = await sql`select photos from jobs where id = ${job.id}`
    expect(saved.photos).toEqual([...job.keys.filter((_, i) => i !== 6), key])
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('preserves completion evidence while allowing the other photo to be removed', async () => {
    const a = await actor()
    const job = await work(a)
    const saved = await job.put({ photos: [before] })
    expect(saved.statusCode).toBe(201)
    const remove = (name: string) => removePhoto(`/jobs/${job.id}/photos/${name}`, a.headers)
    const locked = await remove(before.name)
    expect(locked.statusCode).toBe(409)
    expect(locked.json().error.code).toBe('JOB_PHOTO_IN_PROOF')
    expect((await remove(after.name)).statusCode).toBe(200)
    expect((await job.read()).json()).toEqual(saved.json())
    expect((await sql`select photos from jobs where id = ${job.id}`)[0].photos).toEqual([job.keys[0]])
  })

  it('serializes removal with proof creation so neither can invalidate the other', async () => {
    const a = await actor()
    const job = await work(a)
    const [save, remove] = await Promise.all([
      job.put({ photos: [after] }),
      removePhoto(`/jobs/${job.id}/photos/${after.name}`, a.headers),
    ])
    const proofWon = save.statusCode === 201
    expect([save.statusCode, remove.statusCode]).toEqual(proofWon ? [201, 409] : [409, 200])
    expect((proofWon ? remove : save).json().error.code).toBe(proofWon ? 'JOB_PHOTO_IN_PROOF' : 'JOB_PHOTO_NOT_ATTACHED')
    expect((await sql`select photos from jobs where id = ${job.id}`)[0].photos)
      .toEqual(proofWon ? job.keys : [job.keys[0]])
    expect((await job.read()).json().data.proof?.photos ?? []).toEqual(proofWon ? [after] : [])
  })

  it('validates the whole selection, accepts up to 12 and never infers proof from job fields', async () => {
    const a = await actor()
    const photos = Array.from({ length: 12 }, (_, i) => ({
      name: i.toString(16).padStart(64, '0') + '.png', kind: i % 2 ? 'before' : 'after',
    }))
    const job = await work(a, 'COMPLETED', photos)
    await sql`update jobs set notes = 'Private notes' where id = ${job.id}`
    for (const payload of [{}, { summary: '  ' }, { summary, orgId: a.orgId }, { photos: [...photos, before] },
      { photos: [before, { ...before, kind: 'after' }] }, { photos: [{ ...before, kind: 'receipt' }] },
      { photos: [{ ...before, name: job.keys[0] }] }, { photos: [{ ...before, showOnSite: true }] },
      { [summary]: 'do not reflect field names' }]) {
      const res = await job.put(payload)
      expect(res.statusCode).toBe(422)
      expect(res.json().error.code).toBe('VALIDATION_ERROR')
      expect(res.body).not.toContain(summary)
    }
    expect((await job.put({ summary, photos: [photos[1], after] })).json().error.code).toBe('JOB_PHOTO_NOT_ATTACHED')
    expect((await job.read()).json().data.proof).toBeNull()
    expect(await sql`select * from job_media where job_id = ${job.id}`).toHaveLength(0)
    const accepted = await job.put({ photos })
    expect(accepted.statusCode).toBe(201)
    const proof = accepted.json().data.proof
    expect(proof.summary).toBeNull()
    expect(proof.photos).toEqual([...photos.filter(p => p.kind === 'before'), ...photos.filter(p => p.kind === 'after')])
    expect((await job.read()).json()).toEqual(accepted.json())
  })

  it('keeps status, invoice and payment independent through late photo sync, lost responses and voids', async () => {
    const a = await actor()
    const { orgId, profileId, headers } = a
    const job = await work(a, 'IN_PROGRESS', [])
    expect((await job.read()).json().data).toEqual({ jobId: job.id, completedAt: null, proof: null })
    expect((await job.put({ summary })).json().error.code).toBe('JOB_NOT_COMPLETED')
    await sql`update organisations set abn = '51824753556' where id = ${orgId}`
    const { PartnerWebhookService } = await import('../../src/services/partner-webhook.service')
    const events = vi.spyOn(PartnerWebhookService, 'enqueue')
    const queue = [
      { action: 'UPDATE_STATUS', payload: { jobId: job.id, status: 'COMPLETED', expectedVersion: 1 } },
      { action: 'CREATE_INVOICE', payload: {
        jobId: job.id, invoiceId: 'local-invoice-' + randomUUID(),
        items: [{ description: 'Labour', quantity: 1, unitPriceCents: 12000 }],
      } },
    ].map(item => ({ ...item, idempotencyKey: randomUUID() }))
    const sync = await app.inject({ method: 'POST', url: '/sync', headers, payload: { orgId, profileId, queue } })
    const results = sync.json().data.results
    expect(results).toMatchObject([{ status: 'SUCCESS' }, { status: 'SUCCESS' }])
    const invoiceId = results[1].serverId
    const invoiceAction = (action: string) =>
      app.inject({ method: 'PATCH', headers, url: '/invoices/' + invoiceId + '/' + action })
    expect((await invoiceAction('send')).statusCode).toBe(200)
    const snapshot = () => sql`select j.status, j.version, j.completed_at, j.updated_at, i.status as invoice,
      i.total_cents, i.paid_cents, i.signed_at from jobs j join invoices i on j.id = i.job_id where j.id = ${job.id}`
    expect((await job.read()).json().data.proof).toBeNull()
    const { upload, send } = await photoUploader(headers)
    const uploaded = await upload((await work(a)).id)
    expect(uploaded.statusCode).toBe(200)
    const name = uploaded.json().data.key.split('/').pop()
    const payload = { photos: [{ name, kind: 'after' }] }
    expect((await job.put(payload)).json().error.code).toBe('JOB_PHOTO_NOT_ATTACHED')
    const latePhoto = await upload(job.id.toUpperCase())
    expect(latePhoto.statusCode).toBe(200)
    expect(latePhoto.json().data.key).toBe('job-photos/' + orgId + '/' + job.id + '/' + name)
    const beforeProof = await snapshot()
    expect(beforeProof[0]).toMatchObject({ status: 'INVOICED', invoice: 'SENT', paid_cents: 0, signed_at: null })
    const first = await job.put(payload)
    expect(first.statusCode).toBe(201)
    expect((await job.put(payload)).json()).toEqual(first.json())
    expect(await snapshot()).toEqual(beforeProof)
    expect((await invoiceAction('void')).statusCode).toBe(200)
    expect((await job.put(payload)).json()).toEqual(first.json())
    expect((await job.read()).json()).toEqual(first.json())
    expect(events.mock.calls.filter(([,event]) => event.type === 'job.completed')).toHaveLength(1)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('keeps legacy object keys intact while matching the job UUID, never a different job', async () => {
    const a = await actor()
    const job = await work(a)
    const other = await work(a)
    const key = job.keys[1].replace(job.id, job.id.toUpperCase())
    await sql`update jobs set photos = ${[key, other.keys[0]]} where id = ${job.id}`
    expect((await job.put()).json().error.code).toBe('JOB_PHOTO_NOT_ATTACHED')
    const saved = await job.put({ photos: [after] })
    expect(saved.statusCode).toBe(201)
    expect((await job.read()).json()).toEqual(saved.json())
    expect(await sql`select file_key from job_media where job_id = ${job.id}`).toEqual([{ file_key: key }])
    const storage = await import('../../src/services/s3.service')
    const buffer = Buffer.from('fixture')
    const get = vi.spyOn(storage, 'getObjectBuffer').mockResolvedValue({
      buffer, contentType: 'image/png', contentLength: buffer.length,
    })
    const photo = (name: string) => app.inject({ url: '/jobs/' + job.id + '/photos/' + name, headers: a.headers })
    expect((await photo(before.name)).statusCode).toBe(404)
    expect((await photo(after.name)).statusCode).toBe(200)
    expect(get).toHaveBeenCalledOnce()
    expect(get).toHaveBeenCalledWith(key)
  })

  it('permits text alone and preserves history on cancellation, without accepting a new report', async () => {
    const a = await actor()
    const job = await work(a)
    const other = await work(a)
    const first = await job.put({ summary })
    expect(first.json().data.proof).toMatchObject({ summary, photos: [] })
    await sql`update jobs set status = 'CANCELLED' where org_id = ${a.orgId}`
    expect((await job.read()).json()).toEqual(first.json())
    expect((await other.put()).json().error.code).toBe('JOB_NOT_COMPLETED')
    await sql`update jobs set status = 'COMPLETED', completed_at = null where id = ${other.id}`
    expect((await other.put()).json().error.code).toBe('JOB_NOT_COMPLETED')
  })

  it('keeps the report off job, customer, partner and public surfaces, including after account deletion', async () => {
    const a = await actor()
    const { orgId, accountId, headers } = a
    const job = await work(a)
    await sql`update organisations set abn = '51824753556' where id = ${orgId}`
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${orgId}, ${accountId}, 'Local customer', '0400000111') returning id`
    await sql`update jobs set customer_id = ${customer.id} where id = ${job.id}`
    const proof = await job.put()
    expect(proof.statusCode).toBe(201)
    const proofId = proof.json().data.proof.id
    const { hashApiKey } = await import('../../src/services/api-key.service')
    const partner = 'sk_live_' + randomUUID().replace(/-/g, '')
    await sql`insert into api_keys (org_id, name, key_prefix, key_hash, key_type, scopes)
      values (${orgId}, 'Fixture', ${partner.slice(0, 16)}, ${hashApiKey(partner)}, 'secret', array['jobs:read'])`
    const [invoice] = await sql`insert into invoices
      (org_id,tradie_id,job_id,invoice_number,sequence_number,status,subtotal_cents,gst_cents,total_cents)
      values (${orgId},${accountId},${job.id},'INV-001',1,'SENT',10000,1000,11000) returning id`
    const { issueLink, issueDocumentLink } = await import('../../src/services/customer-link.service')
    const { withTenant } = await import('@tradiemate/contracts/tenant-db')
    const { db } = await import('../../src/config/db')
    const [track, pay] = await withTenant(orgId, () => db.transaction(async tx => [
      await issueLink(tx, orgId, job.id, 'track'),
      await issueDocumentLink(tx, orgId, invoice.id, 'pay'),
    ]))
    for (const request of [
      { url: '/jobs', headers },
      { url: '/jobs/' + job.id, headers },
      { url: '/customers/' + customer.id, headers },
      { url: '/api/v1/partner/jobs/' + job.id, headers: { authorization: 'Bearer ' + partner } },
      { url: '/public/track/live', headers: { 'x-customer-link': track.token } },
      { url: '/public/invoice', headers: { 'x-customer-link': pay.token } },
    ]) {
      const read = await app.inject(request)
      expect(read.statusCode, request.url).toBe(200)
      for (const value of [summary, proofId, 'recordedByProfileId', 'completionProof']) {
        expect(read.body).not.toContain(value)
      }
    }
    const other = await work(await actor())
    expect((await other.put()).statusCode).toBe(201)
    const closed = await app.inject({ method: 'DELETE', url: '/account', headers, payload: { accountId, confirm: 'DELETE' } })
    expect(closed.statusCode).toBe(202)
    expect(await sql`select id from job_completion_proofs where org_id = ${orgId}`).toHaveLength(0)
    expect(await sql`select id from job_media where job_id = ${job.id}`).toHaveLength(0)
    expect(await sql`select total_cents from invoices where id = ${invoice.id}`).toEqual([{ total_cents: 11000 }])
    expect((await other.read()).json().data.proof).toMatchObject(report)
  })

  it('enforces tenant, job, file and site-visibility constraints in PostgreSQL', async () => {
    const a = await actor()
    const b = await actor()
    const job = await work(a)
    const sibling = await work(a)
    const proofId = (await job.put()).json().data.proof.id
    expect(await runtime`select * from job_completion_proofs`).toHaveLength(0)
    await runtime.begin(async tx => {
      await tx`select set_config('app.current_org_id', ${b.orgId}, true)`
      expect(await tx`select * from job_completion_proofs where id = ${proofId}`).toHaveLength(0)
      expect(await tx`select * from job_media where completion_proof_id = ${proofId}`).toHaveLength(0)
    })
    const link = (id: string, key: string, publish: boolean) =>
      sql`insert into job_media (org_id, job_id, completion_proof_id, file_key, kind, show_on_site)
        values (${a.orgId}, ${id}, ${proofId}, ${key}, 'after', ${publish})`
    await expect(link(sibling.id, sibling.keys[0], false)).rejects.toMatchObject({ code: '23503' })
    await expect(link(job.id, job.keys[0], false)).rejects.toMatchObject({ code: '23505' })
    await expect(link(job.id, 'private', true)).rejects.toMatchObject({ code: '23514' })
    await expect(sql`insert into job_completion_proofs (org_id, job_id, recorded_by_profile_id, summary)
      values (${a.orgId}, ${sibling.id}, ${b.profileId}, 'wrong profile')`).rejects.toMatchObject({ code: '23503' })
  })

  it.skipIf(!workerUrl)('keeps the worker out of proof metadata without hiding ordinary media', async () => {
    const worker = fixture(workerUrl!, 'tm_core_worker_fixture')
    try {
      const a = await actor()
      const job = await work(a)
      expect((await job.put()).statusCode).toBe(201)
      await sql`insert into job_media (org_id, job_id, kind, file_key)
        values (${a.orgId}, ${job.id}, 'receipt', 'legacy')`
      await worker.begin(async tx => {
        await tx`select set_config('app.current_org_id', ${a.orgId}, true)`
        expect(await tx`select file_key from job_media where job_id = ${job.id}`).toEqual([{ file_key: 'legacy' }])
        expect(await tx`select has_table_privilege('job_completion_proofs','SELECT') as allowed`)
          .toEqual([{ allowed: false }])
      })
    } finally {
      await worker.end()
    }
  })

  it('rolls back the parent on a media write error and strips query data from failures', async () => {
    const a = await actor()
    const job = await work(a)
    const { withTenant } = await import('@tradiemate/contracts/tenant-db')
    const service = await import('../../src/services/job-completion-proof.service')
    // Bypass request validation to exercise the DB uniqueness constraint after inserting the parent.
    const photo = { name: before.name, kind: 'before' as const }
    await expect(withTenant(a.orgId, () => service.jobCompletionProof(a, job.id,
      { summary, photos: [photo, photo] }))).rejects.toMatchObject({ cause: { code: '23505' } })
    expect((await job.read()).json().data.proof).toBeNull()
    expect(await sql`select * from job_media where job_id = ${job.id}`).toHaveLength(0)
    const log = vi.spyOn(app.log, 'error').mockImplementation(() => {})
    vi.spyOn(service, 'jobCompletionProof').mockRejectedValueOnce(new Error('SQL params: ' + summary))
    const failed = await job.put()
    expect(failed.statusCode).toBe(500)
    expect(failed.json().error.code).toBe('COMPLETION_PROOF_ERROR')
    expect(failed.body).not.toContain(summary)
    expect(String(log.mock.calls.flat())).not.toContain(summary)
    expect((await job.put()).statusCode).toBe(201)
  })

  it('supports Free and Solo without granting access on a Team subscription', async () => {
    const a = await actor()
    const job = await work(a)
    expect((await job.read()).statusCode).toBe(200)
    const [subscription] = await sql`insert into tradie_subscriptions
      (tradie_id, plan_code, status, current_period_start, current_period_end)
      values (${a.accountId}, 'SOLO', 'ACTIVE', now(), now() + interval '1 month') returning id`
    expect((await job.put()).statusCode).toBe(201)
    await sql`update tradie_subscriptions set plan_code = 'TEAM' where id = ${subscription.id}`
    expect((await job.read()).statusCode).toBe(403)
    expect((await job.put()).json().error.code).toBe('COMPLETION_PROOF_UNAVAILABLE')
  })

  it('does not make the proof summary a job note available for AI invoice suggestions', async () => {
    const { invoiceFixture } = await import('../fixtures/invoice-ai')
    const a = await invoiceFixture(app, false)
    const source = await a.job('Labour 1 hr')
    const [job] = await sql`update jobs set completed_at = now() where id = ${source.jobId} returning updated_at`
    const proof = await app.inject({ method: 'PUT', url: path(source.jobId),
      headers: { ...a.headers, 'x-expected-profile-id': a.profileId }, payload: { summary } })
    expect(proof.statusCode).toBe(201)
    const { env } = await import('../../src/config/env')
    const provider = await import('../../src/services/invoice-ai-provider')
    const extract = vi.spyOn(provider, 'extractInvoiceLines').mockRejectedValue(new Error('Unexpected provider call'))
    const original = { ...env }
    try {
      Object.assign(env, { NODE_ENV: 'development', AI_INVOICE_ENABLED: 'true',
        OPENAI_INVOICE_API_KEY: 'fixture-only', AI_INVOICE_ALLOWLIST: a.pair })
      const response = await a.send({ ...source, jobUpdatedAt: job.updated_at.toISOString(), excerpts: [summary] })
      expect(response.json().error.code).toBe('AI_NOTES_CHANGED')
      expect(extract).not.toHaveBeenCalled()
    } finally {
      Object.assign(env, original)
    }
  })
})
