import { describe, it, expect, vi, beforeEach } from 'vitest'
import type Stripe from 'stripe'

const mockAccountsCreate = vi.fn()
const mockAccountsRetrieve = vi.fn()
const mockAccountsUpdate = vi.fn()
const mockAccountSessionsCreate = vi.fn()
const mockFindStripeAccount = vi.fn()
const mockDbUpdate = vi.fn()
const mockDbInsert = vi.fn()

vi.mock('../../src/config/stripe', () => ({
  stripe: {
    accounts: {
      create: (...args: any[]) => mockAccountsCreate(...args),
      retrieve: (...args: any[]) => mockAccountsRetrieve(...args),
      update: (...args: any[]) => mockAccountsUpdate(...args),
    },
    accountSessions: {
      create: (...args: any[]) => mockAccountSessionsCreate(...args),
    },
  },
}))

vi.mock('../../src/services/payment.service', () => ({
  findStripeAccount: (...args: any[]) => mockFindStripeAccount(...args),
}))

vi.mock('../../src/config/db', () => ({
  db: {
    update: () => ({
      set: () => ({
        where: (...args: any[]) => mockDbUpdate(...args),
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoNothing: (...args: any[]) => mockDbInsert(...args),
      }),
    }),
  },
}))

import {
  deriveStripeConnectStatus,
  getOrganisationStripeStatus,
  createOrganisationStripeAccountSession,
  updateOrganisationPayoutSchedule,
} from '../../src/services/stripe-account.service'

describe('ADR-0072: Stripe Connect embedded onboarding service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDbUpdate.mockResolvedValue(undefined)
    mockDbInsert.mockResolvedValue(undefined)
  })

  it('returns unconnected todo statuses when no account exists', () => {
    expect(deriveStripeConnectStatus(null)).toEqual({
      connected: false,
      accountId: null,
      detailsSubmitted: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      identityStatus: 'todo',
      bankStatus: 'todo',
      requirementsCurrentlyDue: [],
      payoutSchedule: null,
    })
  })

  it('derives in_review identity and todo bank when verification is pending and bank is missing', () => {
    const account = {
      id: 'acct_123',
      details_submitted: true,
      charges_enabled: false,
      payouts_enabled: false,
      requirements: {
        currently_due: ['external_account'],
        pending_verification: ['individual.verification.document'],
      },
      external_accounts: { data: [] },
    } as unknown as Stripe.Account

    const status = deriveStripeConnectStatus(account)
    expect(status.connected).toBe(true)
    expect(status.identityStatus).toBe('in_review')
    expect(status.bankStatus).toBe('todo')
    expect(status.requirementsCurrentlyDue).toEqual(['external_account'])
  })

  it('derives done for both identity and bank when fully verified and payouts enabled', () => {
    const account = {
      id: 'acct_ready',
      details_submitted: true,
      charges_enabled: true,
      payouts_enabled: true,
      requirements: {
        currently_due: [],
        pending_verification: [],
      },
      external_accounts: { data: [{ id: 'ba_1' }] },
    } as unknown as Stripe.Account

    const status = deriveStripeConnectStatus(account)
    expect(status.identityStatus).toBe('done')
    expect(status.bankStatus).toBe('done')
    expect(status.chargesEnabled).toBe(true)
    expect(status.payoutsEnabled).toBe(true)
  })

  it('getOrganisationStripeStatus returns unconnected when org has no provider row', async () => {
    mockFindStripeAccount.mockResolvedValueOnce(null)
    const status = await getOrganisationStripeStatus('org-1')
    expect(status.connected).toBe(false)
    expect(mockAccountsRetrieve).not.toHaveBeenCalled()
  })

  it('createOrganisationStripeAccountSession creates an AccountSession with account_onboarding enabled', async () => {
    mockFindStripeAccount.mockResolvedValueOnce({
      id: 'ppa-1',
      externalAccountId: 'acct_existing',
    })
    mockAccountsRetrieve.mockResolvedValueOnce({
      id: 'acct_existing',
      details_submitted: false,
      charges_enabled: false,
      payouts_enabled: false,
      capabilities: {},
    })
    mockAccountSessionsCreate.mockResolvedValueOnce({
      client_secret: 'accs_secret_test_123',
      expires_at: 1799000000,
    })

    const session = await createOrganisationStripeAccountSession('org-1', 'khang@example.com')

    expect(mockAccountSessionsCreate).toHaveBeenCalledWith({
      account: 'acct_existing',
      components: {
        account_onboarding: {
          enabled: true,
        },
      },
    })
    expect(session).toEqual({
      clientSecret: 'accs_secret_test_123',
      accountId: 'acct_existing',
      expiresAt: 1799000000,
      detailsSubmitted: false,
      chargesEnabled: false,
      payoutsEnabled: false,
    })
  })

  it('createOrganisationStripeAccountSession enables payouts component with schedule & instant payouts features (ADR-0073)', async () => {
    mockFindStripeAccount.mockResolvedValueOnce({
      id: 'ppa-1',
      externalAccountId: 'acct_active',
    })
    mockAccountsRetrieve.mockResolvedValueOnce({
      id: 'acct_active',
      details_submitted: true,
      charges_enabled: true,
      payouts_enabled: true,
      capabilities: { card_payments: 'active', transfers: 'active' },
    })
    mockAccountSessionsCreate.mockResolvedValueOnce({
      client_secret: 'accs_secret_payouts_123',
      expires_at: 1799000000,
    })

    const session = await createOrganisationStripeAccountSession('org-1', 'khang@example.com', 'payouts')

    expect(mockAccountSessionsCreate).toHaveBeenCalledWith({
      account: 'acct_active',
      components: {
        payouts: {
          enabled: true,
          features: {
            edit_payout_schedule: true,
            external_account_collection: true,
            instant_payouts: true,
            standard_payouts: true,
          },
        },
      },
    })
    expect(session.clientSecret).toBe('accs_secret_payouts_123')
  })

  it('updateOrganisationPayoutSchedule updates Stripe account payout schedule and returns derived summary (ADR-0073)', async () => {
    mockFindStripeAccount.mockResolvedValueOnce({
      id: 'ppa-1',
      externalAccountId: 'acct_active',
    })
    mockAccountsUpdate.mockResolvedValueOnce({
      id: 'acct_active',
      details_submitted: true,
      charges_enabled: true,
      payouts_enabled: true,
      requirements: { currently_due: [], pending_verification: [] },
      external_accounts: { data: [{ id: 'ba_1' }] },
      settings: {
        payouts: {
          schedule: {
            interval: 'weekly',
            weekly_anchor: 'friday',
            delay_days: 2,
          },
        },
      },
    })

    const updated = await updateOrganisationPayoutSchedule('org-1', {
      interval: 'weekly',
      weeklyAnchor: 'friday',
    })

    expect(mockAccountsUpdate).toHaveBeenCalledWith('acct_active', {
      settings: {
        payouts: {
          schedule: {
            interval: 'weekly',
            weekly_anchor: 'friday',
          },
        },
      },
    })
    expect(updated.payoutSchedule).toEqual({
      interval: 'weekly',
      weeklyAnchor: 'friday',
      monthlyAnchor: null,
      delayDays: 2,
    })
  })
})
