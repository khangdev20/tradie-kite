import { parseArgs } from 'node:util'
import { config } from 'dotenv'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import Stripe from 'stripe'
import { planEntitlements, subscriptionPlans } from '../src/db/schema/subscriptions'
import { configuredSolo, matchesSoloPrice, SOLO_ENTITLEMENTS } from '../src/domain/solo-plan'

const tiers = {
  founding: { cents: 1900, lookup: 'tradiekite_solo_founding_monthly_aud' },
  standard: { cents: 2900, lookup: 'tradiekite_solo_standard_monthly_aud' },
} as const
type Tier = keyof typeof tiers
const metadata = { app: 'tradiekite', plan_code: 'SOLO' }
const insufficientPrivileges = 'Insufficient DB privileges. Use an owner DIRECT_DATABASE_URL or --stripe-only.'

// Only these fixed messages can reach stderr. SDK and database errors may contain credentials.
class SetupError extends Error {}

export function parseSetupArgs(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      'dry-run': { type: 'boolean' }, apply: { type: 'boolean' },
      tier: { type: 'string', default: 'founding' },
      'stripe-only': { type: 'boolean' }, 'allow-remote-db': { type: 'boolean' },
    },
  })
  if (values.apply && values['dry-run']) throw new SetupError('Choose either --dry-run or --apply.')
  if (values.tier !== 'founding' && values.tier !== 'standard') {
    throw new SetupError('Use --tier=founding or --tier=standard.')
  }
  const tier: Tier = values.tier
  return { tier, apply: !!values.apply, stripeOnly: !!values['stripe-only'], allowRemote: !!values['allow-remote-db'] }
}

export function sandboxKey(key?: string) {
  if (!key || !/^sk_test_\S+$/.test(key)) {
    throw new SetupError('Resolve STRIPE_SECRET_KEY via 1Password. Only Stripe Sandbox test keys are accepted.')
  }
  return key
}

export function databaseTarget(env: NodeJS.ProcessEnv, options: ReturnType<typeof parseSetupArgs>) {
  if (options.stripeOnly) return
  const direct = env.DIRECT_DATABASE_URL
  const value = direct || env.DATABASE_URL
  const invalid = new SetupError('Set a valid DIRECT_DATABASE_URL or use --stripe-only.')
  if (!value || !URL.canParse(value)) throw invalid
  const url = new URL(value)
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !host || /[,%]/.test(host) ||
      ['host', 'hostaddr', 'port'].some(key => url.searchParams.has(key))) throw invalid
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    if (!direct) throw new SetupError('DATABASE_URL fallback is limited to loopback. Set DIRECT_DATABASE_URL.')
    if (options.apply && !options.allowRemote) {
      throw new SetupError('Remote database write refused. Verify the target before using --allow-remote-db.')
    }
  }
  // Pin the exact validated host. postgres.js otherwise splits string hosts on commas and colons.
  return { value, host: [host], port: [Number(url.port || 5432)] }
}

function verifyProduct(product: Stripe.Product) {
  if (product.livemode !== false || !product.active || product.metadata.app !== metadata.app ||
      product.metadata.plan_code !== metadata.plan_code || !/^prod_[a-zA-Z0-9]+$/.test(product.id)) {
    throw new SetupError('Unexpected Solo product or mode. Refusing to continue.')
  }
}

function verifyPrice(price: Stripe.Price, product: Stripe.Product | undefined, tier: Tier) {
  const { lookup, cents } = tiers[tier]
  if (price.livemode !== false || !price.active || !product || price.product !== product.id ||
      price.lookup_key !== lookup || !/^price_[a-zA-Z0-9]+$/.test(price.id) ||
      price.transform_quantity !== null || price.tax_behavior === 'exclusive' || !matchesSoloPrice(price, cents)) {
    throw new SetupError('Solo price is inactive, belongs to another product or fails the sandbox price checks.')
  }
}

export async function setupCatalog(stripe: Stripe, apply: boolean) {
  let product: Stripe.Product | undefined
  for await (const item of stripe.products.list({ active: true, limit: 100 })) {
    if (item.livemode !== false) throw new SetupError('Refusing a non-sandbox product response.')
    if (item.metadata.app !== metadata.app || item.metadata.plan_code !== metadata.plan_code) continue
    if (product) throw new SetupError('Multiple matching Solo products. Resolve the duplicates first.')
    verifyProduct(item)
    product = item
  }

  // Check both keys before creating anything, including archived prices that still own a key.
  const prices: Partial<Record<Tier, Stripe.Price>> = {}
  const names = Object.keys(tiers) as Tier[]
  const lookup_keys = names.map(tier => tiers[tier].lookup)
  for (const active of [true, false]) {
    for await (const price of stripe.prices.list({ active, lookup_keys })) {
      const tier = names.find(name => tiers[name].lookup === price.lookup_key)
      if (!tier || prices[tier]) throw new SetupError('Ambiguous Solo price lookup.')
      verifyPrice(price, product, tier)
      prices[tier] = price
    }
  }
  if (apply && !product) {
    product = await stripe.products.create({ name: 'TradieKite Solo', metadata },
      { idempotencyKey: 'tradiekite_solo_product' })
    verifyProduct(product)
  }
  if (apply && product) {
    for (const tier of names) {
      if (prices[tier]) continue
      const { lookup, cents } = tiers[tier]
      const price = await stripe.prices.create({
        product: product.id, currency: 'aud', unit_amount: cents, lookup_key: lookup,
        transfer_lookup_key: false, billing_scheme: 'per_unit', tax_behavior: 'inclusive',
        recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
      }, { idempotencyKey: lookup + '_' + product.id })
      verifyPrice(price, product, tier)
      prices[tier] = price
    }
  }
  return { product, prices }
}

async function readSolo(db: Pick<PostgresJsDatabase, 'select'>) {
  const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'SOLO')).limit(1)
  return plan
}

export async function syncSolo(db: PostgresJsDatabase, tier: Tier, priceId: string) {
  const fields = {
    displayName: 'Solo', currency: 'AUD', priceCents: tiers[tier].cents, billingInterval: 'MONTH' as const,
    stripePriceId: priceId, isPublic: true, sortOrder: 1,
  }
  return db.transaction(async tx => {
    // The parent upsert serialises concurrent runs. plan_entitlements.plan_code is not unique.
    await tx.insert(subscriptionPlans).values({ code: 'SOLO', ...fields })
      .onConflictDoUpdate({ target: subscriptionPlans.code, set: fields })
    const updated = await tx.update(planEntitlements).set({ entitlements: SOLO_ENTITLEMENTS })
      .where(eq(planEntitlements.planCode, 'SOLO')).returning({ id: planEntitlements.id })
    if (!updated.length) {
      await tx.insert(planEntitlements).values({ planCode: 'SOLO', entitlements: SOLO_ENTITLEMENTS })
    }
    const plan = await readSolo(tx)
    if (!configuredSolo(plan) || plan.stripePriceId !== priceId || plan.priceCents !== fields.priceCents) {
      throw new SetupError('Solo verification failed. Database transaction rolled back.')
    }
    return plan
  })
}

export async function runSetup(args: string[], env: NodeJS.ProcessEnv) {
  const options = parseSetupArgs(args)
  const stripe = new Stripe(sandboxKey(env.STRIPE_SECRET_KEY), { timeout: 15_000, maxNetworkRetries: 2 })
  const target = databaseTarget(env, options)
  const client = target && postgres(target.value, {
    // @ts-expect-error postgres.js accepts arrays (BaseOptions), but its Options type narrows both fields.
    host: target.host, port: target.port, max: 1, connect_timeout: 10, debug: false, onnotice: () => {},
  })
  try {
    const db = client && drizzle(client)
    const current = db && await readSolo(db)
    if (client && options.apply) {
      // Check before creating Stripe resources with a read-only Core connection.
      const [access] = await client`
        select has_table_privilege('subscription_plans', 'INSERT')
           and has_table_privilege('subscription_plans', 'UPDATE')
           and has_table_privilege('plan_entitlements', 'INSERT')
           and has_table_privilege('plan_entitlements', 'UPDATE') as writable`
      if (!access.writable) throw new SetupError(insufficientPrivileges)
    }
    const { product, prices } = await setupCatalog(stripe, options.apply)
    const selected = prices[options.tier]
    console.log(options.apply ? 'Apply' : 'Dry run', options.tier, 'product:', product?.id ?? 'missing')
    for (const name of ['founding', 'standard'] as const) {
      const price = prices[name]
      console.log(name, price ? { id: price.id, unit_amount: price.unit_amount, currency: price.currency,
        livemode: price.livemode } : 'missing')
    }
    if (db) {
      const plan = options.apply && selected ? await syncSolo(db, options.tier, selected.id) : current
      console.log('configuredSolo:', configuredSolo(plan), 'matches selected price:',
        !!selected && plan?.stripePriceId === selected.id && plan.priceCents === tiers[options.tier].cents)
    }
  } finally {
    await client?.end()
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof SetupError) return error.message
  // Drizzle wraps PostgreSQL errors in DrizzleQueryError.cause.
  const code = ((error as Error)?.cause as NodeJS.ErrnoException)?.code ?? (error as NodeJS.ErrnoException)?.code
  if (code === '42501') return insufficientPrivileges
  if (typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS')) {
    return 'Invalid arguments. Use [--dry-run | --apply] [--tier=founding|standard] [--stripe-only] [--allow-remote-db].'
  }
  if (error instanceof Stripe.errors.StripeError) return 'Stripe request failed. Check sandbox connectivity, credentials and product permissions.'
  return 'Setup failed. Check the database connection and migrations, or retry with --stripe-only.'
}

if (require.main === module) {
  if (process.env.NODE_ENV !== 'test') config({ quiet: true })
  runSetup(process.argv.slice(2), process.env).catch(error => {
    console.error(errorMessage(error))
    process.exitCode = 1
  })
}
