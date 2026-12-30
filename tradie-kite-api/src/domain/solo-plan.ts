// Shared by checkout, webhooks and the sandbox CLI without initialising Core services.
import type Stripe from 'stripe'
import type { subscriptionPlans } from '../db/schema/subscriptions'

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

export interface EntitlementsPayload {
  maxJobsPerMonth: number | null
  maxInvoicesPerMonth: number | null
  tapToPayEnabled: boolean
  customerTrackingEnabled: boolean
  reviewRequestsEnabled: boolean
  xeroSyncEnabled: boolean
  teamMembersLimit: number
  callToJobEnabled: boolean
  aiVoiceEnabled: boolean
  [key: string]: any
}

export const FREE_ENTITLEMENTS: EntitlementsPayload = {
  maxJobsPerMonth: 30,
  maxInvoicesPerMonth: null,
  tapToPayEnabled: false,
  customerTrackingEnabled: false,
  reviewRequestsEnabled: false,
  xeroSyncEnabled: false,
  teamMembersLimit: 1,
  callToJobEnabled: false,
  aiVoiceEnabled: false,
}

export const SOLO_ENTITLEMENTS: EntitlementsPayload = {
  ...FREE_ENTITLEMENTS,
  maxJobsPerMonth: null,
  tapToPayEnabled: true,
  customerTrackingEnabled: true,
  reviewRequestsEnabled: true,
  xeroSyncEnabled: true,
}
