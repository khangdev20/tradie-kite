import { randomUUID } from 'node:crypto'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type Redis from 'ioredis'
import PDFDocument from 'pdfkit'
import { invoiceFixture } from '../fixtures/invoice-ai'
import { profiles } from '../../src/db/schema/profiles'
import { jobs } from '../../src/db/schema/jobs'
import { invoices } from '../../src/db/schema/invoices'
import { invoiceLedgerKey, reserveInvoiceAttempt } from '../../src/services/invoice-ai-budget'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const note = 'Labour 3 hrs at $95/hr ex GST.'
const line = { sourceIndex: 0, description: 'Labour', evidence: note, quantityText: '3',
  unit: 'h', priceText: '95', basis: 'ex_gst' }
const answer = () => ({ status: 'completed', output_text: JSON.stringify({ lines: [line] }),
  output: [], usage: { input_tokens: 600, output_tokens: 80 } })
const mock = vi.hoisted(() => vi.fn())
vi.mock('openai', async importOriginal => {
  const real = await importOriginal<typeof import('openai')>()
  return { ...real, default: class extends real.default {
    constructor(options: ConstructorParameters<typeof real.default>[0]) {
      super(options)
      this.responses.create = mock as typeof this.responses.create
    }
  } }
})

describe.skipIf(!runtime)('AI-01 through Core with restricted tenants and a fake provider', () => {
  let app: FastifyInstance
  let redis: Redis
  beforeAll(async () => {
    const url = new URL(runtime!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'tm_core_api_fixture') throw Error('Disposable fixture required')
    vi.stubEnv('DATABASE_URL', runtime!)
    vi.stubEnv('WEB_APP_URL', 'https://web.example.test')
    const { assertCoreRole } = await import('../../src/config/db')
    await assertCoreRole('tm_core_runtime')
    const Client = (await import('ioredis')).default
    redis = new Client(process.env.REDIS_URL!, { keyPrefix: 'fixture:' + randomUUID() + ':' })
    vi.doMock('../../src/utils/redis', () => ({ redis }))
    const { MapboxService } = await import('../../src/services/mapbox.service')
    vi.spyOn(MapboxService, 'geocodeAddress').mockResolvedValue(null)
    app = await (await import('../../src/app')).buildApp()
    await redis.ping()
  })
  afterAll(async () => {
    await app?.close()
    await redis?.del(invoiceLedgerKey)
    redis?.disconnect()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it('B01–B07 checks eligibility twice, filters inputs, shares locks and never creates an invoice', async () => {
    const { env } = await import('../../src/config/env')
    const { db } = await import('../../src/config/db')
    const a = await invoiceFixture(app, true)
    const b = await invoiceFixture(app, false)
    const job = await a.job(note + '\nMã cổng 1234')
    const payload = { ...job, excerpts: [note] }
    const allowed = { AI_INVOICE_ENABLED: 'true', NODE_ENV: 'development',
      OPENAI_INVOICE_API_KEY: 'fixture-only-key', AI_INVOICE_ALLOWLIST: [a.pair, b.pair].join(',') }
    for (const disabled of [{ AI_INVOICE_ENABLED: 'false' }, { OPENAI_INVOICE_API_KEY: '' },
      { NODE_ENV: 'production' }, { AI_INVOICE_ALLOWLIST: b.pair }]) {
      Object.assign(env, allowed, disabled)
      expect((await a.send(payload)).statusCode).toBe(403)
    }
    Object.assign(env, allowed)
    expect((await a.send(payload)).statusCode).toBe(503)
    await redis.hset(invoiceLedgerKey, 'calls', 0, 'reservedMicros', 0)
    for (const prefix of ['', '/api/v1']) {
      expect((await b.send(payload, prefix)).statusCode).toBe(404)
      expect((await a.send({ ...payload, customerId: b.customerId }, prefix)).statusCode).toBe(422)
      expect((await a.send({ ...payload, quoteId: randomUUID() }, prefix)).statusCode).toBe(404)
    }
    expect((await a.send(await a.job(note, 'UPCOMING'))).statusCode).toBe(409)
    const invoiced = await b.job(note)
    await withTenant(b.orgId, () => db.insert(invoices).values({
      jobId: invoiced.jobId, tradieId: b.tradieId, customerId: b.customerId, orgId: b.orgId,
      invoiceNumber: 'INV-0001', sequenceNumber: 1, subtotalCents: 100, gstCents: 0, totalCents: 100,
    }).execute())
    expect((await b.send(invoiced)).statusCode).toBe(409)
    const setRole = (role: 'owner' | 'tradie') => withTenant(b.orgId, () =>
      db.update(profiles).set({ role }).where(eq(profiles.id, b.profileId)).execute())
    await setRole('tradie')
    expect((await b.send(await b.job(note))).statusCode).toBe(403)
    await setRole('owner')
    await a.issuer(null)
    expect((await a.send(payload)).statusCode).toBe(409)
    await a.issuer(a.abn)
    expect((await a.send({ ...payload, jobUpdatedAt: new Date(0).toISOString() })).statusCode).toBe(409)
    expect((await a.send({ ...payload, excerpts: ['2 hours'] })).statusCode).toBe(409)
    for (const excerpts of [[], [''], ['x'.repeat(2001)], ['Mã cổng 1234']]) {
      expect((await a.send({ ...payload, excerpts })).statusCode).toBe(422)
    }
    expect(mock).not.toHaveBeenCalled()
    const settings = await app.inject({ url: '/invoices/settings?jobId=' + payload.jobId, headers: a.headers })
    expect(settings.json().data.canSuggestInvoiceLines).toBe(true)
    mock.mockResolvedValue(answer())
    const key = randomUUID()
    const responses = await Promise.all([a.send(payload, '', key), a.send(payload, '/api/v1', key)])
    expect(responses.map(r => r.statusCode).sort()).toEqual([200,409])
    const ok = responses.find(r => r.statusCode === 200)!
    expect(ok.headers['cache-control']).toContain('no-store')
    expect(ok.json().data.lines[0]).toMatchObject({ unitPriceCents: 9500, quantity: 3 })
    expect(mock).toHaveBeenCalledTimes(1)
    expect(mock.mock.calls[0][0].input).toBe(JSON.stringify([{ sourceIndex: 0, text: note }]))
    expect((await a.send(payload, '', key)).statusCode).toBe(409)
    mock.mockRejectedValueOnce(new Error('fixture-only-key'))
    const fail = await a.send(payload)
    expect(fail.statusCode).toBe(503)
    expect(fail.body).not.toContain('fixture-only-key')
    mock.mockResolvedValueOnce({ ...answer(), output_text: '{' })
    expect((await a.send(payload)).statusCode).toBe(503)
    mock.mockResolvedValueOnce({ ...answer(), output: [{ type: 'message', content: [{ type: 'refusal' }] }] })
    expect((await a.send(payload)).statusCode).toBe(503)
    const { default: OpenAI } = await import('openai')
    mock.mockRejectedValueOnce(new OpenAI.APIError(429, {}, 'provider failure', {}))
    expect((await a.send(payload)).statusCode).toBe(429)
    mock.mockRejectedValueOnce(new OpenAI.APIConnectionTimeoutError())
    expect((await a.send(payload)).statusCode).toBe(504)
    mock.mockImplementationOnce(async () => {
      await withTenant(a.orgId, () => db.update(jobs).set({ notes: 'New notes' }).where(eq(jobs.id, job.jobId)).execute())
      return answer()
    })
    expect((await a.send(payload)).statusCode).toBe(409)
    expect(mock).toHaveBeenCalledTimes(7)
    expect(await withTenant(a.orgId, () => db.select().from(invoices).where(eq(invoices.orgId,a.orgId)).execute())).toHaveLength(0)
    for (let i = 7; i < 40; i++) await (await reserveInvoiceAttempt(redis, b.orgId, b.profileId, randomUUID()))()
    const next = await b.job(note)
    expect((await b.send(next)).statusCode).toBe(429)
    const check = async (jobId: string, auth: typeof a.headers, previous?: string) => {
      const result = await app.inject({ url: '/invoices/settings?jobId=' + jobId,
        headers: { ...auth, ...(previous ? { 'Idempotency-Key': previous } : {}) } })
      expect(result.statusCode).toBe(200)
      return result.json().data.canSuggestInvoiceLines ?? false
    }
    expect(await check(payload.jobId, a.headers)).toBe(false)
    expect(await check(payload.jobId, a.headers, key)).toBe(true)
    expect(await check(payload.jobId, a.headers, randomUUID())).toBe(false)
    expect(await check(next.jobId, b.headers, key)).toBe(false)
    expect(mock).toHaveBeenCalledTimes(7)
    expect(await redis.hmget(invoiceLedgerKey, 'calls', 'reservedMicros')).toEqual(['40','100000'])
    env.AI_INVOICE_ENABLED = 'false'
    expect((await a.send(payload)).statusCode).toBe(403)
    env.NODE_ENV = 'test'
  })

  it.each([true, false])('keeps reviewed totals consistent through manual creation, PDF and customer read (GST %s)', async gst => {
    const { env } = await import('../../src/config/env')
    const { db } = await import('../../src/config/db')
    const storage = await import('../../src/services/s3.service')
    const pdf = vi.spyOn(storage, 'uploadToS3').mockResolvedValue('https://fixture.invalid/document.pdf')
    const text = vi.spyOn(PDFDocument.prototype, 'text')
    const account = await invoiceFixture(app, gst)
    const request = await account.job(note)
    Object.assign(env, { AI_INVOICE_ENABLED: 'true', NODE_ENV: 'development',
      OPENAI_INVOICE_API_KEY: 'fixture-only-key', AI_INVOICE_ALLOWLIST: account.pair })
    // A separate disposable test ledger. Nothing below can use the real OpenAI adapter.
    await redis.del(invoiceLedgerKey)
    await redis.hset(invoiceLedgerKey, 'calls', 0, 'reservedMicros', 0)
    mock.mockResolvedValue(answer())
    const draft = await account.send(request)
    expect(draft.statusCode).toBe(200)
    const { description, quantity, unitPriceCents, unit } = draft.json().data.lines[0]
    const { orgId, headers } = account
    const invoicesHere = () => withTenant(orgId, () =>
      db.select().from(invoices).where(eq(invoices.orgId, orgId)).execute())
    expect(await invoicesHere()).toHaveLength(0)
    expect(pdf).not.toHaveBeenCalled()
    const key = randomUUID()
    const create = (expectedGstRegistered: boolean, idempotencyKey: string = key) =>
      app.inject({ method: 'POST', url: '/invoices', headers: { ...headers, 'idempotency-key': idempotencyKey },
        payload: { jobId: request.jobId, expectedGstRegistered, items: [{ description, quantity, unitPriceCents, unit }] } })
    expect((await create(!gst)).statusCode).toBe(409)
    expect(await invoicesHere()).toHaveLength(0)
    const totals = { subtotalCents: 28500, gstCents: gst ? 2850 : 0, totalCents: gst ? 31350 : 28500 }
    const created = await create(gst)
    expect(created.statusCode).toBe(201)
    const invoice = created.json().data
    expect(invoice).toMatchObject({ ...totals, sequenceNumber: 1, status: 'DRAFT' })
    expect((await create(gst)).json().data.id).toBe(invoice.id)
    expect((await create(gst, randomUUID())).statusCode).toBe(409)
    expect((await account.send(request)).statusCode).toBe(409)
    expect(await invoicesHere()).toHaveLength(1)
    expect(pdf).toHaveBeenCalledTimes(1)
    expect(pdf.mock.calls[0][1].subarray(0, 4).toString()).toBe('%PDF')
    expect(text.mock.calls.map(args => args[0])).toContain(gst ? 'Total: $313.50' : 'Total: $285.00')
    // Simulate issuance locally. No messages, browser links or payment requests leave the fixture.
    await withTenant(orgId, () => db.update(invoices).set({ status: 'SENT' }).where(eq(invoices.id, invoice.id)).execute())
    const issued = await app.inject({ method: 'POST', url: '/payments/invoice-link', headers, payload: { invoiceId: invoice.id } })
    expect(issued.statusCode).toBe(200)
    const read = await app.inject({ url: '/public/invoice',
      headers: { 'x-customer-link': new URL(issued.json().data.url).hash.slice(1) } })
    expect(read.json().data).toMatchObject({ ...totals, paidCents: 0 })
    text.mockRestore()
    pdf.mockRestore()
    Object.assign(env, { AI_INVOICE_ENABLED: 'false', NODE_ENV: 'test' })
  })
})
