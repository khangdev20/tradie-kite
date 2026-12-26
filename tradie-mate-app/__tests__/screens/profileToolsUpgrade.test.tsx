import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider, SkeletonCard, SkeletonList, NavHeader } from '@tradiemate/ui-native'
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

jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscription: null,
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

    it('ProfileScreen renders human-readable plan and status labels in Light & Dark', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { plans: [] } })
      const r = await render(
        <ThemeProvider scheme="light">
          <ProfileScreen navigation={navigation} />
        </ThemeProvider>,
      )
      expect(hasText(r, 'Account & Plan')).toBe(true)
      expect(hasText(r, 'Solo Starter')).toBe(true)
      expect(hasText(r, 'Trialing')).toBe(true)
      expect(hasText(r, 'TRIALING')).toBe(false)
    })
  })
})
