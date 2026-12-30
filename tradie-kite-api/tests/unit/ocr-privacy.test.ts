import { describe, expect, it, vi } from 'vitest'
import { cardAndSignatureImage } from '../fixtures/ocr'
import { canScan, scanDocument, scanReceipt } from '../../src/services/openai-ocr.service'

const spies = vi.hoisted(() => ({ client: vi.fn(), reserve: vi.fn().mockResolvedValue(1) }))
vi.mock('openai', () => ({ default: spies.client }))
vi.mock('../../src/utils/redis', () => ({ redis: { status: 'ready', eval: spies.reserve } }))
vi.mock('../../src/config/env', () => ({ env: {
  NODE_ENV: 'development', OPENAI_OCR_API_KEY: 'fixture-key',
  AI_RECEIPT_OCR_ENABLED: 'true', AI_DOCUMENT_OCR_ENABLED: 'true', AI_OCR_ALLOWLIST: 'org:profile',
} }))

describe('ADR-0167 blocks OCR independently of flags, membership and available budget', () => {
  it.each(['receipt', 'document'] as const)('blocks direct %s calls before processing an image', async purpose => {
    const scope = { accountId: 'account', orgId: 'org', profileId: 'profile' }
    const stillAllowed = vi.fn().mockResolvedValue(true)
    const input = { scope, bytes: await cardAndSignatureImage(), requestKey: 'sample', stillAllowed }
    expect(await canScan(purpose, scope)).toBe(false)
    const attempt = purpose === 'receipt' ? scanReceipt(input)
      : scanDocument({ ...input, documentType: 'TRADE_LICENCE', mime: 'image/png' })
    await expect(attempt).rejects.toMatchObject({ code: 'OCR_DISABLED', statusCode: 403 })
    expect(stillAllowed).not.toHaveBeenCalled()
    expect(spies.reserve).not.toHaveBeenCalled()
    expect(spies.client).not.toHaveBeenCalled()
  })
})
