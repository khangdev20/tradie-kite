import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { subscriptionPlans } from '../../db/schema/subscriptions'
import { eq } from 'drizzle-orm'
import { configuredSolo, linkedSubscription, startPlanCheckout } from '../../services/plan-checkout.service'
import { EntitlementService, FREE_ENTITLEMENTS, SOLO_ENTITLEMENTS } from '../../services/entitlement.service'
import { StripeService } from '../../services/stripe.service'
import { AppError } from '../../utils/errors'

function entitlementsToFeatures(entitlements: Record<string, unknown>): string[] {
  const features: string[] = []
  if (typeof entitlements.maxJobsPerMonth === 'number') {
    features.push(`${entitlements.maxJobsPerMonth} jobs/month`)
  }
  if (typeof entitlements.maxInvoicesPerMonth === 'number') {
    features.push(`${entitlements.maxInvoicesPerMonth} invoices/month`)
  }
  if (entitlements.maxJobsPerMonth === null) features.push('Unlimited jobs')
  if (entitlements.maxInvoicesPerMonth === null) features.push('Unlimited invoices')
  if (entitlements.tapToPayEnabled) features.push('Tap to Pay')
  if (entitlements.customerTrackingEnabled) features.push('Customer live tracking')
  if (entitlements.reviewRequestsEnabled) features.push('Review requests')
  if (entitlements.xeroSyncEnabled) features.push('Xero sync')
  if (typeof entitlements.teamMembersLimit === 'number' && entitlements.teamMembersLimit > 1) {
    features.push(`Up to ${entitlements.teamMembersLimit} team members`)
  }
  features.push('Offline sync')
  return features
}

export async function billingRoutes(fastify: FastifyInstance) {
  // Public route to fetch subscription plans
  fastify.get('/plans', async () => {
    const [solo] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, 'SOLO')).limit(1)
    const plans = [{
      code: 'FREE', displayName: 'Free', priceCents: 0, currency: 'AUD', billingInterval: 'MONTH',
      features: entitlementsToFeatures(FREE_ENTITLEMENTS), checkoutAvailable: false,
    }]
    if (configuredSolo(solo)) {
      plans.push({
        code: 'SOLO', displayName: solo.priceCents === 1900 ? 'Solo (founding)' : 'Solo',
        priceCents: solo.priceCents, currency: solo.currency, billingInterval: solo.billingInterval,
        features: entitlementsToFeatures(SOLO_ENTITLEMENTS), checkoutAvailable: true,
      })
    }
    return { success: true, data: { plans } }
  })

  // Protected routes
  const protectedGroup = fastify.register(async (instance) => {
    instance.addHook('preHandler', requireAuth)
    instance.addHook('preHandler', requireOnboarded)

    // 1. Get current subscription, entitlements, and usage limits
    instance.get('/subscription', async (request) => {
      const tradieId = request.tradie.id
      const effective = await EntitlementService.getEffectiveEntitlements(tradieId)

      // Fetch usage counts for current period
      const jobsCount = await EntitlementService.getUsageCount(
        tradieId,
        'jobsCreated',
        effective.currentPeriodStart,
        effective.currentPeriodEnd
      )
      const invoicesCount = await EntitlementService.getUsageCount(
        tradieId,
        'invoicesCreated',
        effective.currentPeriodStart,
        effective.currentPeriodEnd
      )

      return {
        success: true,
        data: {
          status: effective.planCode === 'FREE' ? 'ACTIVE' : effective.status,
          planCode: effective.planCode,
          canManageBilling: effective.canManageBilling,
          cancelAtPeriodEnd: effective.cancelAtPeriodEnd,
          currentPeriodEnd: effective.currentPeriodEnd,
          entitlements: effective.entitlements,
          usage: {
            jobsCreated: jobsCount,
            invoicesCreated: invoicesCount,
          },
        },
      }
    })

    // 2. Start Checkout session
    instance.post('/checkout-session', async (request: FastifyRequest<{
      Body: { planCode: string; successUrl: string; cancelUrl: string }
    }>) => {
      const { planCode, successUrl, cancelUrl } = request.body ?? {}
      const tradie = request.tradie

      if (!planCode || successUrl !== 'tradiemate://billing/success' || cancelUrl !== 'tradiemate://billing/cancel') {
        throw new AppError('Use the app billing return links.', 400, 'INVALID_BILLING_RETURN')
      }

      const checkoutUrl = await startPlanCheckout(tradie, { planCode, successUrl, cancelUrl })

      return {
        success: true,
        data: { checkoutUrl },
      }
    })

    // 3. Create Stripe Billing Portal redirection
    instance.post('/portal-session', async (request: FastifyRequest<{
      Body: { returnUrl?: string } | undefined
    }>) => {
      const { returnUrl = 'tradiemate://billing/portal' } = request.body ?? {}
      const tradie = request.tradie
      if (returnUrl !== 'tradiemate://billing/portal' && returnUrl !== 'tradiemate://billing') {
        throw new AppError('Use the app billing return link.', 400, 'INVALID_BILLING_RETURN')
      }

      const stripeCustomerId = (await linkedSubscription(tradie.id))?.stripeCustomerId
      if (!stripeCustomerId) throw new AppError('No billing account is linked.', 409, 'BILLING_ACCOUNT_MISSING')

      const portalUrl = await StripeService.createPortalSession(stripeCustomerId, returnUrl)

      return {
        success: true,
        data: { portalUrl },
      }
    })
  })
}
