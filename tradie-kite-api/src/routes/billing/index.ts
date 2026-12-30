import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { webBillingContext } from '../../utils/billing-web'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { subscriptionPlans } from '../../db/schema/subscriptions'
import { eq } from 'drizzle-orm'
import { configuredSolo, hasOpenCheckout, linkedSubscription, startPlanCheckout } from '../../services/plan-checkout.service'
import { EntitlementService, FREE_ENTITLEMENTS, SOLO_ENTITLEMENTS } from '../../services/entitlement.service'
import { StripeService } from '../../services/stripe.service'
import { AppError } from '../../utils/errors'

const webCheckout = z.object({ channel: z.literal('web'), planCode: z.literal('SOLO') }).strict()
const webPortal = z.object({ channel: z.literal('web') }).strict()
const appCheckout = z.object({
  planCode: z.string().min(1),
  successUrl: z.literal('tradiemate://billing/success'),
  cancelUrl: z.literal('tradiemate://billing/cancel'),
}).strict()
const appPortal = z.object({
  returnUrl: z.enum(['tradiemate://billing/portal', 'tradiemate://billing']).default('tradiemate://billing/portal'),
}).strict()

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
  fastify.register(async (instance) => {
    instance.addHook('onRequest', async (_request, reply) => {
      reply.header('Cache-Control', 'private, no-store')
    })
    instance.addHook('preHandler', requireAuth)
    instance.addHook('preHandler', requireOnboarded)

    // 1. Get current subscription, entitlements, and usage limits
    instance.get('/subscription', async (request) => {
      const web = webBillingContext(request)
      const tradieId = request.tradie.id
      const effective = await EntitlementService.getEffectiveEntitlements(tradieId)

      const { currentPeriodStart, currentPeriodEnd } = effective
      const [jobsCount, invoicesCount, checkoutPending] = await Promise.all([
        EntitlementService.getUsageCount(tradieId, 'jobsCreated', currentPeriodStart, currentPeriodEnd),
        EntitlementService.getUsageCount(tradieId, 'invoicesCreated', currentPeriodStart, currentPeriodEnd),
        web && effective.planCode === 'FREE' ? hasOpenCheckout(tradieId, web) : false,
      ])

      return {
        success: true,
        data: {
          ...(web ? {
            profileId: web.profileId,
            billingEmail: request.tradie.email,
            checkoutPending,
          } : {}),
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
    instance.post('/checkout-session', async request => {
      const web = webBillingContext(request)
      const parsed = web
        ? webCheckout.transform(({ planCode }) => ({ planCode, successUrl: web.successUrl, cancelUrl: web.cancelUrl })).safeParse(request.body)
        : appCheckout.safeParse(request.body)
      if (!parsed.success) throw new AppError('Invalid checkout options.', 400, 'INVALID_BILLING_RETURN')
      const checkoutUrl = await startPlanCheckout(request.tradie, parsed.data)
      return { success: true, data: { checkoutUrl } }
    })

    // 3. Create Stripe Billing Portal redirection
    instance.post('/portal-session', async request => {
      const web = webBillingContext(request)
      const parsed = web
        ? webPortal.transform(() => ({ returnUrl: web.returnUrl })).safeParse(request.body)
        : appPortal.safeParse(request.body ?? {})
      if (!parsed.success) throw new AppError('Invalid portal options.', 400, 'INVALID_BILLING_RETURN')
      const stripeCustomerId = (await linkedSubscription(request.tradie.id))?.stripeCustomerId
      if (!stripeCustomerId) throw new AppError('No billing account is linked.', 409, 'BILLING_ACCOUNT_MISSING')

      const portalUrl = await StripeService.createPortalSession(stripeCustomerId, parsed.data.returnUrl)
      return { success: true, data: { portalUrl } }
    })
  })
}
