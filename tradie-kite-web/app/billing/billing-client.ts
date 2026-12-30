import { CoreError, coreFetch } from '@/lib/core-client'

export type BillingReturn = 'success' | 'cancel' | 'portal' | null
export type Action = 'checkout' | 'portal'

export interface Subscription {
  profileId: string
  billingEmail: string | null
  planCode: 'SOLO' | 'FREE'
  status: string
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: string
  canManageBilling: boolean
  checkoutPending: boolean
}

interface Plan {
  code: string
  currency: string
  billingInterval: string
  priceCents: number
  checkoutAvailable: boolean
}

export async function getSoloPrice(base: string) {
  const result = await coreFetch<{ data: { plans: Plan[] } }>(base + '/plans', { credentials: 'omit' })
  const solo = result.data.plans.find(plan => plan.code === 'SOLO')
  if (!solo?.checkoutAvailable || solo.billingInterval !== 'MONTH' || solo.currency !== 'AUD' ||
      ![1900, 2900].includes(solo.priceCents)) return null
  return solo.priceCents / 100
}

export async function getSubscription(base: string) {
  const { data } = await coreFetch<{ data: Subscription }>(base + '/subscription')
  if (!data?.profileId || !['FREE', 'SOLO'].includes(data.planCode) ||
      typeof data.canManageBilling !== 'boolean' || typeof data.checkoutPending !== 'boolean') {
    throw new CoreError('Couldn’t confirm your current plan. Please try again.', 502)
  }
  return data
}

// Only open Stripe-hosted URLs returned by Core. Never follow a destination from the query string.
export async function openStripe(base: string, action: Action, profileId: string) {
  const checkout = action === 'checkout'
  const { data } = await coreFetch<{ data: { checkoutUrl?: string; portalUrl?: string } }>(
    base + '/' + action + '-session', {
      method: 'POST',
      json: checkout ? { channel: 'web', planCode: 'SOLO' } : { channel: 'web' },
      expectedProfileId: profileId,
      timeoutMs: 30_000,
    },
  )
  const target = checkout ? data?.checkoutUrl : data?.portalUrl
  const origin = checkout ? 'https://checkout.stripe.com' : 'https://billing.stripe.com'
  if (!target || !target.startsWith(origin + '/')) {
    throw new CoreError('Couldn’t open Stripe. Check your plan before trying again.', 502)
  }
  window.location.assign(target)
}

export function billingError(error: unknown) {
  if (!(error instanceof CoreError)) return 'Couldn’t check your plan. Please try again.'
  switch (error.code) {
    case 'CHECKOUT_PENDING':
      return 'You already have a checkout open. Finish it where you started, or wait for it to expire.'
    case 'ALREADY_SUBSCRIBED':
      return 'Stripe has a subscription for this account. Check your plan again in a moment.'
    case 'PROFILE_ENDED':
      return 'Your account changed. Check your plan again before continuing.'
    case 'PRICE_UNAVAILABLE':
    case 'WEB_BILLING_UNAVAILABLE':
      return 'Online billing is temporarily unavailable. Please try again later.'
    case 'BILLING_OWNER_REQUIRED':
      return 'Only the account owner can manage this subscription.'
    case 'ACCOUNT_INACTIVE':
      return 'This account is inactive. Contact TradieKite support for help.'
    default:
      return error.message
  }
}
