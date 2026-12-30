import { desc, eq } from 'drizzle-orm'
import { configuredSolo, matchesSoloPrice } from '../domain/solo-plan'
import { db, type DB, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { subscriptionPlans, tradieSubscriptions } from '../db/schema/subscriptions'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { checkoutError, StripeService } from './stripe.service'

export { configuredSolo, matchesSoloPrice }

type Owner = Pick<typeof tradies.$inferSelect, 'id' | 'email' | 'firstName' | 'lastName'>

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
  }, { idempotencyKey: 'billing-customer-' + owner.id }).catch(err => { throw checkoutError(err) })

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

// A failed first payment and a lapsed renewal can both be INCOMPLETE locally.
// Only suggest continuing a Checkout if Stripe still has the matching session.
export async function hasOpenCheckout(tradieId: string, returns: { successUrl: string; cancelUrl: string }) {
  const sub = await linkedSubscription(tradieId)
  if (!sub?.stripeCustomerId || sub.status !== 'INCOMPLETE') return false
  const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'SOLO')).limit(1)
  if (!configuredSolo(plan)) return false
  // Provider outages should not prevent reading the user's existing entitlements.
  const session = await StripeService.findOpenCheckout(sub.stripeCustomerId).catch(() => undefined)
  return !!session && StripeService.matchesCheckout(session, tradieId, plan.stripePriceId, returns)
}

export async function startPlanCheckout(owner: Owner, body: { planCode: string; successUrl: string; cancelUrl: string }) {
  if (body.planCode !== 'SOLO') throw new AppError('Plan not available.', 404, 'PLAN_NOT_FOUND')
  const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, body.planCode)).limit(1)
  const unavailable = () => new AppError('Solo checkout is temporarily unavailable.', 503, 'PRICE_UNAVAILABLE')
  if (!configuredSolo(plan)) throw unavailable()
  const effective = await EntitlementService.getEffectiveEntitlements(owner.id)
  const linked = effective.canManageBilling ? await linkedSubscription(owner.id) : undefined
  const resumeId = linked?.status === 'INCOMPLETE' ? linked.stripeSubscriptionId : null
  if (effective.planCode !== 'FREE' || (effective.canManageBilling && !resumeId)) {
    throw new AppError('Manage the current subscription in billing.', 409, 'ALREADY_SUBSCRIBED')
  }

  const price = await stripe.prices.retrieve(plan.stripePriceId).catch(() => { throw unavailable() })
  if (!price.active || !matchesSoloPrice(price, plan.priceCents)) {
    throw unavailable()
  }
  const url = await StripeService.createCheckoutSession(
    plan.stripePriceId, await billingCustomer(owner), body.successUrl, body.cancelUrl,
    { tradieId: owner.id, planCode: plan.code }, resumeId,
  )
  if (!url) throw new AppError('Checkout session missing URL.', 502, 'STRIPE_ERROR')
  return url
}
