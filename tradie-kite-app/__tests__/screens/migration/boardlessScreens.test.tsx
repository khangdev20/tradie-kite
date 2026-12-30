import React from 'react'
import { AccessibilityInfo, Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { Button, ThemeProvider } from '@tradiemate/ui-native'
import { SyncHealthScreen } from '../../../src/screens/settings/SyncHealthScreen'
import { ABNScreen } from '../../../src/screens/auth/ABNScreen'
import { IntegrationsScreen } from '../../../src/screens/integrations/IntegrationsScreen'
import { ProfileScreen } from '../../../src/screens/profile/ProfileScreen'
import { VoiceAgentScreen } from '../../../src/screens/voice-agent/VoiceAgentScreen'
import { QuickJobScreen } from '../../../src/screens/jobs/QuickJobScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../../src/services/apiService', () => ({
  __esModule: true,
  ApiError: class ApiError extends Error {},
  default: {
    get: jest.fn((url: string) => {
      if (url === '/billing/plans') {
        return Promise.resolve({
          success: true,
          data: {
            plans: [
              { code: 'FREE', displayName: 'Free', priceCents: 0, currency: 'AUD', billingInterval: 'MONTH', features: ['10 jobs/mo'] },
              { code: 'SOLO', displayName: 'Solo', priceCents: 1900, currency: 'AUD', billingInterval: 'MONTH', features: ['Unlimited jobs'] },
            ],
          },
        })
      }
      if (url === '/integrations/xero/status') {
        return Promise.resolve({ success: true, data: { isConnected: false } })
      }
      if (url === '/voice-agent/config') {
        return Promise.resolve({ success: true, data: { isEnabled: false, callScript: '', disclosureText: '' } })
      }
      if (url === '/onboarding/status') {
        return Promise.resolve({ success: true, data: { tradie: null } })
      }
      return Promise.resolve({ success: true, data: {} })
    }),
    post: jest.fn((url: string) => {
      if (url === '/onboarding/abn/validate') {
        return Promise.resolve({ success: true, data: { valid: true, entity_name: 'Test Plumbing Pty Ltd' } })
      }
      return Promise.resolve({ success: true, data: {} })
    }),
    put: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    delete: jest.fn(() => Promise.resolve({ success: true, data: {} })),
    patch: jest.fn(() => Promise.resolve({ success: true, data: {} })),
  },
}))

const mockStableQueue: any[] = []
const mockSyncQueue = jest.fn(async () => ({ success: true, syncedCount: 1 }))
const mockClearQueue = jest.fn()
let mockConnection = 'online'
jest.mock('../../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: mockStableQueue,
    addToQueue: jest.fn(),
    syncQueue: mockSyncQueue,
    clearQueue: mockClearQueue,
    clearAccountQueue: jest.fn(),
  }),
}))

jest.mock('../../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockConnection, isConnected: mockConnection !== 'offline' }),
}))

jest.mock('../../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    isLimitReached: () => false,
    getEntitlement: (key: string) => (key === 'maxJobsPerMonth' || key === 'maxInvoicesPerMonth' ? 10 : false),
    subscription: {
      planCode: 'SOLO',
      status: 'TRIALING',
      currentPeriodEnd: new Date().toISOString(),
      usage: { jobsCreated: 2, invoicesCreated: 1 },
    },
  }),
}))

jest.mock('../../../src/store/auth.store', () => {
  const useAuthStore: any = () => ({
    firstName: 'Dave',
    tradieId: 't1',
    logout: jest.fn(),
    isLoading: false,
    submitOnboardingProfile: jest.fn(() => Promise.resolve()),
  })
  useAuthStore.getState = () => ({ tradieId: 't1' })
  return { useAuthStore }
})

jest.mock('../../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

jest.mock('../../../src/components/shared/SyncIndicator', () => ({
  SyncIndicator: () => null,
}))

const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }

const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  live.push(r!)
  return r!
}

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}

const hasText = (r: Renderer, text: string) =>
  r.root.findAll((n) => String(n.type) === 'Text').some((n) => collectText(n.props.children).includes(text))

const schemes = ['light', 'dark'] as const

describe('board-less screens migrated to ui-native render in light and dark', () => {
  for (const scheme of schemes) {
    describe(scheme, () => {
      it('SyncHealth', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><SyncHealthScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Offline & sync')).toBe(true)
        expect(hasText(r, 'Connected')).toBe(true)
        expect(hasText(r, 'No changes waiting to upload')).toBe(true)
        expect(hasText(r, 'Sync now')).toBe(false)
        expect(hasText(r, 'Discard unsent changes')).toBe(false)
      })

      it('ABN', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><ABNScreen route={{ params: { tradeType: 'OTHER' } }} navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Activate Profile')).toBe(true)
        expect(hasText(r, 'First Name')).toBe(true)
        expect(hasText(r, 'Legal Agreements')).toBe(true)
      })

      it('Integrations', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><IntegrationsScreen /></ThemeProvider>,
        )
        expect(hasText(r, 'Integrations')).toBe(true)
        expect(hasText(r, 'Xero Accounting')).toBe(true)
        expect(hasText(r, 'Connect Xero')).toBe(true)
      })

      it('Profile', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><ProfileScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Account & Plan')).toBe(true)
        expect(hasText(r, 'Current Plan')).toBe(true)
        expect(hasText(r, 'Available plans')).toBe(true)
        expect(hasText(r, '2 / 10')).toBe(true)
        expect(hasText(r, '1 / 10')).toBe(true)
        expect(r.root.findAllByProps({ accessibilityLabel: 'Subscribe to Solo' })).toHaveLength(0)
        expect(r.root.findAllByProps({ accessibilityLabel: 'Subscribe to Free' })).toHaveLength(0)
      })

      it('VoiceAgent', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><VoiceAgentScreen /></ThemeProvider>,
        )
        expect(hasText(r, 'AI Voice Agent')).toBe(true)
        expect(hasText(r, 'Save settings')).toBe(true)
      })

      it('QuickJob', async () => {
        const r = await render(
          <ThemeProvider scheme={scheme}><QuickJobScreen navigation={navigation} /></ThemeProvider>,
        )
        expect(hasText(r, 'Quick Job')).toBe(true)
        expect(hasText(r, 'Customer Name')).toBe(true)
        expect(hasText(r, 'Add Quick Job')).toBe(true)
      })
    })
  }
})

describe('ABN field validation state and screen-reader announcement', () => {
  const findAbnInput = (r: Renderer) =>
    r.root
      .findAll((n) => String(n.type) === 'TextInput')
      .find((n) => n.props.accessibilityLabel === 'ABN (Australian Business Number)')!

  const type = async (r: Renderer, text: string) => {
    await act(async () => {
      findAbnInput(r).props.onChangeText(text)
    })
    // Flush the async ABR lookup + resulting state updates/effects.
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
  }

  it('shows the error border + text and announces when the ABN fails the checksum', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})
    const r = await render(
      <ThemeProvider scheme="light"><ABNScreen route={{ params: { tradeType: 'OTHER' } }} navigation={navigation} /></ThemeProvider>,
    )
    // 11 digits that fail the mod-89 checksum.
    await type(r, '12345678901')
    expect(hasText(r, "This ABN doesn't look right. Check the 11 digits.")).toBe(true)
    expect(announce).toHaveBeenCalledWith("This ABN doesn't look right. Check the 11 digits.")
    announce.mockRestore()
  })

  it('shows the success hint + announces when the ABN is valid', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})
    const r = await render(
      <ThemeProvider scheme="dark"><ABNScreen route={{ params: { tradeType: 'OTHER' } }} navigation={navigation} /></ThemeProvider>,
    )
    // Valid ATO sample ABN (passes the weighted mod-89 checksum).
    await type(r, '51824753556')
    expect(hasText(r, 'ABN looks valid.')).toBe(true)
    expect(announce).toHaveBeenCalledWith('ABN looks valid.')
    announce.mockRestore()
  })

  it('does not announce while the field is still incomplete', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})
    const r = await render(
      <ThemeProvider scheme="light"><ABNScreen route={{ params: { tradeType: 'OTHER' } }} navigation={navigation} /></ThemeProvider>,
    )
    await type(r, '5182')
    expect(announce).not.toHaveBeenCalled()
    announce.mockRestore()
  })
})

describe('Offline & sync queue', () => {
  const screen = () => render(
    <ThemeProvider scheme="light"><SyncHealthScreen navigation={navigation} /></ThemeProvider>,
  )
  const button = (r: Renderer, label: string) =>
    r.root.findAllByType(Button).find(b => b.props.label === label)!.props
  beforeEach(() => {
    mockStableQueue.push({ id: 'q1', action: 'CREATE_JOB', timestamp: new Date(2026, 11, 27, 9, 30).toISOString() })
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  })
  afterEach(() => {
    mockStableQueue.length = 0
    mockConnection = 'online'
    jest.restoreAllMocks()
    jest.clearAllMocks()
  })

  it('keeps connection independent from the queue and avoids sending offline', async () => {
    mockConnection = 'offline'
    const r = await screen()
    expect(hasText(r, "You're offline")).toBe(true)
    expect(hasText(r, '1 change waiting to upload')).toBe(true)
    expect(hasText(r, 'New job')).toBe(true)
    expect(hasText(r, '27 Dec')).toBe(true)
    expect(hasText(r, '9:30')).toBe(true)
    await button(r, 'Sync now').onPress()
    expect(mockSyncQueue).not.toHaveBeenCalled()
    expect(Alert.alert).toHaveBeenCalledWith('Offline', expect.any(String))
    mockStableQueue.length = 0
    const empty = await screen()
    expect(hasText(empty, "You're offline")).toBe(true)
    expect(hasText(empty, 'No changes waiting to upload')).toBe(true)
    expect(hasText(empty, 'backed up')).toBe(false)
  })

  it('shows where to review a notes conflict without exposing either version or retrying it', async () => {
    mockStableQueue.splice(0, 1, {
      id: 'change', action: 'UPDATE_NOTES', noteConflict: true, timestamp: new Date().toISOString(),
      payload: { jobId: 'job-1', notes: 'Private edit', baseNotes: 'Private original' },
    })
    const view = await screen()
    expect(hasText(view, 'Review both versions in Job Detail')).toBe(true)
    expect(hasText(view, 'Private')).toBe(false)
    expect(hasText(view, 'Sync now')).toBe(false)
  })

  it('directs a held cash payment to invoice review instead of retrying an invalid time', async () => {
    mockStableQueue.splice(0, 1, {
      id: 'cash', action: 'RECORD_CASH_PAYMENT', cashTimeReview: true, timestamp: 'invalid',
      payload: { invoiceId: 'invoice-1234' },
    })
    const view = await screen()
    expect(hasText(view, 'Review the cash payment time on the invoice')).toBe(true)
    expect(hasText(view, 'Invalid Date')).toBe(false)
    expect(hasText(view, 'Sync now')).toBe(false)
  })

  it('distinguishes queued work from paused retries without displaying private notes', async () => {
    const changes = [1, 5].map(retryCount => ({
      id: 'change-' + retryCount, action: 'UPDATE_NOTES', timestamp: new Date(2026, 11, 27, 9, 30).toISOString(),
      retryCount, payload: { jobId: 'job-' + retryCount, notes: 'Private note' },
    }))
    mockStableQueue.splice(0, 1, ...changes)
    const view = await screen()
    expect(hasText(view, '#job-1')).toBe(true)
    expect(hasText(view, '#job-5')).toBe(true)
    expect(hasText(view, 'Waiting to sync')).toBe(true)
    expect(hasText(view, 'Auto-retry paused')).toBe(true)
    expect(hasText(view, 'Private note')).toBe(false)
    await act(async () => { await button(view, 'Sync now').onPress() })
    expect(mockSyncQueue).toHaveBeenCalledWith(true)
  })

  it('allows retry after a failure and requires confirmation before discarding', async () => {
    mockSyncQueue.mockResolvedValueOnce({ success: false, syncedCount: 0 })
    const r = await screen()
    await act(async () => { await button(r, 'Sync now').onPress() })
    expect(mockSyncQueue).toHaveBeenCalledWith(true)
    expect(Alert.alert).toHaveBeenCalledWith('Sync failed', expect.any(String))
    expect(button(r, 'Sync now').disabled).toBe(false)
    button(r, 'Discard unsent changes').onPress()
    expect(mockClearQueue).not.toHaveBeenCalled()
    const actions = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2]
    expect(actions?.[0].style).toBe('cancel')
    actions?.[1].onPress?.()
    expect(mockClearQueue).toHaveBeenCalledTimes(1)
  })

  it('does not report a completed upload when the current profile synced zero changes', async () => {
    mockSyncQueue.mockResolvedValueOnce({ success: true, syncedCount: 0 })
    const r = await screen()
    await act(async () => { await button(r, 'Sync now').onPress() })
    expect(Alert.alert).toHaveBeenCalledWith('No changes synced', expect.any(String))
  })

  it('blocks sync and discard while an upload is in progress', async () => {
    mockConnection = 'syncing'
    const r = await screen()
    expect(button(r, 'Syncing…').disabled).toBe(true)
    expect(button(r, 'Discard unsent changes').disabled).toBe(true)
  })
})
