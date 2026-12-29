import type Stripe from 'stripe'
import { and, eq } from 'drizzle-orm'
import { stripe } from '../config/stripe'
import { db } from '../config/db'
import { paymentProviderAccounts } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { findStripeAccount } from './payment.service'

export type ConnectStepStatus = 'done' | 'in_review' | 'todo'
export type PayoutScheduleInterval = 'daily' | 'weekly' | 'monthly' | 'manual'
export type PayoutWeeklyAnchor = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday'
export type ConnectSessionComponent = 'onboarding' | 'payouts'

export interface StripePayoutScheduleSummary {
  interval: PayoutScheduleInterval
  weeklyAnchor: PayoutWeeklyAnchor | null
  monthlyAnchor: number | null
  delayDays: number | null
}

export interface UpdatePayoutScheduleInput {
  interval: PayoutScheduleInterval
  weeklyAnchor?: PayoutWeeklyAnchor
  monthlyAnchor?: number
}

export interface StripeConnectStatusSummary {
  connected: boolean
  accountId: string | null
  detailsSubmitted: boolean
  chargesEnabled: boolean
  payoutsEnabled: boolean
  identityStatus: ConnectStepStatus
  bankStatus: 'done' | 'todo'
  requirementsCurrentlyDue: string[]
  payoutSchedule: StripePayoutScheduleSummary | null
}

const VALID_INTERVALS = new Set<PayoutScheduleInterval>(['daily', 'weekly', 'monthly', 'manual'])
const VALID_WEEKLY_ANCHORS = new Set<PayoutWeeklyAnchor>([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
])

export function stripeAccountState(account: Stripe.Account) {
  const capabilities = []
  if (account.charges_enabled && account.capabilities?.card_payments === 'active') capabilities.push('card_payments')
  if (account.payouts_enabled && account.capabilities?.transfers === 'active') capabilities.push('transfers')
  return { status: capabilities.length ? 'active' : 'pending', capabilities, updatedAt: new Date() }
}

function isIdentityRequirement(field: string): boolean {
  return (
    field.includes('verification') ||
    field.startsWith('individual.') ||
    field.startsWith('person.') ||
    field.startsWith('representative.') ||
    field.startsWith('owners.')
  )
}

function isBankRequirement(field: string): boolean {
  return field === 'external_account' || field.startsWith('external_account.')
}

function extractPayoutSchedule(account: Stripe.Account): StripePayoutScheduleSummary | null {
  const raw = account.settings?.payouts?.schedule
  if (!raw || !VALID_INTERVALS.has(raw.interval as PayoutScheduleInterval)) return null

  const interval = raw.interval as PayoutScheduleInterval
  const weeklyAnchor =
    interval === 'weekly' && raw.weekly_anchor && VALID_WEEKLY_ANCHORS.has(raw.weekly_anchor as PayoutWeeklyAnchor)
      ? (raw.weekly_anchor as PayoutWeeklyAnchor)
      : null
  const monthlyAnchor =
    interval === 'monthly' && typeof raw.monthly_anchor === 'number'
      ? raw.monthly_anchor
      : null
  const delayDays = typeof raw.delay_days === 'number' ? raw.delay_days : null

  return {
    interval,
    weeklyAnchor,
    monthlyAnchor,
    delayDays,
  }
}

/** Derive clean UI statuses for Identity, Bank, and Payout Schedule from a live Stripe Connect account. */
export function deriveStripeConnectStatus(account: Stripe.Account | null): StripeConnectStatusSummary {
  if (!account) {
    return {
      connected: false,
      accountId: null,
      detailsSubmitted: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      identityStatus: 'todo',
      bankStatus: 'todo',
      requirementsCurrentlyDue: [],
      payoutSchedule: null,
    }
  }

  const currentlyDue = account.requirements?.currently_due ?? []
  const pendingVerification = account.requirements?.pending_verification ?? []
  const bankDue = currentlyDue.some(isBankRequirement)
  const hasExternalAccount = (account.external_accounts?.data?.length ?? 0) > 0
  const bankStatus: 'done' | 'todo' =
    account.payouts_enabled || (hasExternalAccount && !bankDue) ? 'done' : 'todo'

  const identityDue = currentlyDue.some(isIdentityRequirement)
  const identityPending = pendingVerification.length > 0
  let identityStatus: ConnectStepStatus = 'todo'
  if (account.details_submitted && !identityDue && !identityPending) {
    identityStatus = 'done'
  } else if (identityPending) {
    identityStatus = 'in_review'
  }

  return {
    connected: true,
    accountId: account.id,
    detailsSubmitted: Boolean(account.details_submitted),
    chargesEnabled: Boolean(account.charges_enabled),
    payoutsEnabled: Boolean(account.payouts_enabled),
    identityStatus,
    bankStatus,
    requirementsCurrentlyDue: currentlyDue,
    payoutSchedule: extractPayoutSchedule(account),
  }
}

export async function connectOrganisationStripe(orgId: string, email: string | null) {
  const existing = await findStripeAccount(orgId)
  if (existing) {
    const account = await stripe.accounts.retrieve(existing.externalAccountId)
    if ('deleted' in account && account.deleted) {
      throw new AppError('The connected Stripe account was deleted.', 409, 'STRIPE_CONNECT_NOT_READY')
    }
    await db.update(paymentProviderAccounts).set(stripeAccountState(account))
      .where(and(eq(paymentProviderAccounts.id, existing.id), eq(paymentProviderAccounts.orgId, orgId)))
    return account
  }

  const account = await stripe.accounts.create({
    type: 'express',
    country: 'AU',
    email: email || undefined,
    capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
  }, { idempotencyKey: `connect-organisation:${orgId}` })

  await db.insert(paymentProviderAccounts).values({
    orgId, provider: 'stripe', externalAccountId: account.id, isDefault: true, ...stripeAccountState(account),
  }).onConflictDoNothing({ target: [paymentProviderAccounts.provider, paymentProviderAccounts.externalAccountId] })
  return account
}

export async function getOrganisationStripeStatus(orgId: string): Promise<StripeConnectStatusSummary> {
  const existing = await findStripeAccount(orgId)
  if (!existing) return deriveStripeConnectStatus(null)

  const account = await stripe.accounts.retrieve(existing.externalAccountId)
  if ('deleted' in account && account.deleted) {
    return deriveStripeConnectStatus(null)
  }
  await db.update(paymentProviderAccounts).set(stripeAccountState(account))
    .where(and(eq(paymentProviderAccounts.id, existing.id), eq(paymentProviderAccounts.orgId, orgId)))
  return deriveStripeConnectStatus(account)
}

export async function createOrganisationStripeAccountSession(
  orgId: string,
  email: string | null,
  component: ConnectSessionComponent = 'onboarding',
) {
  const account = await connectOrganisationStripe(orgId, email)
  const components: Stripe.AccountSessionCreateParams.Components =
    component === 'payouts'
      ? {
          payouts: {
            enabled: true,
            features: {
              edit_payout_schedule: true,
              external_account_collection: true,
              instant_payouts: true,
              standard_payouts: true,
            },
          },
        }
      : {
          account_onboarding: {
            enabled: true,
          },
        }

  const session = await stripe.accountSessions.create({
    account: account.id,
    components,
  })

  return {
    clientSecret: session.client_secret,
    accountId: account.id,
    expiresAt: session.expires_at,
    detailsSubmitted: Boolean(account.details_submitted),
    chargesEnabled: Boolean(account.charges_enabled),
    payoutsEnabled: Boolean(account.payouts_enabled),
  }
}

export async function updateOrganisationPayoutSchedule(
  orgId: string,
  input: UpdatePayoutScheduleInput,
): Promise<StripeConnectStatusSummary> {
  const existing = await findStripeAccount(orgId)
  if (!existing) {
    throw new AppError('Connect your Stripe account before changing your payout schedule.', 409, 'STRIPE_CONNECT_NOT_READY')
  }

  const schedule: Stripe.AccountUpdateParams.Settings.Payouts.Schedule = {
    interval: input.interval,
    ...(input.interval === 'weekly' ? { weekly_anchor: input.weeklyAnchor ?? 'friday' } : {}),
    ...(input.interval === 'monthly' ? { monthly_anchor: input.monthlyAnchor ?? 1 } : {}),
  }

  const updated = await stripe.accounts.update(existing.externalAccountId, {
    settings: {
      payouts: {
        schedule,
      },
    },
  })

  await db.update(paymentProviderAccounts).set(stripeAccountState(updated))
    .where(and(eq(paymentProviderAccounts.id, existing.id), eq(paymentProviderAccounts.orgId, orgId)))

  return deriveStripeConnectStatus(updated)
}
