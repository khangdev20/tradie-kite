import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { expect, it, vi } from 'vitest'
import { runSetup, syncSolo } from '../../scripts/setup-stripe-solo'
import { SOLO_ENTITLEMENTS } from '../../src/domain/solo-plan'

const fixture = process.env.C1_TEST_DATABASE_URL
const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const listProducts = vi.hoisted(() => vi.fn(() => []))
vi.mock('stripe', () => ({
  default: class {
    products = { list: listProducts }
    prices = { list: () => [] }
  },
}))

it.skipIf(!runtime)('allows read-only inspection but stops the runtime role before provisioning Stripe', async () => {
  const url = new URL(runtime!)
  if (url.hostname !== '127.0.0.1' || url.username !== 'tm_core_api_fixture') throw new Error('Use disposable loopback fixtures.')
  const env = { STRIPE_SECRET_KEY: 'sk_test_fixture', DIRECT_DATABASE_URL: runtime }
  await runSetup([], env)
  expect(listProducts).toHaveBeenCalledOnce()
  await expect(runSetup(['--apply'], env)).rejects.toThrow(/owner DIRECT_DATABASE_URL/)
  expect(listProducts).toHaveBeenCalledOnce()
})

it.skipIf(!fixture)('ADR-0154 syncs one Solo plan and its entitlements atomically', async () => {
  const url = new URL(fixture!)
  if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test') throw new Error('Use disposable loopback fixtures.')
  const sql = postgres(fixture!, { max: 1 })
  try {
    // Shadow both tables for this connection only, retaining the actual defaults and unique indexes.
    await sql`create temporary table subscription_plans (like public.subscription_plans including all)`
    await sql`create temporary table plan_entitlements (like public.plan_entitlements including all)`
    const db = drizzle(sql)
    const first = await syncSolo(db, 'founding', 'price_Founding')
    expect(first).toMatchObject({ code: 'SOLO', isPublic: true, priceCents: 1900, currency: 'AUD' })
    await sql`update plan_entitlements set entitlements = '{}' where plan_code = 'SOLO'`
    const next = await syncSolo(db, 'standard', 'price_Standard')
    expect(next).toMatchObject({ id: first.id, stripePriceId: 'price_Standard', priceCents: 2900 })
    expect(await sql`select entitlements from plan_entitlements`).toEqual([{ entitlements: SOLO_ENTITLEMENTS }])

    await expect(syncSolo(db, 'founding', 'invalid')).rejects.toThrow(/rolled back/)
    expect(await sql`select stripe_price_id from subscription_plans`).toEqual([{ stripe_price_id: 'price_Standard' }])
  } finally {
    await sql.end()
  }
})
