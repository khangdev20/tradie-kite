import { randomUUID } from 'node:crypto'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import type Redis from 'ioredis'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { invoiceFixture } from '../fixtures/invoice-ai'
import { tradeDocuments } from '../../src/db/schema/documents'
import { expenses } from '../../src/db/schema/org-payments'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const mock = vi.hoisted(() => ({ create: vi.fn(), queue: vi.fn(), get: vi.fn(), head: vi.fn() }))
vi.mock('openai', async importOriginal => {
  const real = await importOriginal<typeof import('openai')>()
  return { ...real, default: class extends real.default {
    constructor(options: ConstructorParameters<typeof real.default>[0]) {
      super(options)
      this.responses.create = mock.create as typeof this.responses.create
    }
  } }
})
vi.mock('bullmq', async original => ({
  ...await original<typeof import('bullmq')>(),
  Queue: class { add = mock.queue; async close() {} },
}))
vi.mock('../../src/services/s3.service', () => ({
  headPrivateObject: mock.head, getObjectBuffer: mock.get, uploadToS3: vi.fn(),
  getPresignedUploadUrl: async () => 'https://fixture.invalid/upload',
}))
const output = (fields: unknown) => ({ status: 'completed', output_text: JSON.stringify(fields), output: [] })
const receipt = { amountCents: 11000, printedGstCents: 1000, supplier: 'Test supplier', spentOn: '2026-12-14',
  singleClearAudReceipt: true, conflictingTotalsOrTaxes: false }
const hints = { matchesType: true, documentNumber: 'ABC-124', expiresOn: '2028-03-01' }
const consent = { 'x-ocr-consent': 'openai' }

describe.skipIf(!runtime)('AI-04 and credential OCR with isolated Core, dummy images and no live provider', () => {
  let app: FastifyInstance
  let redis: Redis
  let fixture: Awaited<ReturnType<typeof invoiceFixture>>
  let other: typeof fixture
  let image: Buffer
  beforeAll(async () => {
    const url = new URL(runtime!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'tm_core_api_fixture') throw Error('Disposable fixture required')
    vi.stubEnv('DATABASE_URL', runtime!)
    const { assertCoreRole } = await import('../../src/config/db')
    await assertCoreRole('tm_core_runtime')
    const Client = (await import('ioredis')).default
    redis = new Client(process.env.REDIS_URL!, { keyPrefix: 'fixture:' + randomUUID() + ':' })
    vi.doMock('../../src/utils/redis', () => ({ redis }))
    vi.doMock('../../src/config/redis', () => ({ redisConnection: redis }))
    const { MapboxService } = await import('../../src/services/mapbox.service')
    vi.spyOn(MapboxService, 'geocodeAddress').mockResolvedValue(null)
    app = await (await import('../../src/app')).buildApp()
    fixture = await invoiceFixture(app, true)
    other = await invoiceFixture(app, false)
    image = await sharp({ create: { width: 24, height: 32, channels: 3, background: 'white' } })
      .withMetadata({ orientation: 6 }).png().toBuffer()
    mock.head.mockResolvedValue({ size: image.length, etag: 'fixture-etag' })
    mock.get.mockResolvedValue({ contentType: 'image/png', buffer: image })
    const { env } = await import('../../src/config/env')
    Object.assign(env, { NODE_ENV: 'development', OPENAI_OCR_API_KEY: 'only-for-mocked-ocr',
      AI_OCR_ALLOWLIST: fixture.pair, AI_RECEIPT_OCR_ENABLED: 'false', AI_DOCUMENT_OCR_ENABLED: 'true' })
    await redis.ping()
  })
  afterAll(async () => {
    const { env } = await import('../../src/config/env')
    env.NODE_ENV = 'test'
    await app?.close()
    await redis?.del((await import('../../src/services/openai-ocr.service')).ocrLedger)
    redis?.disconnect()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })
  it('EXP-1–4 rejects disabled, unbudgeted, Free and cross-profile uploads and returns review-only totals', async () => {
    const { env } = await import('../../src/config/env')
    const { db } = await import('../../src/config/db')
    const { EntitlementService } = await import('../../src/services/entitlement.service')
    const { ocrLedger } = await import('../../src/services/openai-ocr.service')
    const url = '/earnings/expenses/receipt-scan'
    const scan = (user = fixture, payload = image, key: string = randomUUID(), optIn = true) =>
      app.inject({ method: 'POST', url, headers: { ...user.headers, 'idempotency-key': key, ...(optIn ? consent : {}),
        'content-type': 'application/octet-stream' }, payload })
    expect((await scan()).statusCode).toBe(403)
    env.AI_RECEIPT_OCR_ENABLED = 'true'
    expect((await scan()).statusCode).toBe(403)
    await redis.hset(ocrLedger, 'remaining', 20)
    expect((await scan()).statusCode).toBe(403)
    const paid = vi.spyOn(EntitlementService, 'getEffectiveEntitlements').mockResolvedValue({
      planCode: 'SOLO', status: 'ACTIVE', currentPeriodEnd: new Date(Date.now() + 86400000),
    } as Awaited<ReturnType<typeof EntitlementService.getEffectiveEntitlements>>)
    expect((await scan(other)).statusCode).toBe(403)
    expect((await scan(fixture, image, 'test', false)).statusCode).toBe(403)
    expect((await scan(fixture, Buffer.from('%PDF-secret'))).statusCode).toBe(422)
    expect((await scan(fixture, Buffer.alloc(5242881))).statusCode).toBe(413)
    expect(mock.create).not.toHaveBeenCalled()
    expect(await redis.hget(ocrLedger, 'remaining')).toBe('20')
    const { orgId } = fixture
    const list = () => withTenant(orgId, () => db.select().from(expenses).where(eq(expenses.orgId, orgId)).execute())
    const item = { supplier: receipt.supplier, spentOn: receipt.spentOn, amountCents: receipt.amountCents }
    await withTenant(other.orgId, () => db.insert(expenses).values({ ...item, orgId: other.orgId }).execute())
    mock.create.mockResolvedValue(output(receipt))
    const key = randomUUID()
    const result = await scan(fixture, image, key)
    expect(result.statusCode).toBe(200)
    expect(result.headers['cache-control']).toContain('no-store')
    expect(result.json().data).toEqual({ ...item, printedGstCents: 1000, possibleDuplicate: false })
    const request = mock.create.mock.calls[0][0]
    expect(request).toMatchObject({ store: false, model: 'gpt-6-luna', text: { format: { strict: true } } })
    const encoded = request.input[0].content[0].image_url
    expect(encoded).toMatch(/^data:image\/jpeg;base64,/)
    const cropped = await sharp(Buffer.from(encoded.split(',')[1], 'base64')).metadata()
    expect(cropped.exif).toBeUndefined()
    expect(cropped.width).toBe(32)
    expect((await scan(fixture, image, key)).statusCode).toBe(409)
    expect(mock.create).toHaveBeenCalledTimes(1)
    for (const bad of [{ singleClearAudReceipt: false }, { conflictingTotalsOrTaxes: true },
      { printedGstCents: 1100 }, { spentOn: '2026-02-31' }, { gross: 1234 }]) {
      mock.create.mockResolvedValueOnce(output({ ...receipt, ...bad }))
      expect((await scan()).statusCode).toBe(422)
    }
    expect(await list()).toHaveLength(0)
    await withTenant(orgId, () => db.insert(expenses).values({ ...item, orgId }).execute())
    expect((await scan()).json().data.possibleDuplicate).toBe(true)
    expect(await list()).toHaveLength(1)
    paid.mockRestore()
  })

  it('uses new consented images only, leaves verified records untouched and never saves raw text', async () => {
    const { db } = await import('../../src/config/db')
    const { env } = await import('../../src/config/env')
    const { processDocumentOcr } = await import('../../src/services/document-ocr.service')
    const { ocrLedger } = await import('../../src/services/openai-ocr.service')
    await redis.hset(ocrLedger, 'remaining', 10)
    mock.create.mockClear().mockResolvedValue(output(hints))
    const submit = async (first = true, second = true) => {
      const next = await app.inject({ url: '/documents/presign', method: 'POST',
        headers: { ...fixture.headers, ...(first ? consent : {}) },
        payload: { documentType: 'TRADE_LICENCE', mimeType: 'image/png', fileSize: image.length } })
      expect(next.statusCode).toBe(201)
      const id = next.json().data.documentId
      const url = '/documents/' + id + '/complete'
      expect((await app.inject({ method: 'POST', url, headers: other.headers, payload: {} })).statusCode).toBe(404)
      const complete = await app.inject({ url, method: 'POST', headers: { ...fixture.headers, ...(second ? consent : {}) }, payload: {} })
      expect(complete.statusCode).toBe(200)
      return { id, status: complete.json().data.status }
    }
    const read = async (id: string) => (await db.select().from(tradeDocuments).where(eq(tradeDocuments.id, id)))[0]
    expect((await submit(false)).status).toBe('UNDER_REVIEW')
    expect((await submit(true, false)).status).toBe('UNDER_REVIEW')
    expect(mock.queue).not.toHaveBeenCalled()
    const first = await submit()
    expect(first.status).toBe('PENDING')
    const task = () => mock.queue.mock.calls.at(-1)![1]
    const original = task()
    expect(original).not.toHaveProperty('storagePath')
    await processDocumentOcr({ ...original, accountId: other.tradieId })
    expect(mock.get).not.toHaveBeenCalled()
    expect((await read(first.id)).status).toBe('PENDING')
    const legacy = await submit()
    await processDocumentOcr({ documentId: legacy.id })
    expect((await read(legacy.id)).status).toBe('PENDING')
    await processDocumentOcr({ documentId: legacy.id, tradieId: fixture.tradieId, storageUrl: 'https://fixture.invalid/legacy' })
    expect((await read(legacy.id)).status).toBe('UNDER_REVIEW')
    const disabled = await submit()
    env.AI_DOCUMENT_OCR_ENABLED = 'false'
    await processDocumentOcr(task())
    env.AI_DOCUMENT_OCR_ENABLED = 'true'
    expect((await read(disabled.id)).status).toBe('UNDER_REVIEW')
    expect(mock.create).not.toHaveBeenCalled()
    const live = await submit()
    await processDocumentOcr(task())
    expect(mock.create).toHaveBeenCalledTimes(1)
    expect(await read(live.id)).toMatchObject({ status: 'UNDER_REVIEW', docNumber: null, verifiedAt: null,
      ocrPayload: JSON.stringify({ documentNumber: hints.documentNumber, expiresOn: hints.expiresOn }) })
    await processDocumentOcr(task())
    expect(mock.create).toHaveBeenCalledTimes(1)
    const review = await submit()
    mock.create.mockImplementationOnce(async () => {
      await db.update(tradeDocuments).set({ status: 'REJECTED' }).where(eq(tradeDocuments.id, review.id))
      return output(hints)
    })
    await processDocumentOcr(task())
    expect(await read(review.id)).toMatchObject({ status: 'REJECTED', ocrPayload: null })
    const failed = await submit()
    mock.create.mockRejectedValueOnce(new Error('Do not log raw image content'))
    await processDocumentOcr(task())
    expect(await read(failed.id)).toMatchObject({ status: 'UNDER_REVIEW', ocrPayload: null })
    expect(mock.create).toHaveBeenCalledTimes(3)
  })
})
