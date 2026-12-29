import React from 'react'
import { AccessibilityInfo, Linking, useWindowDimensions } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Banner, StatusText, ThemeProvider, lightPalette, darkPalette } from '@tradiemate/ui-native'
import {
  ConnectAccountOnboarding,
  ConnectPayouts,
  loadConnectAndInitialize,
} from '@stripe/stripe-react-native'
import api from '../../src/services/apiService'
import { AppConfig } from '../../src/constants/config'
import {
  buildConnectAppearance,
  isConfiguredStripePublishableKey,
} from '../../src/services/stripeConnect'
import { PayoutSetupScreen, formatPayoutSchedule } from '../../src/screens/profile/PayoutSetupScreen'

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const mockLoadConnect = loadConnectAndInitialize as jest.Mock
const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme={scheme}>{node}</ThemeProvider>)
  })
  live.push(r!)
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}

const hasText = (r: Renderer, text: string) =>
  r.root
    .findAll((n) => String(n.type) === 'Text')
    .some((n) => collectText(n.props.children).includes(text))

const originalPublishableKey = AppConfig.stripePublishableKey

beforeEach(() => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  jest.clearAllMocks()
  AppConfig.stripePublishableKey = 'pk_test_1234567890abcdef'
})

afterEach(async () => {
  AppConfig.stripePublishableKey = originalPublishableKey
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0072: Built-in Stripe Connect embedded onboarding', () => {
  it('validates real publishable keys and maps Light & Dark appearance tokens', () => {
    expect(isConfiguredStripePublishableKey('')).toBe(false)
    expect(isConfiguredStripePublishableKey('pk_test_sample')).toBe(false)
    expect(isConfiguredStripePublishableKey('pk_test_51ABC123')).toBe(true)
    expect(isConfiguredStripePublishableKey('pk_live_51XYZ789')).toBe(true)

    const light = buildConnectAppearance(lightPalette)
    const dark = buildConnectAppearance(darkPalette)
    expect(light.variables?.colorPrimary).toBe(lightPalette.accent)
    expect(light.variables?.colorBackground).toBe(lightPalette.bg)
    expect(dark.variables?.colorPrimary).toBe(darkPalette.accent)
    expect(dark.variables?.colorBackground).toBe(darkPalette.bg)
  })

  it.each(['light', 'dark'] as const)(
    'opens native ConnectAccountOnboarding in-app, avoids browser redirect, and refreshes live status onExit (%s)',
    async (scheme) => {
      let statusCalls = 0
      mockApi.get.mockImplementation((url: string) => {
        if (url === '/onboarding/status') {
          return Promise.resolve({
            success: true,
            data: { tradie: { abn_verified: true, abn_verification_status: 'VERIFIED' } },
          })
        }
        if (url === '/earnings/connect-status') {
          statusCalls += 1
          return Promise.resolve({
            success: true,
            data:
              statusCalls === 1
                ? {
                    connected: true,
                    accountId: 'acct_1',
                    detailsSubmitted: false,
                    chargesEnabled: false,
                    payoutsEnabled: false,
                    identityStatus: 'in_review',
                    bankStatus: 'todo',
                    requirementsCurrentlyDue: ['external_account'],
                  }
                : {
                    connected: true,
                    accountId: 'acct_1',
                    detailsSubmitted: true,
                    chargesEnabled: true,
                    payoutsEnabled: true,
                    identityStatus: 'done',
                    bankStatus: 'done',
                    requirementsCurrentlyDue: [],
                  },
          })
        }
        return Promise.reject(new Error('unexpected'))
      })

      mockApi.post.mockResolvedValue({
        success: true,
        data: { clientSecret: 'accs_secret_live_in_app', accountId: 'acct_1' },
      })

      const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => {})

      const r = await render(
        <PayoutSetupScreen navigation={navigation as any} route={{} as any} />,
        scheme,
      )

      // Initial live status from GET /earnings/connect-status
      expect(r.root.findAllByType(StatusText).map((s) => s.props.label)).toEqual([
        'Done',
        'In review',
        'To do',
      ])

      const cta = r.root
        .findAll((n) => n.props?.accessibilityRole === 'button')
        .find((n) => collectText(n.props.children).includes('Continue with Stripe'))
      expect(cta?.props.accessibilityHint).toBe('Opens Stripe setup in app')

      await act(async () => {
        await cta?.props.onPress()
      })

      expect(mockApi.post).toHaveBeenCalledWith('/earnings/connect-session')
      expect(openURL).not.toHaveBeenCalled()
      expect(mockLoadConnect).toHaveBeenCalledTimes(1)

      // Native ConnectAccountOnboarding modal is mounted in-app
      const onboardingModal = r.root.findByType(ConnectAccountOnboarding)
      expect(onboardingModal.props.title).toBe('Get paid setup')

      // Verify fetchClientSecret returns the pre-fetched secret
      const initArgs = mockLoadConnect.mock.calls[0][0]
      expect(await initArgs.fetchClientSecret()).toBe('accs_secret_live_in_app')

      // Exit modal -> closes embedded view and refreshes live status to Done / Done
      await act(async () => {
        onboardingModal.props.onExit()
      })

      expect(r.root.findAllByType(ConnectAccountOnboarding)).toHaveLength(0)
      expect(announce).toHaveBeenCalledWith('Payout setup closed. Refreshing your status.')
      expect(r.root.findAllByType(StatusText).map((s) => s.props.label)).toEqual([
        'Done',
        'Done',
        'Done',
      ])
      expect(hasText(r, 'Manage Stripe payouts')).toBe(true)

      openURL.mockRestore()
      announce.mockRestore()
    },
  )

  it('shows browser fallback banner when ConnectAccountOnboarding emits onLoadError', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/onboarding/status') {
        return Promise.resolve({
          success: true,
          data: { tradie: { abn_verified: true, abn_verification_status: 'VERIFIED' } },
        })
      }
      if (url === '/earnings/connect-status') {
        return Promise.resolve({
          success: true,
          data: {
            connected: false,
            accountId: null,
            detailsSubmitted: false,
            chargesEnabled: false,
            payoutsEnabled: false,
            identityStatus: 'todo',
            bankStatus: 'todo',
            requirementsCurrentlyDue: [],
          },
        })
      }
      return Promise.reject(new Error('unexpected'))
    })

    mockApi.post.mockImplementation((url: string) => {
      if (url === '/earnings/connect-session') {
        return Promise.resolve({ success: true, data: { clientSecret: 'accs_secret_err' } })
      }
      if (url === '/earnings/connect-onboarding') {
        return Promise.resolve({ success: true, data: { url: 'https://connect.stripe.com/fallback' } })
      }
      return Promise.reject(new Error('unexpected'))
    })

    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const r = await render(<PayoutSetupScreen navigation={navigation as any} route={{} as any} />)

    const cta = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => collectText(n.props.children).includes('Continue with Stripe'))
    await act(async () => {
      await cta?.props.onPress()
    })

    const onboardingModal = r.root.findByType(ConnectAccountOnboarding)
    await act(async () => {
      onboardingModal.props.onLoadError({
        elementTagName: 'stripe-connect-account-onboarding',
        error: { type: 'api_connection_error', message: 'Key mismatch' },
      })
    })

    expect(r.root.findAllByType(ConnectAccountOnboarding)).toHaveLength(0)
    const banner = r.root.findByType(Banner)
    expect(banner.props.title).toBe('Key mismatch')
    expect(banner.props.trailingText).toBe('Open in browser')

    await act(async () => {
      await banner.props.onPress()
    })
    expect(mockApi.post).toHaveBeenCalledWith('/earnings/connect-onboarding')
    expect(openURL).toHaveBeenCalledWith('https://connect.stripe.com/fallback')

    openURL.mockRestore()
  })

  it('edits payout schedule in-app via ActionSheet + PATCH /earnings/payout-schedule and opens embedded ConnectPayouts modal (ADR-0073)', async () => {
    expect(formatPayoutSchedule(null)).toBe('Next business day')
    expect(formatPayoutSchedule({ interval: 'daily', weeklyAnchor: null, monthlyAnchor: null, delayDays: 2 })).toBe('Daily')
    expect(formatPayoutSchedule({ interval: 'weekly', weeklyAnchor: 'friday', monthlyAnchor: null, delayDays: 2 })).toBe('Weekly · Every Friday')
    expect(formatPayoutSchedule({ interval: 'monthly', weeklyAnchor: null, monthlyAnchor: 1, delayDays: 2 })).toBe('Monthly · Day 1')
    expect(formatPayoutSchedule({ interval: 'manual', weeklyAnchor: null, monthlyAnchor: null, delayDays: 2 })).toBe('Manual')

    const activeStatus = {
      connected: true,
      accountId: 'acct_active',
      detailsSubmitted: true,
      chargesEnabled: true,
      payoutsEnabled: true,
      identityStatus: 'done',
      bankStatus: 'done',
      requirementsCurrentlyDue: [],
      payoutSchedule: {
        interval: 'daily',
        weeklyAnchor: null,
        monthlyAnchor: null,
        delayDays: 2,
      },
    }

    mockApi.get.mockImplementation((url: string) => {
      if (url === '/onboarding/status') {
        return Promise.resolve({
          success: true,
          data: { tradie: { abn_verified: true, abn_verification_status: 'VERIFIED' } },
        })
      }
      if (url === '/earnings/connect-status') {
        return Promise.resolve({ success: true, data: activeStatus })
      }
      return Promise.reject(new Error('unexpected'))
    })

    mockApi.patch.mockResolvedValueOnce({
      success: true,
      data: {
        ...activeStatus,
        payoutSchedule: {
          interval: 'weekly',
          weeklyAnchor: 'friday',
          monthlyAnchor: null,
          delayDays: 2,
        },
      },
    })

    mockApi.post.mockResolvedValueOnce({
      success: true,
      data: { clientSecret: 'accs_secret_payouts_in_app', accountId: 'acct_active' },
    })

    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})

    const r = await render(
      <PayoutSetupScreen navigation={navigation as any} route={{} as any} />,
      'dark',
    )

    expect(hasText(r, 'Daily')).toBe(true)

    // 1. Open Schedule ActionSheet and pick Weekly · Every Friday
    const scheduleRow = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => String(n.props.accessibilityLabel || '').startsWith('Schedule,'))
    expect(scheduleRow).toBeDefined()

    await act(async () => {
      scheduleRow?.props.onPress()
    })

    const fridayOption = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => collectText(n.props.children).includes('Weekly · Every Friday'))
    expect(fridayOption).toBeDefined()

    await act(async () => {
      await fridayOption?.props.onPress()
    })

    expect(mockApi.patch).toHaveBeenCalledWith('/earnings/payout-schedule', {
      interval: 'weekly',
      weeklyAnchor: 'friday',
    })
    expect(hasText(r, 'Weekly · Every Friday')).toBe(true)
    expect(announce).toHaveBeenCalledWith('Payout schedule updated to Weekly · Every Friday.')

    // 2. Press Manage Stripe payouts -> opens embedded ConnectPayouts modal in-app (no Linking.openURL!)
    const manageBtn = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => collectText(n.props.children).includes('Manage Stripe payouts'))
    expect(manageBtn?.props.accessibilityHint).toBe('Opens Stripe payouts in app')

    await act(async () => {
      await manageBtn?.props.onPress()
    })

    expect(mockApi.post).toHaveBeenCalledWith('/earnings/connect-session', {
      component: 'payouts',
    })
    expect(openURL).not.toHaveBeenCalled()
    expect(r.root.findAllByType(ConnectPayouts)).toHaveLength(1)

    openURL.mockRestore()
    announce.mockRestore()
  })
})
