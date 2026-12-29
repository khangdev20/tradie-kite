import { describe, expect, it, vi } from 'vitest'
import { EntitlementService, freeUsagePeriod } from '../../src/services/entitlement.service'
import { currentDocuments } from '../../src/services/onboarding.service'
import { reviewFields } from '../../src/services/document-ocr.service'
import type { tradeDocuments } from '../../src/db/schema/documents'

const plan = vi.hoisted(() => ({
  code: 'SOLO', isPublic: true, billingInterval: 'MONTH', currency: 'AUD', priceCents: 1900,
  stripePriceId: 'price_Valid123',
}))
const retrieve = vi.hoisted(() => vi.fn())
vi.mock('../../src/config/db', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: () => [plan] }) }) }) },
}))
vi.mock('../../src/config/stripe', () => ({ stripe: { prices: { retrieve } } }))
import { configuredSolo, startPlanCheckout } from '../../src/services/plan-checkout.service'

describe('ADR-0118 guardrails', () => {
  it('resets Free usage at midnight Brisbane even on a year boundary', () => {
    expect(freeUsagePeriod(new Date('2026-12-31T13:59:59.999Z')).start.toISOString()).toBe('2026-11-30T14:00:00.000Z')
    expect(freeUsagePeriod(new Date('2026-12-31T14:00:00Z')).start.toISOString()).toBe('2026-12-31T14:00:00.000Z')
  })
  it('does not grant unexpired status to old trials or expired subscriptions', () => {
    for (const state of ['ACTIVE', 'TRIALING']) {
      expect(EntitlementService.isSubscriptionActive(state, new Date(0))).toBe(false)
    }
  })
  it('does not activate a person based on OCR confidence, stale documents, or an incomplete upload', () => {
    expect(reviewFields({ documentNumber: 'ABCD', expiresOn: '2030-01-01' }).status).toBe('UNDER_REVIEW')
    const docs = currentDocuments([
      { status: 'PENDING', docType: 'TRADE_LICENCE', fileSizeBytes: 0 },
      { status: 'VERIFIED', docType: 'TRADE_LICENCE', ocrPayload: 'ocr' },
      { status: 'VERIFIED', docType: 'PUBLIC_LIABILITY_INSURANCE', expiresAt: new Date(0) },
    ] as (typeof tradeDocuments.$inferSelect)[])
    expect(docs.map(doc => doc.status)).toEqual(['UNDER_REVIEW', 'EXPIRED'])
  })
  it('only accepts the configured Solo price and checks the Stripe amount before creating a customer', async () => {
    type Plan = NonNullable<Parameters<typeof configuredSolo>[0]>
    for (const priceCents of [1900, 2900]) expect(configuredSolo({ ...plan, priceCents } as Plan)).toBe(true)
    for (const invalid of [{ priceCents: 1450 }, { isPublic: false }, { billingInterval: 'YEAR' }, { currency: 'USD' },
      { code: 'TEAM' }, { stripePriceId: 'price_starter_mock' }]) {
      expect(configuredSolo({ ...plan, ...invalid } as Plan)).toBe(false)
    }
    vi.spyOn(EntitlementService, 'getEffectiveEntitlements').mockResolvedValueOnce({
      planCode: 'FREE',
    } as Awaited<ReturnType<typeof EntitlementService.getEffectiveEntitlements>>)
    retrieve.mockResolvedValueOnce({ active: true, currency: 'aud', unit_amount: 2900 })
    await expect(startPlanCheckout({ id: 'unused', email: null, firstName: 'Test', lastName: null }, {
      planCode: 'SOLO', successUrl: 'tradiemate://billing/success', cancelUrl: 'tradiemate://billing/cancel',
    })).rejects.toMatchObject({ code: 'PRICE_UNAVAILABLE' })
    expect(retrieve).toHaveBeenCalledWith(plan.stripePriceId)
    vi.restoreAllMocks()
  })
})
