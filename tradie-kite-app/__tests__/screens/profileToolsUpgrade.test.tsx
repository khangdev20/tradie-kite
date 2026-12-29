import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Banner, Button, TextField, ThemeProvider, SkeletonCard, SkeletonList, NavHeader } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { IntegrationsScreen } from '../../src/screens/integrations/IntegrationsScreen'
import { VoiceAgentScreen } from '../../src/screens/voice-agent/VoiceAgentScreen'
import { HomeIndicatorSpace } from '../../src/components/shared/HomeIndicatorSpace'
import { TeamScreen } from '../../src/screens/team/TeamScreen'
import { SuppliesScreen } from '../../src/screens/supplies/SuppliesScreen'
import { ReviewsScreen } from '../../src/screens/reviews/ReviewsScreen'
import { ProfileScreen } from '../../src/screens/profile/ProfileScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}))

jest.mock('../../src/services/analytics', () => ({
  trackEvent: jest.fn(),
}))

let mockEntitlements: Record<string, any> = {
  xeroSyncEnabled: false,
  aiVoiceEnabled: false,
  maxJobsPerMonth: 10,
  maxInvoicesPerMonth: 5,
}

let mockSubscription: Record<string, unknown> | null = null
const mockRefresh = jest.fn()
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscription: mockSubscription,
    refresh: mockRefresh,
    getEntitlement: (key: string) => mockEntitlements[key],
  }),
}))

jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: () => ({
    logout: jest.fn(),
    tradieId: 't-1',
  }),
}))

const mockQueue: any[] = []
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: mockQueue,
    syncQueue: jest.fn(),
    clearAccountQueue: jest.fn(),
  }),
}))

jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ isConnected: true, status: 'online' }),
}))

jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: {
    getCurrentPosition: (success: (p: any) => void) =>
      success({ coords: { latitude: -27.4698, longitude: 153.0251 } }),
  },
}))

const mockApi = api as unknown as {
  get: jest.Mock
  post: jest.Mock
  put: jest.Mock
  patch: jest.Mock
  delete: jest.Mock
}

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
}

const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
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

beforeEach(() => {
  jest.clearAllMocks()
  mockSubscription = null
  mockEntitlements = {
    xeroSyncEnabled: false,
    aiVoiceEnabled: false,
    maxJobsPerMonth: 10,
    maxInvoicesPerMonth: 5,
  }
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0070 Profile Tools & Sub-screens upgrade (Batch 3)', () => {
  describe('IntegrationsScreen', () => {
    it('retries pending Xero work and waits for server confirmation', async () => {
      mockEntitlements.xeroSyncEnabled = true
      mockApi.get.mockResolvedValueOnce({ data: { isConnected: true, pending: 2, syncError: 'XERO_SYNC_FAILED' } })
      const r = await render(<IntegrationsScreen navigation={navigation} />)
      expect(hasText(r, 'Waiting to sync · 2')).toBe(true)
      mockApi.post.mockResolvedValueOnce({ data: { pending: 2 } })
      mockApi.get.mockResolvedValueOnce({ data: { isConnected: true, pending: 2 } })
      await act(async () => { await r.root.findByProps({ label: 'Retry sync' }).props.onPress() })
      expect(mockApi.post).toHaveBeenCalledWith('/integrations/xero/retry')
      expect(hasText(r, 'Retry sync')).toBe(false)
      expect(hasText(r, 'Last synced')).toBe(false)
      expect(hasText(r, 'Waiting to sync · 2')).toBe(true)
    })

    it('keeps a failed Xero check distinct from a disconnected account until retry succeeds', async () => {
      mockApi.get.mockRejectedValueOnce(new Error('Offline'))
      const r = await render(<IntegrationsScreen navigation={navigation} />)
      expect(hasText(r, 'Couldn’t check Xero status')).toBe(true)
      expect(hasText(r, 'Not connected')).toBe(false)
      expect(hasText(r, 'Connect Xero')).toBe(false)

      mockApi.get.mockResolvedValueOnce({ data: { isConnected: false } })
      await act(async () => { await r.root.findByType(Banner).props.onPress() })
      expect(hasText(r, 'Not connected')).toBe(true)
      expect(hasText(r, 'Connect Xero')).toBe(true)
      expect(hasText(r, 'Available on Solo')).toBe(true)
    })

    it('shows SkeletonCard while loading and renders connected Xero details with disconnect confirmation', async () => {
      mockApi.get.mockReturnValueOnce(new Promise(() => {}))
      const loadingView = await render(
        <ThemeProvider scheme="light">
          <IntegrationsScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(loadingView.root.findAllByType(SkeletonCard).length).toBeGreaterThan(0)
      expect(loadingView.root.findByType(NavHeader).props.divider).toBe('onScroll')

      mockEntitlements.xeroSyncEnabled = true
      mockApi.get.mockResolvedValueOnce({
        success: true,
        data: {
          isConnected: true,
          tenantName: 'Dave Plumbing Pty Ltd',
          lastSyncAt: '2026-12-20T05:00:00.000Z',
        },
      })
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      const connectedView = await render(
        <ThemeProvider scheme="dark">
          <IntegrationsScreen navigation={navigation} />
        </ThemeProvider>,
      )

      expect(hasText(connectedView, 'Xero Accounting')).toBe(true)
      expect(hasText(connectedView, 'Connected')).toBe(true)
      expect(hasText(connectedView, 'Dave Plumbing Pty Ltd')).toBe(true)

      const disconnectBtn = connectedView.root
        .findAll((n) => n.props?.accessibilityRole === 'button')
        .find((n) => collectText(n.props.children).includes('Disconnect Xero'))
      await act(async () => {
        disconnectBtn?.props.onPress()
      })
      expect(alertSpy).toHaveBeenCalledWith(
        'Disconnect Xero?',
        expect.any(String),
        expect.any(Array),
      )
      alertSpy.mockRestore()
    })
  })

  describe('VoiceAgentScreen', () => {
    it('protects the bottom edge while loading and when the save action is unavailable', async () => {
      const screen = (
        <ThemeProvider scheme="light">
          <VoiceAgentScreen navigation={navigation} />
        </ThemeProvider>
      )
      mockApi.get.mockReturnValueOnce(new Promise(() => {}))
      const loading = await render(screen)
      expect(loading.root.findAllByType(HomeIndicatorSpace)).toHaveLength(1)

      mockApi.get.mockRejectedValueOnce(new Error('Offline'))
      const failed = await render(screen)
      expect(hasText(failed, 'Try again')).toBe(true)
      expect(failed.root.findAllByType(HomeIndicatorSpace)).toHaveLength(1)
    })

    it.each(['light', 'dark'] as const)(
      'renders SwitchRow, TextField script/disclosure, upgrade banner, and pinned Save settings (%s)',
      async (scheme) => {
        mockApi.get.mockResolvedValueOnce({
          success: true,
          data: {
            isEnabled: true,
            callScript: 'Hi, Dave is on a job.',
            disclosureText: 'This call may be recorded.',
          },
        })
        const r = await render(
          <ThemeProvider scheme={scheme}>
            <VoiceAgentScreen navigation={navigation} />
          </ThemeProvider>,
        )

        expect(r.root.findByType(NavHeader).props.divider).toBe('onScroll')
        expect(hasText(r, 'AI Voice Agent')).toBe(true)
        expect(hasText(r, 'Team plan add-on')).toBe(true)
        expect(hasText(r, 'Enable voice agent')).toBe(true)
        expect(hasText(r, 'Call script')).toBe(true)
        expect(hasText(r, 'Recording disclosure (ACMA)')).toBe(true)
        expect(hasText(r, 'Save settings')).toBe(true)
        expect(r.root.findAllByType(HomeIndicatorSpace)).toHaveLength(0)
      },
    )
  })

  describe('TeamScreen', () => {
    it('keeps the member name, role, active state and phone number together for screen readers', async () => {
      mockApi.get.mockResolvedValueOnce({ data: { members: [{
        memberId: 'member-2', firstName: 'Sam', lastName: 'Wilson', tradeType: 'PLUMBER',
        role: 'ADMIN', phone: '0412345678', isActive: false,
      }] } })
      const r = await render(<TeamScreen navigation={navigation} />)
      const member = r.root.findByProps({ accessibilityLabel: 'Sam Wilson, Admin · Inactive, Plumber, 0412345678' })
      expect(member.props.accessible).toBe(true)
      expect(hasText(r, 'Admin · Inactive')).toBe(true)
      expect(hasText(r, '0412345678')).toBe(true)
    })

    it('shows SkeletonList while loading and inline EmptyState retry on load failure', async () => {
      mockApi.get.mockReturnValueOnce(new Promise(() => {}))
      const loadingView = await render(
        <ThemeProvider scheme="light">
          <TeamScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(loadingView.root.findAllByType(SkeletonList)).toHaveLength(1)

      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      mockApi.get.mockRejectedValueOnce(new Error('Network down'))
      const errorView = await render(
        <ThemeProvider scheme="dark">
          <TeamScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(hasText(errorView, 'Couldn’t load team')).toBe(true)
      expect(hasText(errorView, 'Try again')).toBe(true)
      expect(alertSpy).not.toHaveBeenCalled()
      alertSpy.mockRestore()
    })
  })

  describe('SuppliesScreen', () => {
    it('filters nearby suppliers with Trade only and Open now chips', async () => {
      mockApi.get.mockResolvedValueOnce({
        success: true,
        data: {
          suppliers: [
            {
              id: 's1',
              name: 'Reece Plumbing',
              address: '1 Pipe St',
              latitude: -27.47,
              longitude: 153.02,
              openNow: true,
              types: [],
              distanceMeters: 450,
              isTradeFocused: true,
            },
            {
              id: 's2',
              name: 'Corner Hardware',
              address: '99 Main Rd',
              latitude: -27.48,
              longitude: 153.03,
              openNow: false,
              types: [],
              distanceMeters: 1200,
              isTradeFocused: false,
            },
          ],
        },
      })

      const r = await render(
        <ThemeProvider scheme="light">
          <SuppliesScreen navigation={navigation} />
        </ThemeProvider>,
      )

      expect(hasText(r, 'Reece Plumbing')).toBe(true)
      expect(hasText(r, 'Corner Hardware')).toBe(true)

      const tradeChip = r.root
        .findAll((n) => n.props?.accessibilityRole === 'radio')
        .find((n) => n.props.accessibilityLabel === 'Trade only')
      await act(async () => {
        tradeChip?.props.onPress()
      })
      expect(hasText(r, 'Reece Plumbing')).toBe(true)
      expect(hasText(r, 'Corner Hardware')).toBe(false)

      const openChip = r.root
        .findAll((n) => n.props?.accessibilityRole === 'radio')
        .find((n) => n.props.accessibilityLabel === 'Open now')
      await act(async () => {
        openChip?.props.onPress()
      })
      expect(hasText(r, 'Reece Plumbing')).toBe(true)
      expect(hasText(r, 'Corner Hardware')).toBe(false)
    })
  })

  describe('ReviewsScreen & ProfileScreen', () => {
    it('expands a long review and opens Reply for just the selected review', async () => {
      mockApi.get.mockResolvedValueOnce({ data: { reviews: [
        { id: 'a', rating: 5, title: 'Great work', body: 'Good job. '.repeat(18), createdAt: '2026-12-26T11:30:00' },
        { id: 'b', rating: 4, title: 'Fast service', replyBody: 'Thanks!', createdAt: '2026-12-26T10:15:00' },
      ] } })
      const r = await render(<ThemeProvider scheme="light"><ReviewsScreen navigation={navigation} /></ThemeProvider>)
      const buttons = (label: string) => r.root.findAllByType(Button).filter(b => b.props.label === label)
      expect(hasText(r, '5/5')).toBe(true)
      expect(hasText(r, '11:30 AM')).toBe(true)
      expect(hasText(r, 'Thanks!')).toBe(true)
      expect(buttons('Reply')).toHaveLength(1)
      expect(buttons('Reply')[0].props.accessibilityLabel).toBe('Reply to Review, Great work')
      await act(async () => { buttons('Show more')[0].props.onPress() })
      expect(buttons('Show less')).toHaveLength(1)
      await act(async () => { buttons('Reply')[0].props.onPress() })
      await act(async () => { r.root.findByType(TextField).props.onChangeText('Glad to help') })
      mockApi.patch.mockResolvedValueOnce({ success: true })
      await act(async () => { await buttons('Send Reply')[0].props.onPress() })
      expect(mockApi.patch).toHaveBeenCalledWith('/reviews/a/reply', { responseText: 'Glad to help' })
      expect(hasText(r, 'Glad to help')).toBe(true)
      expect(buttons('Reply')).toHaveLength(0)
    })

    it('ReviewsScreen renders inline error retry on failure without blocking Alert', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      mockApi.get.mockRejectedValueOnce(new Error('Offline'))
      const r = await render(
        <ThemeProvider scheme="dark">
          <ReviewsScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(hasText(r, 'Couldn’t load reviews')).toBe(true)
      expect(hasText(r, 'Try again')).toBe(true)
      expect(alertSpy).not.toHaveBeenCalled()
      alertSpy.mockRestore()
    })

    it('lets a Free account resolve an unpaid subscription without subscribing twice', async () => {
      mockSubscription = { planCode: 'FREE', status: 'ACTIVE', usage: {}, canManageBilling: true }
      mockApi.get.mockResolvedValueOnce({ success: true, data: { plans: [
        { code: 'SOLO', priceCents: 1900, displayName: 'Solo', features: [], checkoutAvailable: true },
      ] } })
      const r = await render(<ThemeProvider scheme="light"><ProfileScreen navigation={navigation} /></ThemeProvider>)
      expect(hasText(r, 'Solo is inactive')).toBe(true)
      expect(hasText(r, 'Manage billing')).toBe(true)
      expect(hasText(r, 'Subscribe')).toBe(false)
      await act(async () => { await r.root.findByProps({ accessibilityLabel: 'Refresh plan' }).props.onPress() })
      expect(mockRefresh).toHaveBeenCalledTimes(1)
    })

    it('shows the date Solo switches to Free after cancellation', async () => {
      mockSubscription = {
        planCode: 'SOLO', status: 'ACTIVE', usage: {}, canManageBilling: true, cancelAtPeriodEnd: true,
        currentPeriodEnd: '2027-01-14T09:00:00Z',
      }
      mockApi.get.mockResolvedValueOnce({ success: true, data: { plans: [] } })
      const r = await render(<ThemeProvider scheme="dark"><ProfileScreen navigation={navigation} /></ThemeProvider>)
      expect(hasText(r, 'switches to Free on 14 January 2027')).toBe(true)
      expect(hasText(r, 'Manage billing')).toBe(true)
      expect(hasText(r, 'Period ends')).toBe(false)
    })

    it('ProfileScreen does not advertise a fictitious trial while subscription is unavailable', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { plans: [] } })
      const r = await render(
        <ThemeProvider scheme="light">
          <ProfileScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(hasText(r, 'Account & Plan')).toBe(true)
      expect(hasText(r, 'Solo Starter')).toBe(false)
      expect(hasText(r, 'Trialing')).toBe(false)
      expect(hasText(r, 'Retry loading plans')).toBe(true)
      expect(hasText(r, 'TRIALING')).toBe(false)
    })
  })
})
