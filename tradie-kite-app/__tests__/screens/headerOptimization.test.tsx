import React from 'react'
import { Modal, ScrollView } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { CompactHeaderBar, NavHeader, Screen, SkeletonList, SkeletonStatStrip, ThemeProvider } from '@tradiemate/ui-native'
import { createI18nInstance } from '../../src/i18n'
import api from '../../src/services/apiService'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { AccountScreen } from '../../src/screens/profile/AccountScreen'
import { WebsiteScreen } from '../../src/screens/profile/WebsiteScreen'
import { ProfileScreen } from '../../src/screens/profile/ProfileScreen'
import { SuppliesScreen } from '../../src/screens/supplies/SuppliesScreen'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { QuickJobScreen } from '../../src/screens/jobs/QuickJobScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({
    queue: [],
    syncQueue: jest.fn(() => Promise.resolve({ success: true })),
    clearAccountQueue: jest.fn(),
  }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    subscription: { planCode: 'SOLO', status: 'ACTIVE', usage: { jobsCreated: 2, invoicesCreated: 1 } },
    hasEntitlement: () => true,
    isLimitReached: () => false,
    getEntitlement: () => 0,
  }),
}))
jest.mock('../../src/store/auth.store', () => {
  const state = {
    tradieId: 't1',
    firstName: 'Dave',
    logout: jest.fn(() => Promise.resolve()),
    refreshProfileContext: jest.fn(() => Promise.resolve()),
    profileContext: {
      account: { id: 't1', firstName: 'Dave', lastName: 'Plumber' },
      activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: 'owner', kind: 'personal' },
      profiles: [{ id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: 'owner', kind: 'personal' }],
    },
  }
  const hook: any = (selector?: (s: any) => any) => (selector ? selector(state) : state)
  hook.getState = () => state
  return { useAuthStore: hook }
})
jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: { getCurrentPosition: jest.fn() },
  getCurrentPosition: jest.fn(),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const i18n = createI18nInstance()
const live: Renderer[] = []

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

const makeNav = (overrides: Record<string, any> = {}) => {
  const listeners: Record<string, Array<() => void>> = {}
  const parent = {
    addListener: jest.fn((event: string, cb: () => void) => {
      listeners[event] = listeners[event] ?? []
      listeners[event].push(cb)
      return () => {
        listeners[event] = (listeners[event] ?? []).filter((fn) => fn !== cb)
      }
    }),
    emit: (event: string) => {
      ;(listeners[event] ?? []).forEach((fn) => fn())
    },
  }
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
    isFocused: () => true,
    addListener: jest.fn(() => () => {}),
    getParent: () => parent,
    parent,
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockApi.get.mockResolvedValue({ success: true, data: { jobs: [], invoices: [], notifications: [], documents: [], customers: [], plans: [] } })
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0059 header standardisation and scroll UX', () => {
  it('AccountScreen keeps Screen insetTop active on tab root, reveals CompactHeaderBar on scroll, and uses pinned NavHeader when pushed', async () => {
    const nav = makeNav()
    const tabRoot = await render(
      <AccountScreen navigation={nav as any} route={{ key: 'pm', name: 'ProfileMain' } as any} />,
    )
    const screenNode = tabRoot.root.findByType(Screen)
    expect(screenNode.props.header).toBeUndefined()
    expect(screenNode.props.insetTop).not.toBe(false)

    const compact = tabRoot.root.findByType(CompactHeaderBar)
    expect(compact.props.visible).toBe(false)

    const sv = tabRoot.root.findByType(ScrollView)
    act(() => {
      sv.props.onScroll?.({ nativeEvent: { contentOffset: { x: 0, y: 120 } } })
    })
    expect(tabRoot.root.findByType(CompactHeaderBar).props.visible).toBe(true)

    const pushed = await render(
      <AccountScreen navigation={nav as any} route={{ key: 'acc', name: 'Account' } as any} />,
    )
    const navHeader = pushed.root.findByType(NavHeader)
    expect(navHeader.props.title).toBe('Account')
    expect(navHeader.props.divider).toBe('onScroll')
  })

  it('WebsiteScreen uses a pinned NavHeader with Back to profile and scroll-aware divider', async () => {
    const nav = makeNav()
    const r = await render(<WebsiteScreen navigation={nav as any} route={{ key: 'web', name: 'Website' } as any} />)
    const navHeader = r.root.findByType(NavHeader)
    expect(navHeader.props.title).toBe('Your website')
    expect(r.root.findAllByProps({ children: 'Coming soon' }).length).toBeGreaterThan(0)
    expect(r.root.findAllByProps({ children: '$15 a month' }).length).toBeGreaterThan(0)
    expect(r.root.findAllByProps({ label: 'Set up my website' })).toHaveLength(0)
    expect(navHeader.props.leadingLabel).toBe('Back to profile')
    expect(navHeader.props.divider).toBe('onScroll')
    expect(navHeader.props.scrolled).toBe(false)

    act(() => {
      navHeader.props.onLeadingPress?.()
    })
    expect(nav.goBack).toHaveBeenCalledTimes(1)
  })

  it('ProfileScreen renders inside Screen with NavHeader and no duplicate legacy SafeAreaView', async () => {
    const nav = makeNav()
    const r = await render(<ProfileScreen navigation={nav as any} />)
    const navHeader = r.root.findByType(NavHeader)
    expect(navHeader.props.title).toBe('Account & Plan')
    expect(navHeader.props.leading).toBe('back')
    expect(r.root.findAll((n) => String(n.type) === 'RCTSafeAreaView')).toHaveLength(0)
  })

  it('DashboardScreen reveals CompactHeaderBar on scroll and subscribes to parent tabPress', async () => {
    const nav = makeNav()
    const r = await render(<DashboardScreen navigation={nav as any} />)
    expect(nav.parent.addListener).toHaveBeenCalledWith('tabPress', expect.any(Function))

    expect(r.root.findByType(CompactHeaderBar).props.visible).toBe(false)

    const sv = r.root.findByType(ScrollView)
    act(() => {
      sv.props.onScroll?.({ nativeEvent: { contentOffset: { x: 0, y: 100 } } })
    })
    expect(r.root.findByType(CompactHeaderBar).props.visible).toBe(true)
  })

  it('keeps the Today content stable as the compact header appears and recedes', async () => {
    mockApi.get.mockResolvedValue({
      success: true,
      data: { jobs_today: 0, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: null, jobs: [], notifications: [] },
    })
    const r = await render(<DashboardScreen navigation={makeNav()} />)
    const scroll = () => r.root.findByType(ScrollView)
    const content = scroll().props.children
    const offsets = [[5, false], [60, false], [61, true], [56, true], [54, false], [0, false]] as const
    for (const [y, visible] of offsets) {
      act(() => {
        scroll().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } })
      })
      expect(r.root.findByType(CompactHeaderBar).props.visible).toBe(visible)
      expect(scroll().props.children === content).toBe(true)
    }
  })

  it('SuppliesScreen keeps Refresh action visible and marks it disabled/busy while loading', async () => {
    const nav = makeNav()
    const r = await render(<SuppliesScreen navigation={nav as any} />)
    const navHeader = r.root.findByType(NavHeader)
    expect(navHeader.props.actionLabel).toBe('Refresh')
    expect(navHeader.props.actionDisabled).toBe(true)
    expect(navHeader.props.actionLoading).toBe(true)
  })

  it('InvoiceListScreen renders SkeletonStatStrip + SkeletonList while loading and offers View completed jobs when empty', async () => {
    const nav = makeNav()
    mockApi.get.mockReturnValueOnce(new Promise(() => {}))
    const loadingView = await render(<InvoiceListScreen navigation={nav as any} />)
    expect(loadingView.root.findAllByType(SkeletonStatStrip)).toHaveLength(1)
    expect(loadingView.root.findAllByType(SkeletonList)).toHaveLength(1)

    mockApi.get.mockResolvedValueOnce({ success: true, data: { invoices: [] } })
    const emptyView = await render(<InvoiceListScreen navigation={nav as any} />)
    const viewJobs = emptyView.root.find((n) => n.props.label === 'View completed jobs' && typeof n.props.onPress === 'function')
    act(() => {
      viewJobs.props.onPress()
    })
    expect(nav.navigate).toHaveBeenCalledWith('Jobs', { screen: 'JobList', initial: false, pop: true, params: { shortcut: 'completed', owner: expect.any(String) } })
  })

  it('QuickJobScreen starts with the client fields, then the quick schedule', async () => {
    const nav = makeNav()
    const r = await render(<QuickJobScreen navigation={nav as any} />)
    const allText = r.root
      .findAll((n) => String(n.type) === 'Text')
      .map((n) => String(n.props.children ?? ''))
      .join(' ')
    expect(allText).toMatch(/Client & location.*Customer Name.*Street Address.*Schedule/)
    expect(allText).not.toContain("Add today's first job")
  })

  it('ActionSheet fades its backdrop instead of sliding the modal curtain', async () => {
    const nav = makeNav()
    const r = await render(<DashboardScreen navigation={nav as any} />)
    const modal = r.root.findByType(Modal)
    expect(modal.props.animationType).toBe('fade')
  })

  it('DashboardScreen formats cents cleanly ($339.90), makes stats tappable, and reconciles active today jobs', async () => {
    const nav = makeNav()
    const nineToday = new Date()
    nineToday.setHours(9, 0, 0, 0)
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/tradies/dashboard') {
        return Promise.resolve({
          success: true,
          data: {
            jobs_today: 0,
            pending_invoices: 2,
            estimated_revenue_today_cents: 33990,
            next_job: null,
          },
        })
      }
      if (url.startsWith('/jobs')) {
        return Promise.resolve({
          success: true,
          data: {
            jobs: [
              {
                id: 'j-visit',
                title: 'Bathroom renovation site visit',
                address: '10 Bardon Esp, Bardon QLD 4065',
                suburb: 'Bardon',
                customerName: 'Tom Reilly',
                status: 'UPCOMING',
                scheduledAt: nineToday.toISOString(),
              },
            ],
          },
        })
      }
      return Promise.resolve({ success: true, data: { notifications: [] } })
    })

    const r = await render(<DashboardScreen navigation={nav as any} />)
    const allText = r.root
      .findAll((n) => String(n.type) === 'Text')
      .map((n) => String(n.props.children ?? ''))
      .join(' ')
    expect(allText).toContain('$339.90')
    expect(allText).toContain('Next job')
    expect(allText).toContain('Bathroom renovation site visit')

    const jobsStat = r.root.find((n) => n.props.accessibilityLabel === 'Jobs today, 0 of 1 done' && typeof n.props.onPress === 'function')
    const invoicesStat = r.root.find((n) => n.props.accessibilityLabel === 'Outstanding, Unavailable' && typeof n.props.onPress === 'function')
    const collectedStat = r.root.find((n) => n.props.accessibilityLabel === 'Collected today, $339.90 AUD' && typeof n.props.onPress === 'function')

    act(() => {
      jobsStat.props.onPress()
      invoicesStat.props.onPress()
      collectedStat.props.onPress()
    })
    expect(nav.navigate).toHaveBeenCalledWith('Jobs', { screen: 'JobList', initial: false, pop: true, params: { shortcut: 'today', owner: expect.any(String) } })
    expect(nav.navigate).toHaveBeenCalledWith('Invoices', { screen: 'InvoiceList', initial: false, pop: true, params: { shortcut: 'outstanding', owner: expect.any(String) } })
    expect(nav.navigate).toHaveBeenCalledWith('Profile', { screen: 'Earnings', initial: false })
  })
})
