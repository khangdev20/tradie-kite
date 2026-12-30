import type Stripe from 'stripe'
import { describe, expect, it, vi } from 'vitest'
import {
  databaseTarget, errorMessage, parseSetupArgs, sandboxKey, setupCatalog,
} from '../../scripts/setup-stripe-solo'

describe('ADR-0154 CLI safeguards', () => {
  it('defaults to read-only founding and rejects ambiguous or invalid flags', () => {
    expect(parseSetupArgs([])).toEqual({ tier: 'founding', apply: false, stripeOnly: false, allowRemote: false })
    expect(parseSetupArgs(['--dry-run', '--tier=standard']).apply).toBe(false)
    expect(parseSetupArgs(['--apply', '--tier=standard'])).toMatchObject({ tier: 'standard', apply: true })
    for (const args of [['--dry-run', '--apply'], ['--tier=team'], ['--tier'], ['--write'], ['apply']]) {
      expect(() => parseSetupArgs(args)).toThrow()
    }
  })

  it('rejects live, missing, publishable and unresolved keys without echoing credentials', () => {
    for (const key of [undefined, '', 'sk_live_sensitive', 'pk_test_sensitive', 'op://sensitive', 'sk_test_']) {
      expect(() => sandboxKey(key)).toThrow(/Sandbox/)
    }
    expect(sandboxKey('sk_test_fixture')).toBe('sk_test_fixture')
    expect(errorMessage(new Error('sensitive'))).not.toContain('sensitive')
    expect(errorMessage({ cause: { code: '42501', message: 'sensitive' } })).toMatch(/owner DIRECT_DATABASE_URL/)
  })

  it('checks remote writes before provisioning and never uses a remote fallback', () => {
    const remote = 'postgres://role@staging.invalid/catalog'
    const local = 'postgres://role@localhost/catalog'
    const env = { DIRECT_DATABASE_URL: remote, DATABASE_URL: local }
    const apply = parseSetupArgs(['--apply'])
    const allowed = parseSetupArgs(['--apply', '--allow-remote-db'])
    expect(() => databaseTarget(env, apply)).toThrow(/--allow-remote-db/)
    expect(databaseTarget(env, allowed)?.value).toBe(remote)
    expect(databaseTarget(env, parseSetupArgs([]))?.value).toBe(remote)
    expect(() => databaseTarget({ DATABASE_URL: remote }, allowed)).toThrow(/loopback/)
    expect(databaseTarget({ DATABASE_URL: local }, apply)?.value).toBe(local)
    expect(databaseTarget({}, parseSetupArgs(['--apply', '--stripe-only']))).toBeUndefined()
    for (const host of ['127.0.0.1', 'localhost', '[::1]']) {
      expect(databaseTarget({ DIRECT_DATABASE_URL: 'postgresql://' + host + ':5555/db' }, apply)?.port).toEqual([5555])
    }
    for (const value of [undefined, 'op://unresolved', 'https://localhost/db', local + '?host=remote.invalid',
      'postgres://localhost,remote.invalid/db', 'postgres://localhost@remote.invalid/db']) {
      expect(() => databaseTarget({ DIRECT_DATABASE_URL: value }, apply)).toThrow()
    }
  })
})

function sandbox() {
  const products: Stripe.Product[] = []
  const prices: Stripe.Price[] = []
  const createProduct = vi.fn(async (body: Stripe.ProductCreateParams) => {
    const product = { ...body, id: 'prod_Solo', active: true, livemode: false } as Stripe.Product
    products.push(product)
    return product
  })
  const createPrice = vi.fn(async (body: Stripe.PriceCreateParams) => {
    const price = { ...body, id: 'price_' + body.unit_amount, active: true, livemode: false,
      transform_quantity: null } as Stripe.Price
    prices.push(price)
    return price
  })
  const stripe = {
    products: { list: () => products, create: createProduct },
    prices: {
      list: ({ active, lookup_keys }: Stripe.PriceListParams) =>
        prices.filter(p => p.active === active && lookup_keys?.includes(p.lookup_key!)),
      create: createPrice,
    },
  } as unknown as Stripe
  return { stripe, createProduct, createPrice, products, prices }
}

describe('ADR-0154 Stripe catalog', () => {
  it('only reads by default, creates both monthly prices once and reuses their IDs', async () => {
    const { stripe, createProduct, createPrice } = sandbox()
    expect(await setupCatalog(stripe, false)).toEqual({ product: undefined, prices: {} })
    expect(createProduct).not.toHaveBeenCalled()
    expect(createPrice).not.toHaveBeenCalled()
    const first = await setupCatalog(stripe, true)
    expect(await setupCatalog(stripe, true)).toEqual(first)
    expect(createProduct).toHaveBeenCalledOnce()
    expect(createProduct).toHaveBeenCalledWith({
      name: 'TradieKite Solo', metadata: { app: 'tradiekite', plan_code: 'SOLO' },
    }, { idempotencyKey: expect.any(String) })
    expect(createPrice).toHaveBeenCalledTimes(2)
    for (const [tier, amount] of [['founding', 1900], ['standard', 2900]]) {
      expect(createPrice).toHaveBeenCalledWith(expect.objectContaining({
        product: 'prod_Solo', currency: 'aud', unit_amount: amount, transfer_lookup_key: false,
        lookup_key: 'tradiekite_solo_' + tier + '_monthly_aud',
        recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
      }), { idempotencyKey: expect.stringContaining(tier) })
    }
  })

  it.each([
    { active: false }, { livemode: true }, { product: 'prod_Other' }, { currency: 'usd' }, { tax_behavior: 'exclusive' },
    { unit_amount: 2900 }, { recurring: { interval: 'year' } }, { transform_quantity: { divide_by: 2 } },
  ])('rejects a conflicting price before creating the missing price (%j)', async change => {
    const { stripe, prices, createPrice } = sandbox()
    await setupCatalog(stripe, true)
    prices.pop()
    Object.assign(prices[0], change)
    createPrice.mockClear()
    await expect(setupCatalog(stripe, true)).rejects.toThrow(/Solo price/)
    expect(createPrice).not.toHaveBeenCalled()
  })

  it('stops on a live create response or duplicate products', async () => {
    const { stripe, products, createProduct, createPrice } = sandbox()
    createProduct.mockResolvedValueOnce({ livemode: true } as Stripe.Product)
    await expect(setupCatalog(stripe, true)).rejects.toThrow(/product/)
    expect(createPrice).not.toHaveBeenCalled()
    await setupCatalog(stripe, true)
    products.push({ ...products[0], id: 'prod_duplicate' })
    await expect(setupCatalog(stripe, true)).rejects.toThrow(/Multiple/)
  })

  it('resumes after a partial failure without recreating the product or first price', async () => {
    const { stripe, products, prices, createPrice } = sandbox()
    await setupCatalog(stripe, true)
    prices.pop()
    createPrice.mockResolvedValueOnce({ livemode: true } as Stripe.Price)
    await expect(setupCatalog(stripe, true)).rejects.toThrow(/Solo price/)
    const result = await setupCatalog(stripe, true)
    expect(products).toHaveLength(1)
    expect(prices).toHaveLength(2)
    expect(result.prices.founding).toBe(prices[0])
    expect(result.prices.standard).toBe(prices[1])
  })
})
