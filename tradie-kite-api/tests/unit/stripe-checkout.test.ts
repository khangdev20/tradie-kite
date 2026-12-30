import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StripeService } from '../../src/services/stripe.service'

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), subscriptions: vi.fn() }))
vi.mock('../../src/config/stripe', () => ({
  stripe: {
    checkout: { sessions: { list: api.list, create: api.create } },
    subscriptions: { list: api.subscriptions },
  },
}))

const customer = 'cus_fixture'
const priceId = 'price_fixture'
const metadata = { tradieId: 'owner', planCode: 'SOLO' }
const origin = 'https://app.example.test/billing?return='
const web = {
  id: 'session', customer, mode: 'subscription', status: 'open', url: 'https://checkout.stripe.test/session',
  metadata: { ...metadata, priceId }, success_url: origin + 'success', cancel_url: origin + 'cancel',
}
const checkout = (base = origin) =>
  StripeService.createCheckoutSession(priceId, customer, base + 'success', base + 'cancel', metadata)

describe('ADR-0155 Stripe Checkout reuse', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.list.mockResolvedValue({ data: [] })
    api.subscriptions.mockResolvedValue({ data: [] })
  })

  it('shares an attempt key across web and app and reports a concurrent Stripe conflict safely', async () => {
    const conflict = Object.assign(new Error('internal details'), { code: 'idempotency_key_in_use' })
    api.create.mockResolvedValueOnce({ url: web.url }).mockRejectedValueOnce(conflict)
    const [first, other] = await Promise.allSettled([checkout(), checkout('tradiemate://billing/')])
    expect(first).toMatchObject({ status: 'fulfilled', value: web.url })
    expect(other).toMatchObject({ status: 'rejected', reason: { code: 'CHECKOUT_PENDING', statusCode: 409 } })
    expect(api.create.mock.calls[0][1].idempotencyKey).toEqual(api.create.mock.calls[1][1].idempotencyKey)
  })

  it('finds a still open subscription behind a newer expiry and paginated one-off sessions', async () => {
    api.list.mockResolvedValueOnce({ data: [{ ...web, status: 'expired' }] })
      .mockResolvedValueOnce({ data: [{ id: 'one-off', mode: 'payment' }], has_more: true })
      .mockResolvedValueOnce({ data: [web] })
    await expect(checkout()).resolves.toBe(web.url)
    expect(api.list.mock.lastCall![0]).toMatchObject({ status: 'open', starting_after: 'one-off' })
    expect(api.create).not.toHaveBeenCalled()
  })

  it('refuses to replace or resume an unrelated attempt, even if Stripe still reports it open', async () => {
    for (const patch of [
      { metadata: { ...web.metadata, tradieId: 'other' } },
      { metadata: { ...web.metadata, priceId: 'other' } },
      { metadata: { ...web.metadata, planCode: 'other' } },
      { cancel_url: 'https://other.example.test' },
      { subscription: 'sub_unconfirmed' },
    ]) {
      api.list.mockResolvedValueOnce({ data: [{ ...web, ...patch }] })
      await expect(checkout()).rejects.toMatchObject({ code: 'CHECKOUT_PENDING' })
    }
    api.subscriptions.mockResolvedValueOnce({ data: [{ id: 'sub_wait', status: 'incomplete', metadata: web.metadata }] })
    await expect(checkout()).rejects.toMatchObject({ code: 'CHECKOUT_PENDING' })
    expect(api.create).not.toHaveBeenCalled()
  })
})
