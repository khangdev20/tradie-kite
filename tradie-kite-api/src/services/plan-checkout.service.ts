import { desc, eq } from 'drizzle-orm'
import type Stripe from 'stripe'
import { db, type DB, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { subscriptionPlans, tradieSubscriptions } from '../db/schema/subscriptions'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { StripeService } from './stripe.service'

type Owner = Pick<typeof tradies.$inferSelect, 'id' | 'email' | 'firstName' | 'lastName'>
type Plan = typeof subscriptionPlans.$inferSelect

export function configuredSolo(plan: Plan | undefined): plan is Plan {
  return !!plan && plan.code === 'SOLO' && plan.isPublic && plan.currency === 'AUD' &&
    [1900, 2900].includes(plan.priceCents) && plan.billingInterval === 'MONTH' &&
    /^price_[a-zA-Z0-9]+$/.test(plan.stripePriceId) && !/mock|placeholder/i.test(plan.stripePriceId)
}

export function matchesSoloPrice(price: Stripe.Price, cents: number) {
  return [1900, 2900].includes(cents) && price.currency === 'aud' && price.unit_amount === cents &&
    price.recurring?.interval === 'month' && price.recurring.interval_count === 1 &&
    price.recurring.usage_type === 'licensed' && price.billing_scheme === 'per_unit' && !price.transform_quantity
}

export async function linkedSubscription(tradieId: string, exec: DB | DbTransaction = db) {
  const [sub] = await exec.select().from(tradieSubscriptions).where(eq(tradieSubscriptions.tradieId, tradieId))
    .orderBy(desc(tradieSubscriptions.updatedAt)).limit(1)
  return sub
}

// Never grant access to a Stripe account by looking up an editable email address.
export async function billingCustomer(owner: Owner) {
  const current = await linkedSubscription(owner.id)
  if (current?.stripeCustomerId) return current.stripeCustomerId

  const customer = await stripe.customers.create({
    email: owner.email ?? undefined,
    name: [owner.firstName, owner.lastName].filter(Boolean).join(' '),
    metadata: { tradieId: owner.id },
  }, { idempotencyKey: 'billing-customer-' + owner.id })

  return db.transaction(async tx => {
    await tx.select({ id: tradies.id }).from(tradies).where(eq(tradies.id, owner.id)).for('no key update')
    const sub = await linkedSubscription(owner.id, tx)
    if (sub?.stripeCustomerId) return sub.stripeCustomerId
    if (sub) {
      await tx.update(tradieSubscriptions).set({ stripeCustomerId: customer.id }).where(eq(tradieSubscriptions.id, sub.id))
    } else {
      await tx.insert(tradieSubscriptions).values({
        tradieId: owner.id, planCode: 'FREE', status: 'INCOMPLETE', stripeCustomerId: customer.id,
      })
    }
    return customer.id
  })
}

export async function startPlanCheckout(owner: Owner, body: { planCode: string; successUrl: string; cancelUrl: string }) {
  if (body.planCode !== 'SOLO') throw new AppError('Plan not available.', 404, 'PLAN_NOT_FOUND')
  const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, body.planCode)).limit(1)
  const unavailable = () => new AppError('Solo checkout is temporarily unavailable.', 503, 'PRICE_UNAVAILABLE')
  if (!configuredSolo(plan)) throw unavailable()
  const effective = await EntitlementService.getEffectiveEntitlements(owner.id)
  if (effective.planCode !== 'FREE' || effective.canManageBilling) {
    throw new AppError('Manage the current subscription in billing.', 409, 'ALREADY_SUBSCRIBED')
  }

  const price = await stripe.prices.retrieve(plan.stripePriceId).catch(() => { throw unavailable() })
  if (!price.active || !matchesSoloPrice(price, plan.priceCents)) {
    throw unavailable()
  }
  const url = await StripeService.createCheckoutSession(
    plan.stripePriceId, await billingCustomer(owner), body.successUrl, body.cancelUrl,
    { tradieId: owner.id, planCode: plan.code },
  )
  if (!url) throw new AppError('Checkout session missing URL.', 502, 'STRIPE_ERROR')
  return url
}
