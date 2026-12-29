import Stripe from 'stripe'
import { eq } from 'drizzle-orm'
import { db, type DB, type DbTransaction } from '../config/db'
import { tradieSubscriptions, subscriptionPlans } from '../db/schema/subscriptions'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { OutboxService } from './outbox.service'
import { linkedSubscription, matchesSoloPrice } from './plan-checkout.service'
import { AppError } from '../utils/errors'

type Executor = DB | DbTransaction

type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'INCOMPLETE'

export async function upsertTradieSubscription(
  subscription: Stripe.Subscription,
  fallback?: { tradieId?: string | null; planCode?: string | null },
  exec: Executor = db
) {
  const subscriptionAny = subscription as Stripe.Subscription & {
    current_period_start?: number
    current_period_end?: number
    trial_end?: number | null
  }

  const stripeSubscriptionId = subscription.id
  const stripeCustomerId =
    typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
  const priceId = subscription.items.data[0]?.price.id
  const metadata = subscription.metadata ?? {}

  const tradieId =
    metadata.tradieId ?? metadata.tradie_id ?? fallback?.tradieId ?? (await getTradieIdForCustomer(stripeCustomerId, exec))

  const ignored = { changed: false as const, tradieId: null }
  if (!tradieId) return ignored

  if (exec !== db) {
    await exec.select({ id: tradies.id }).from(tradies).where(eq(tradies.id, tradieId)).for('no key update')
    await exec.select({ id: organisations.id }).from(organisations)
      .where(eq(organisations.ownerId, tradieId)).orderBy(organisations.id).for('no key update')
  }

  const current = await linkedSubscription(tradieId, exec)
  const sameSubscription = current?.stripeSubscriptionId === stripeSubscriptionId
  const planCode = metadata.planCode ?? metadata.plan_code ?? fallback?.planCode ??
    (sameSubscription ? current.planCode : await getPlanCodeForPrice(priceId, exec))
  if (!planCode) return ignored
  const status = mapStripeSubscriptionStatus(subscription.status)
  const mismatch = () => new AppError('Subscription does not match the billing account.', 422, 'PAYMENT_MISMATCH')
  if ((current?.stripeCustomerId && current.stripeCustomerId !== stripeCustomerId) ||
      (fallback?.tradieId && fallback.tradieId !== tradieId)) throw mismatch()

  // A canceled subscription is terminal. An old event cannot replace a newer
  // subscription or resurrect one that was canceled while the event was in flight.
  if (current?.stripeSubscriptionId && !sameSubscription &&
      (status === 'CANCELED' || current.status !== 'CANCELED')) return ignored
  if (sameSubscription && current.status === 'CANCELED') return ignored
  if (planCode === 'SOLO') {
    if (current?.stripeCustomerId !== stripeCustomerId) throw mismatch()
    if (status === 'ACTIVE' || status === 'TRIALING' || status === 'PAST_DUE') {
      const [line] = subscription.items.data
      if (subscription.items.data.length !== 1 || line.quantity !== 1 ||
          (metadata.priceId && metadata.priceId !== priceId)) throw mismatch()
      const [solo] = await exec.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'SOLO')).limit(1)
      // A founding renewal can still be on the A$19 price after the catalogue moves to A$29.
      const expectedCents = solo && priceId === solo.stripePriceId ? solo.priceCents :
        sameSubscription && current.planCode === 'SOLO' ? 1900 : 0
      if (!matchesSoloPrice(line.price, expectedCents)) throw mismatch()
    }
  }

  const item = subscription.items.data[0] as { current_period_start?: number; current_period_end?: number } | undefined
  const periodStart = item?.current_period_start ?? subscriptionAny.current_period_start
  const periodEnd = item?.current_period_end ?? subscriptionAny.current_period_end
  const values = {
    tradieId,
    planCode,
    status,
    stripeCustomerId,
    stripeSubscriptionId,
    trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    currentPeriodStart: periodStart ? new Date(periodStart * 1000) : null,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    updatedAt: new Date(),
  }

  const [existingBySub] = await exec
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1)

  if (existingBySub && existingBySub.tradieId !== tradieId) throw mismatch()
  if (current) {
    if (sameSubscription && current.planCode === planCode && current.status === status &&
        current.cancelAtPeriodEnd === values.cancelAtPeriodEnd &&
        current.currentPeriodStart?.getTime() === values.currentPeriodStart?.getTime() &&
        current.currentPeriodEnd?.getTime() === values.currentPeriodEnd?.getTime() &&
        current.trialEndsAt?.getTime() === values.trialEndsAt?.getTime()) return ignored
    await exec.update(tradieSubscriptions).set(values).where(eq(tradieSubscriptions.id, current.id))
    return { changed: true as const, tradieId }
  }

  await exec.insert(tradieSubscriptions).values(values)
  return { changed: true as const, tradieId }
}

/**
 * Upsert the subscription and emit `entitlements.changed` in the same transaction
 * (ADR-0007). The data change and event are atomic. Use this for all Stripe webhooks
 * in place of calling upsertTradieSubscription directly.
 */
export async function upsertTradieSubscriptionAndEmit(
  tx: DbTransaction,
  subscription: Stripe.Subscription,
  fallback?: { tradieId?: string | null; planCode?: string | null }
) {
  const result = await upsertTradieSubscription(subscription, fallback, tx)
  if (result.tradieId) await OutboxService.emitEntitlementsChangedForTradie(tx, result.tradieId)
  return result
}

async function getPlanCodeForPrice(priceId: string | undefined, exec: Executor = db) {
  if (!priceId) return null

  const [plan] = await exec
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.stripePriceId, priceId))
    .limit(1)

  return plan?.code ?? null
}

async function getTradieIdForCustomer(stripeCustomerId: string, exec: Executor = db) {
  const [subscription] = await exec
    .select()
    .from(tradieSubscriptions)
    .where(eq(tradieSubscriptions.stripeCustomerId, stripeCustomerId))
    .limit(1)

  return subscription?.tradieId ?? null
}

function mapStripeSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'trialing':
      return 'TRIALING'
    case 'active':
      return 'ACTIVE'
    case 'past_due':
      return 'PAST_DUE'
    case 'canceled':
    case 'incomplete_expired':
      return 'CANCELED'
    case 'unpaid':
    case 'paused':
      return 'INCOMPLETE'
    default:
      return 'INCOMPLETE'
  }
}
