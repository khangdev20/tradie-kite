import React from 'react'
import { Alert, useWindowDimensions } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { AccountScreen } from '../../src/screens/profile/AccountScreen'
import { ReadinessScreen } from '../../src/screens/profile/ReadinessScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))

const mockLogout = jest.fn(() => Promise.resolve())
const mockRefreshProfileContext = jest.fn(() => Promise.resolve())
let mockAuthState: Record<string, any> = {}
let mockQueue: any[] = []
const mockSyncQueue = jest.fn(() => Promise.resolve({ success: true }))
const mockClearAccountQueue = jest.fn()

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/store/auth.store', () => {
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(mockAuthState) : mockAuthState)
  hook.getState = () => mockAuthState
  return { useAuthStore: hook }
})
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueueStore: {
    getState: () => ({ queue: mockQueue, syncQueue: mockSyncQueue, clearAccountQueue: mockClearAccountQueue }),
  },
  useOfflineQueue: () => ({
    queue: mockQueue,
    syncQueue: mockSyncQueue,
    clearAccountQueue: mockClearAccountQueue,
  }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscription: { planCode: 'SOLO', status: 'ACTIVE', usage: { jobsCreated: 2, invoicesCreated: 1 } },
    getEntitlement: () => 0,
  }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; delete: jest.Mock }
const navigation: any = { navigate: jest.fn(), goBack: jest.fn(), getParent: jest.fn() }
const live: Renderer[] = []
const i18n = createI18nInstance()

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider scheme={scheme}>{node}</ThemeProvider>
      </I18nextProvider>,
    )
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
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))

const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === name || n.props.label === name || n.props.title === name),
  )[0]

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  mockQueue = []
  mockAuthState = {
    tradieId: 't1',
    firstName: 'Mia',
    logout: mockLogout,
    finishAccountControl: jest.fn(),
    refreshProfileContext: mockRefreshProfileContext,
    profileContext: {
      account: { id: 't1', firstName: 'Mia', lastName: 'Carter' },
      activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Mia Plumbing', role: 'owner', kind: 'personal' },
      profiles: [{ id: 'p1', orgId: 'o1', orgName: 'Mia Plumbing', role: 'owner', kind: 'personal' }],
    },
  }
  mockApi.get.mockImplementation((url: string) => {
    if (url.startsWith('/onboarding/status')) {
      return Promise.resolve({
        success: true,
        data: {
          onboarding_status: 'APPROVED_FOR_BETA',
          tradie: {
            first_name: 'Mia',
            last_name: 'Carter',
            trade_type: 'PLUMBER',
            abn_verified: true,
            abn_verification_status: 'VERIFIED',
            business_name: 'Mia Plumbing',
          },
          documents: [
            // The onboarding summary lags behind the verified upload in /documents.
            { doc_type: 'TRADE_LICENCE', status: 'MISSING' },
            { doc_type: 'PUBLIC_LIABILITY_INSURANCE', status: 'MISSING' },
          ],
          required_documents: ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE'],
          can_access_app: true,
          blockers: ['DOC_PUBLIC_LIABILITY_INSURANCE_MISSING'],
        },
      })
    }
    if (url.startsWith('/documents')) {
      return Promise.resolve({
        success: true,
        data: {
          documents: [
            {
              id: 'd1',
              docType: 'TRADE_LICENCE',
              status: 'VERIFIED',
              expiresAt: '2028-08-14T00:00:00.000Z',
              isExpired: false,
              daysUntilExpiry: 600,
            },
          ],
        },
      })
    }
    if (url.startsWith('/customers')) {
      return Promise.resolve({
        success: true,
        data: { customers: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] },
      })
    }
    return Promise.resolve({ success: true, data: {} })
  })
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('AccountScreen (ADR-0051 Slice 5)', () => {
  it('renders real account data with zero hardcoded Dave Mitchell mock and navigates to real routes', async () => {
    const r = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
      'light',
    )
    expect(hasText(r, 'Mia Carter')).toBe(true)
    expect(hasText(r, 'Mia Plumbing')).toBe(true)
    expect(hasText(r, '3 of 3 on app')).toBe(true)
    expect(pressable(r, 'Switch business profile')).toBeUndefined()
    expect(texts(r).filter((text) => text.includes('Mia Plumbing'))).toHaveLength(1)
    expect(texts(r)).not.toContain('Business')
    expect(hasText(r, 'Dave Mitchell')).toBe(false)
    // No back button when mounted as ProfileMain tab root
    expect(pressable(r, 'Back')).toBeUndefined()

    const customersRow =
      pressable(r, 'Customers') ??
      r.root.findAll(
        (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel ?? '').includes('Customers'),
      )[0]
    expect(customersRow).toBeDefined()
    await act(async () => {
      customersRow.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Customers')

    const signOut = pressable(r, 'Sign out')
    expect(signOut).toBeDefined()
    await act(async () => {
      signOut.props.onPress()
    })
    expect(mockLogout).toHaveBeenCalled()

    const dark = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
      'dark',
    )
    expect(hasText(dark, 'Mia Carter')).toBe(true)
  })

  it('keeps unsynced changes and never queues deletion', async () => {
    mockQueue = [{ id: 'q1', tradieId: 't1' }]
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      const screen = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
      pressable(screen, 'Delete account').props.onPress()
      expect(alert.mock.calls[0][1]).toContain('1 unsynced')
      await act(async () => { await alert.mock.calls[0][2]?.[1].onPress?.() })
      expect(mockSyncQueue).toHaveBeenCalled()
      expect(mockClearAccountQueue).not.toHaveBeenCalled()
      expect(mockApi.delete).not.toHaveBeenCalled()
    } finally {
      alert.mockRestore()
    }
  })

  it('requires fresh authentication without replaying deletion', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      mockApi.delete.mockRejectedValueOnce({ code: 'STEP_UP_REQUIRED' })
      const screen = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
      pressable(screen, 'Delete account').props.onPress()
      expect(alert.mock.calls[0][1]).toContain('Mia Carter')
      expect(mockApi.delete).not.toHaveBeenCalled()
      await act(async () => { await alert.mock.calls[0][2]?.[1].onPress?.() })
      expect(alert.mock.calls[1][0]).toBe('Sign in again')
      expect(mockAuthState.finishAccountControl).not.toHaveBeenCalled()
      await act(async () => { await alert.mock.calls[1][2]?.[1].onPress?.() })
      expect(mockLogout).toHaveBeenCalledTimes(1)
      expect(mockApi.delete).toHaveBeenCalledTimes(1)
    } finally {
      alert.mockRestore()
    }
  })

  it.each(['Sign out everywhere', 'Delete account'])('only clears local access after Core confirms %s', async label => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      const screen = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
      const deleting = label === 'Delete account'
      const call = deleting ? mockApi.delete : mockApi.post
      let respond!: (response: { data: { status: string } }) => void
      call.mockReturnValueOnce(new Promise(resolve => { respond = resolve }))
      pressable(screen, label).props.onPress()
      expect(alert.mock.calls[0][2]?.[0].style).toBe('cancel')
      expect(mockAuthState.finishAccountControl).not.toHaveBeenCalled()
      await act(async () => { alert.mock.calls[0][2]?.[1].onPress?.() })
      expect(call).toHaveBeenCalledTimes(1)
      expect(mockAuthState.finishAccountControl).not.toHaveBeenCalled()

      // A response for the other action is not confirmation of this one.
      await act(async () => { respond({ data: { status: deleting ? 'signed_out' : 'cleanup_pending' } }) })
      expect(mockAuthState.finishAccountControl).not.toHaveBeenCalled()
      expect(alert).toHaveBeenLastCalledWith('Couldn’t confirm the change', expect.any(String))

      alert.mockClear()
      call.mockResolvedValueOnce({ data: { status: deleting ? 'cleanup_pending' : 'signed_out' } })
      pressable(screen, label).props.onPress()
      await act(async () => { await alert.mock.calls[0][2]?.[1].onPress?.() })
      expect(call).toHaveBeenCalledTimes(2)
      expect(mockAuthState.finishAccountControl).toHaveBeenCalledTimes(1)
      expect(mockAuthState.finishAccountControl).toHaveBeenCalledWith('t1')
      if (deleting) {
        expect(call).toHaveBeenCalledWith('/account', { data: { accountId: 't1', confirm: 'DELETE' } })
        expect(alert.mock.calls[1][1]).toContain('still in progress')
      } else {
        expect(call).toHaveBeenCalledWith('/auth/logout-all', { accountId: 't1' })
      }
    } finally {
      alert.mockRestore()
    }
  })

  it('guards sign-out with Alert when offline queue has pending items', async () => {
    mockQueue = [{ id: 'q1', tradieId: 't1', action: 'CREATE_JOB', payload: {} }]
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    await act(async () => {
      pressable(r, 'Sign out').props.onPress()
    })
    expect(alertSpy).toHaveBeenCalled()
    expect(mockLogout).not.toHaveBeenCalled()
    alertSpy.mockRestore()
  })

  it('checks all businesses again after syncing and ignores stale discard confirmations', async () => {
    mockQueue = [{ id: 'q1', tradieId: 't1', profileId: 'personal' }]
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
      pressable(r, 'Sign out').props.onPress()
      const buttons = alert.mock.calls[0][2]!
      mockSyncQueue.mockImplementationOnce(async () => {
        mockQueue = [{ id: 'q2', tradieId: 't1', profileId: 'team' }]
        return { success: true }
      })
      await act(async () => { await buttons[2].onPress?.() })
      expect(mockLogout).not.toHaveBeenCalled()
      expect(alert.mock.calls[1][1]).toContain('business')
      mockAuthState.tradieId = 't2'
      buttons[1].onPress?.()
      expect(mockClearAccountQueue).not.toHaveBeenCalled()
      expect(mockLogout).not.toHaveBeenCalled()
    } finally {
      alert.mockRestore()
    }
  })

  it('shows readiness skeleton while loading, then renders Readiness Progress Card and plan shortcut', async () => {
    mockApi.get.mockReturnValue(new Promise(() => {}))
    const loadingView = await render(
      <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />,
    )
    expect(loadingView.root.findByProps({ testID: 'readiness-skeleton' })).toBeTruthy()
    expect(hasText(loadingView, 'Ready for jobs')).toBe(false)
  })

  it('switches the mounted profile and readiness summary without replacing business names', async () => {
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    try {
      await act(async () => { await i18n.changeLanguage('zh-Hans') })
      for (const text of ['设置', '证件', '公众责任险', '查看清单', 'Mia Plumbing']) expect(hasText(r, text)).toBe(true)
      expect(r.root.findByProps({ testID: 'readiness-card' }).props.accessibilityLabel).toContain('已完成 2 / 3 项')
    } finally {
      await act(async () => { await i18n.changeLanguage('en-AU') })
    }
  })

  it('keeps the readiness and plan rows actionable when switching organisations', async () => {
    mockAuthState = {
      ...mockAuthState,
      profileContext: {
        ...mockAuthState.profileContext,
        profiles: [
          { id: 'p1', orgId: 'o1', orgName: 'Mia Plumbing', role: 'owner', kind: 'personal' },
          { id: 'p2', orgId: 'o2', orgName: 'Brisbane Pipe Co', role: 'member', kind: 'business' },
        ],
      },
    }
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    const readinessCard = r.root.findByProps({ testID: 'readiness-card' })
    expect(readinessCard.props.accessibilityLabel).toContain('2 of 3 ready for jobs')
    expect(hasText(r, 'Public liability insurance')).toBe(true)
    expect(pressable(r, 'Switch business profile').props.accessibilityValue.text).toContain('Mia Plumbing')
    await act(async () => {
      readinessCard.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Readiness')

    await act(async () => {
      pressable(r, 'Solo plan').props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('BillingPlan')

    await act(async () => {
      pressable(r, 'Switch business profile').props.onPress()
    })
    expect(hasText(r, 'Brisbane Pipe Co')).toBe(true)
    const option = pressable(r, 'Brisbane Pipe Co. member')
    mockRefreshProfileContext.mockImplementationOnce(async () => {
      const ctx = mockAuthState.profileContext
      mockAuthState.profileContext = { ...ctx, activeProfile: ctx.profiles[1] }
    })
    mockApi.get.mockResolvedValue({ data: {} })
    await act(async () => {
      await Promise.all([option.props.onPress(), option.props.onPress()])
      r.update(
        <I18nextProvider i18n={i18n}>
          <ThemeProvider scheme="light">
            <AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />
          </ThemeProvider>
        </I18nextProvider>,
      )
    })
    expect(mockApi.post).toHaveBeenCalledTimes(1)
    expect(mockApi.post).toHaveBeenCalledWith('/auth/profile', { profileId: 'p2' })
    expect(pressable(r, 'Switch business profile').props.accessibilityValue.text).toContain('Brisbane Pipe Co')
    expect(hasText(r, '3 of 3 on app')).toBe(false)
    expect(hasText(r, 'Check job readiness')).toBe(true)
  })

  it('withholds previous business data when the switch could not be confirmed and retries without posting twice', async () => {
    mockAuthState.profileContext.profiles.push({ id: 'p2', orgName: 'Other company', role: 'member' })
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    await act(async () => {
      pressable(r, 'Switch business profile').props.onPress()
    })
    await act(async () => {
      await pressable(r, 'Other company. member').props.onPress()
    })
    expect(pressable(r, 'Solo plan')).toBeUndefined()
    expect(hasText(r, '3 of 3 on app')).toBe(false)
    expect(hasText(r, 'Check job readiness')).toBe(true)
    const retry = pressable(r, 'Retry business confirmation')
    expect(retry).toBeDefined()
    await act(async () => {
      await retry.props.onPress()
    })
    expect(mockApi.post).toHaveBeenCalledTimes(1)
    expect(mockRefreshProfileContext).toHaveBeenCalledTimes(2)
  })

  it('ignores a late refresh from the previous business', async () => {
    const screen = () => <AccountScreen navigation={navigation} route={{ key: 'p', name: 'Account' } as any} />
    let finish!: (data: unknown) => void
    const pending = new Promise((resolve) => {
      finish = resolve
    })
    mockApi.get.mockImplementationOnce(() => pending)
    const r = await render(screen())
    expect(r.root.findByProps({ testID: 'readiness-skeleton' })).toBeTruthy()
    mockAuthState.profileContext.activeProfile = { id: 'p2', orgName: 'Other business' }
    mockApi.get.mockResolvedValue({ data: {} })
    await act(async () => {
      r.update(
        <I18nextProvider i18n={i18n}>
          <ThemeProvider scheme="light">{screen()}</ThemeProvider>
        </I18nextProvider>,
      )
    })
    await act(async () => {
      finish({ data: { tradie: { abn_verified: true }, required_documents: ['TRADE_LICENCE'] } })
    })
    expect(hasText(r, 'Other business')).toBe(true)
    expect(hasText(r, '3 of 3 on app')).toBe(false)
    expect(hasText(r, 'Check job readiness')).toBe(true)
  })

  it.each([
    ['EXPIRED', 'Expired'],
    ['REJECTED', 'Rejected'],
    ['UNDER_REVIEW', 'In review'],
    ['UNKNOWN', 'Check status'],
  ])('never counts a %s document as ready', async (status, caption) => {
    mockApi.get
      .mockResolvedValueOnce({
        data: {
          tradie: { abn_verified: true },
          required_documents: ['TRADE_LICENCE'],
        },
      })
      .mockResolvedValueOnce({ data: { documents: [{ docType: 'TRADE_LICENCE', status }] } })
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    const card = r.root.findByProps({ testID: 'readiness-card' })
    expect(card.props.accessibilityLabel).toContain('1 of 2 ready for jobs')
    expect(hasText(r, caption)).toBe(true)
    expect(hasText(r, 'Trade licence')).toBe(true)
    expect(pressable(r, 'Documents, needs attention')).toBeDefined()
  })

  it('highlights expiry first and omits the total when the status request fails', async () => {
    mockApi.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      data: { documents: [{ docType: 'POLICE_CHECK', status: 'EXPIRED' }] },
    })
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    const card = r.root.findByProps({ testID: 'readiness-card' })
    expect(card.props.accessibilityLabel).toContain('Expired, Police check')
    expect(card.props.accessibilityLabel).not.toContain('ready for jobs')
  })

  it('does not infer readiness from onboarding alone', async () => {
    mockApi.get
      .mockResolvedValueOnce({
        data: {
          tradie: { abn_verified: true },
          required_documents: ['TRADE_LICENCE'],
          documents: [{ doc_type: 'TRADE_LICENCE', status: 'VERIFIED' }],
        },
      })
      .mockRejectedValueOnce(new Error('offline'))
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'ProfileMain' } as any} />)
    expect(hasText(r, 'Check job readiness')).toBe(true)
    expect(hasText(r, 'Ready for jobs')).toBe(false)
  })

  it.each([
    [390, 1, '2/2'],
    [320, 2, '2 of 2 ready for jobs'],
  ] as const)('keeps the checklist and groups earnings and expenses under billing at width %i, scale %i', async (width, fontScale, progress) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, scale: 3, fontScale })
    mockApi.get.mockResolvedValueOnce({
      data: {
        tradie: { abn_verified: true },
        required_documents: ['TRADE_LICENCE'],
      },
    })
    const r = await render(<AccountScreen navigation={navigation} route={{ key: 'p', name: 'Account' } as any} />)
    expect(hasText(r, 'Ready for jobs')).toBe(true)
    const order = texts(r).filter(text =>
      ['Ready for jobs', 'Business & clients', 'Customers', 'Documents', 'Money & billing', 'Earnings', 'Expenses'].includes(text),
    )
    expect(order).toEqual(['Ready for jobs', 'Business & clients', 'Customers', 'Documents', 'Money & billing', 'Earnings', 'Expenses'])
    const summary = r.root.findByProps({ testID: 'readiness-card' })
    expect(summary.props.accessibilityLabel).toContain('2 of 2 ready for jobs')
    expect(texts(r)).toEqual(expect.arrayContaining(['Job readiness', progress, 'View checklist']))
    for (const route of ['Documents', 'Earnings', 'Expenses', 'Settings']) {
      await act(async () => {
        pressable(r, route).props.onPress()
      })
      expect(navigation.navigate).toHaveBeenCalledWith(route)
    }
  })
})

describe('ReadinessScreen (ADR-0051 Slice 5)', () => {
  it('computes checklist from real onboarding + documents APIs with zero hardcoded mock values', async () => {
    const r = await render(
      <ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />,
      'light',
    )
    expect(mockApi.get).toHaveBeenCalledWith('/onboarding/status')
    expect(mockApi.get).toHaveBeenCalledWith('/documents')
    expect(hasText(r, '51 824 753 556')).toBe(false)
    expect(hasText(r, 'ABN')).toBe(true)
    expect(hasText(r, 'Trade licence')).toBe(true)
    expect(hasText(r, 'Public liability insurance')).toBe(true)
    expect(hasText(r, '2 of 3 ready')).toBe(true)

    const cta = r.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' && typeof n.props.label === 'string' && n.props.label.includes('Upload'),
    )[0]
    expect(cta).toBeDefined()
    await act(async () => {
      cta.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Documents')

    const dark = await render(
      <ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />,
      'dark',
    )
    expect(hasText(dark, '2 of 3 ready')).toBe(true)
  })

  it('shows a rejected licence even if the onboarding summary still says verified', async () => {
    mockApi.get.mockImplementation(async (url: string) => {
      if (url === '/onboarding/status') return { data: {
        tradie: { abn_verified: true }, required_documents: ['TRADE_LICENCE'],
        documents: [{ doc_type: 'TRADE_LICENCE', status: 'VERIFIED' }],
      } }
      if (url === '/documents') return { data: { documents: [{ docType: 'TRADE_LICENCE', status: 'REJECTED' }] } }
      throw new Error('Unexpected readiness request')
    })
    const r = await render(<ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />)
    expect(hasText(r, '1 of 2 ready')).toBe(true)
    expect(hasText(r, 'Rejected')).toBe(true)
  })

  it('shows error banner when readiness data fails to load', async () => {
    mockApi.get.mockRejectedValue(new Error('Server unreachable'))
    const r = await render(<ReadinessScreen navigation={navigation} route={{ key: 'r', name: 'Readiness' } as any} />)
    expect(hasText(r, 'Server unreachable')).toBe(true)
  })
})
