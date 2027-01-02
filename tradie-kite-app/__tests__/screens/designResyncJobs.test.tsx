// ADR-0057 — Today, Jobs, Job detail, New job and Inbox follow their boards again.
import React from 'react'
import { ActivityFilters } from '../../src/components/shared/ActivityFilters'
import { SearchField } from '@tradiemate/ui-native'
import { I18nextProvider } from 'react-i18next'
import { createI18nInstance } from '../../src/i18n'
import { usePreventRemove } from '@react-navigation/native'
import { Alert, Linking, RefreshControl, Share } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format } from 'date-fns'
import { ScreenFooter, SlideAction, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { getCurrentPosition } from '../../src/services/location'
import { PaymentScreen } from '../../src/screens/invoices/PaymentScreen'
import { SignatureScreen } from '../../src/screens/invoices/SignatureScreen'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { getLocalJobs } from '../../src/offline/repositories/jobRepository'
import * as snapshots from '../../src/offline/snapshots'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'
import { JobListScreen, isDashboardJob, jobDayLabel, jobSubtitle, jobSuburb } from '../../src/screens/jobs/JobListScreen'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'
import { QuickJobScreen } from '../../src/screens/jobs/QuickJobScreen'
import { NewJobScreen } from '../../src/screens/jobs/NewJobScreen'
import { NotificationsScreen, notificationTarget } from '../../src/screens/notifications/NotificationsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/stripeTerminal', () => ({ terminalSdk: null }))
jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
// A stable array: screens reload when the queue changes identity.
const mockQueue: any[] = []
const mockEnqueue = jest.fn(() => true)
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: mockEnqueue }),
}))
let mockOnline = true
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: mockOnline ? 'online' : 'offline', isConnected: mockOnline }),
}))
jest.mock('../../src/hooks/useEntitlements', () => ({ useEntitlements: () => ({ isLimitReached: () => false, hasEntitlement: () => false }) }))
let mockOwner = 'first'
let mockTripProfile = false
jest.mock('../../src/store/auth.store', () => ({ useAuthStore: Object.assign((select?: (s: any) => unknown) => {
  const state = { firstName: 'Dave', tradieId: mockOwner, ...(mockTripProfile && {
    profileContextCurrent: true, profileContext: { activeProfile: { id: 'trip-profile' } },
  }) }
  return select ? select(state) : state
}, { getState: () => ({
  tradieId: mockOwner, profileContextCurrent: true,
  profileContext: { account: { id: mockOwner }, activeProfile: { id: 'p', orgId: 'org' } },
}) }) }))
jest.mock('../../src/services/location', () => ({
  startTracking: jest.fn(() => Promise.resolve()),
  stopTracking: jest.fn(() => Promise.resolve()),
  getCurrentPosition: jest.fn(() => Promise.reject(new Error('no gps in tests'))),
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('../../src/components/maps/TradieMapView', () => ({ TradieMapView: () => null }))
jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; patch: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })

function serve(routes: Record<string, unknown>) {
  const all: Record<string, unknown> = { '/customers': { customers: [] }, '/jobs': { jobs: [] }, '/notifications': { notifications: [] }, ...routes }
  mockApi.get.mockImplementation((url: string) => {
    const key = url.split('?')[0]
    return body(key in all ? all[key] : {})
  })
}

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
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))
const pressable = (r: Renderer, name: string) =>
  r.root.findAll(
    (n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === name || n.props.label === name),
  )[0]
const press = async (r: Renderer, name: string) => {
  const target = pressable(r, name)
  expect(target).toBeDefined()
  await act(async () => {
    await target.props.onPress()
  })
}

/** Today at hh:mm, or `days` from today. */
const at = (hour: number, minute = 0, days = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, minute, 0, 0)
  return d
}

beforeEach(() => {
  mockOnline = true
  mockOwner = 'first'
  mockTripProfile = false
  jest.spyOn(snapshots, 'snapshotOwner').mockImplementation(() => mockTripProfile ? 'snapshot:first:org:trip-profile:' : undefined)
  jest.clearAllMocks()
  serve({})
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
  jest.mocked(snapshots.snapshotOwner).mockRestore?.()
})

describe('customer links after reopening a job', () => {
  it('does not queue or share a customer link while offline', async () => {
    mockOnline = false
    serve({ '/jobs/j1': { id: 'j1', title: 'Repair pump', status: 'COMMUTING' } })
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      const screen = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      await press(screen, 'Share tracking link')
      expect(alert).toHaveBeenCalledWith('Connect to share', expect.any(String))
      expect(mockApi.post).not.toHaveBeenCalledWith('/jobs/j1/customer-link', expect.anything())
      expect(mockEnqueue).not.toHaveBeenCalled()
    } finally {
      alert.mockRestore()
    }
  })

  it.each([
    ['COMMUTING', 'Share tracking link', 'track'],
    ['INVOICED', 'Share review link', 'review'],
  ])('issues a fresh link only on explicit share for %s', async (status, label, purpose) => {
    serve({ '/jobs/j1': { id: 'j1', title: 'Repair pump', address: '1 Test St', status,
      invoice: purpose === 'review' ? { id: 'i1', invoiceNumber: 'INV-0001', status: 'PAID' } : null } })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction })
    try {
      const screen = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
      expect(mockApi.post).not.toHaveBeenCalledWith('/jobs/j1/customer-link', expect.anything())
      mockApi.post.mockImplementationOnce(() => body({ url: 'https://example.test/#fresh' }))
      if (purpose === 'review') {
        expect(pressable(screen, 'Generate invoice')).toBeUndefined()
        await press(screen, 'View paid invoice')
        expect(navigation.navigate).toHaveBeenCalledWith('Invoices', expect.objectContaining({
          screen: 'InvoiceDetail', params: { invoice: expect.objectContaining({ id: 'i1', status: 'PAID' }) },
        }))
      }
      await press(screen, label)
      expect(mockApi.post).toHaveBeenCalledWith('/jobs/j1/customer-link', { purpose })
      expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('#fresh') })
    } finally {
      share.mockRestore()
    }
  })
})

describe('row helpers', () => {
  it('uses the API suburb, else the part of the address after the street', () => {
    expect(jobSuburb({ suburb: 'Bondi', address: '1 Pipe St, Coogee NSW 2034' })).toBe('Bondi')
    expect(jobSuburb({ address: '14 Cleveland St, Paddington QLD 4064' })).toBe('Paddington')
    expect(jobSuburb({ address: '45 Bunnings Rd, Fortitude Valley QLD' })).toBe('Fortitude Valley')
    expect(jobSuburb({ address: '3 Lane St, New Farm, QLD 4005, Australia' })).toBe('New Farm')
    expect(jobSuburb({ address: '14 Cleveland St' })).toBeNull()
  })

  it('writes the row subtitle as "Suburb · Customer"', () => {
    expect(jobSubtitle({ address: '14 Cleveland St, Paddington QLD 4064', customerName: 'Sarah K.' })).toBe('Paddington · Sarah K.')
    expect(jobSubtitle({ address: '14 Cleveland St', customerName: 'Sarah K.' })).toBe('Sarah K.')
  })

  it('labels days as the board does', () => {
    expect(jobDayLabel(at(9))).toBe(`Today · ${format(at(9), 'EEE d MMM')}`)
    expect(jobDayLabel(at(9, 0, 1))).toBe(`Tomorrow · ${format(at(9, 0, 1), 'EEE d MMM')}`)
    expect(jobDayLabel(at(9, 0, 2))).toBe(format(at(9, 0, 2), 'EEE d MMM'))
  })
})

describe('Jobs follows Jobs.dc.html', () => {
  const soon = new Date(Date.now() + 40 * 60 * 1000 + 30 * 1000)
  const sameDay = soon.getDate() === new Date().getDate()

  it('merges the second page without duplicating jobs or losing unscheduled requests', async () => {
    const first = { id: 'a', title: 'Second visit', status: 'UPCOMING', scheduledAt: at(14).toISOString() }
    const request = { id: 'b', title: 'New appointment', status: 'UPCOMING', scheduledAt: null,
      source: 'CUSTOMER_BOOKING', enquiryId: 'request-1' }
    mockApi.get.mockResolvedValueOnce({ success: true, data: { jobs: [first], meta: { nextCursor: 'next' } } })
      .mockResolvedValueOnce({ success: true, data: { jobs: [first, request], meta: { nextCursor: null } } })
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(hasText(r, request.title)).toBe(true)
    expect(hasText(r, 'Accepted')).toBe(true)
    expect(texts(r).filter(text => text === first.title)).toHaveLength(1)
  })

  it('groups by day, sorts by time and marks the soonest job as next', async () => {
    serve({
      '/jobs': {
        jobs: [
          // API order is newest-created first, not by time.
          { id: 'c', title: 'Gutter clean', address: '2 Rd, Bronte NSW', customerName: 'Kim L.', status: 'UPCOMING', scheduledAt: at(15, 0, 2).toISOString(), estimatedDurationMin: 60 },
          { id: 'b', title: 'Switchboard check', address: '9 St, Coogee NSW', customerName: 'Dan P.', status: 'UPCOMING', scheduledAt: at(9, 0, 1).toISOString(), estimatedDurationMin: 60 },
          { id: 'a', title: 'Blocked drain, Kitchen', address: '14 Cleveland St, Paddington QLD 4064', customerName: 'Sarah K.', status: 'UPCOMING', scheduledAt: soon.toISOString(), estimatedDurationMin: 60 },
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    const order = texts(r).filter((t) => ['Blocked drain, Kitchen', 'Switchboard check', 'Gutter clean'].includes(t))
    expect(order).toEqual(['Blocked drain, Kitchen', 'Switchboard check', 'Gutter clean'])
    expect(hasText(r, 'Paddington · Sarah K.')).toBe(true)
    expect(hasText(r, 'Confirmed')).toBe(true)
    expect(hasText(r, 'Upcoming · ')).toBe(false)
    expect(texts(r)).toContain(jobDayLabel(at(9, 0, 1)))
    expect(texts(r)).not.toContain('1 job')
    if (sameDay) {
      expect(texts(r)).toContain(jobDayLabel(soon))
      expect(texts(r)).toContain('Next, in 40 min')
    }
    // A long title must reflow in the full-width row, even with large text.
    const title = r.root.findAll((n) => String(n.type) === 'Text' && collectText(n.props.children) === 'Blocked drain, Kitchen')[0]
    expect(title.props.numberOfLines).toBeUndefined()
  })

  it('shows finished work newest first on Done', async () => {
    serve({
      '/jobs': {
        jobs: [
          { id: 'old', title: 'Older', status: 'COMPLETED', scheduledAt: at(9, 0, -5).toISOString() },
          { id: 'new', title: 'Newer', status: 'COMPLETED', scheduledAt: at(9, 0, -1).toISOString() },
        ],
      },
    })
    const r = await render(<JobListScreen navigation={navigation} />)
    const { SegmentedControl } = require('@tradiemate/ui-native')
    await act(async () => {
      r.root.findByType(SegmentedControl).props.onChange('done')
    })
    expect(texts(r).filter((t) => t === 'Older' || t === 'Newer')).toEqual(['Newer', 'Older'])
    expect(texts(r)).toContain('Done')
  })
})

describe('Today follows Main.dc.html', () => {
  const nextJob = {
    id: 'n1',
    title: 'Blocked drain, Kitchen',
    address: '14 Cleveland St, Paddington',
    status: 'UPCOMING',
    scheduledAt: at(23, 0).toISOString(),
    estimatedDurationMin: 60,
    customerName: 'Sarah Kowalski',
    customerPhone: '0412345678',
  }
  const serveToday = () =>
    serve({
      '/tradies/dashboard': { jobs_today: 3, pending_invoices: 2, outstanding_cents: 53598, estimated_revenue_today_cents: 124000, next_job: nextJob },
      '/jobs': {
        jobs: [
          nextJob,
          { id: 'l1', title: 'Hot water swap', address: '1 Beach Rd, Bondi NSW 2026', customerName: 'Mark T.', status: 'UPCOMING', scheduledAt: at(23, 30).toISOString() },
        ],
      },
    })

  it('uses the board labels for the dashboard figures', async () => {
    serveToday()
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toEqual(expect.arrayContaining([
      'Outstanding', '$535.98', 'Collected today', '$1,240', 'Jobs today', '0 of 2 done',
    ]))
    expect(texts(r)).toContain(format(new Date(), 'EEEE d MMMM'))
    expect(texts(r)).toContain('Online')
  })

  it('keeps long outstanding amounts and zero collections distinct in the Today shortcuts', async () => {
    serve({
      '/tradies/dashboard': {
        jobs_today: 0,
        pending_invoices: 1,
        outstanding_cents: 1234567899,
        estimated_revenue_today_cents: 0,
        next_job: null,
      },
      '/jobs': { jobs: [] },
      '/notifications': { notifications: [] },
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toEqual(expect.arrayContaining(['$12,345,678.99', '$0']))
    await press(r, 'Outstanding, $12,345,678.99 AUD')
    expect(navigation.navigate).toHaveBeenCalledWith('Invoices', { screen: 'InvoiceList', initial: false, pop: true, params: { shortcut: 'outstanding', owner: expect.any(String) } })
    await press(r, 'Collected today, $0 AUD')
    expect(navigation.navigate).toHaveBeenCalledWith('Profile', { screen: 'Earnings', initial: false })
  })

  it('shows the next booking without a made-up travel time', async () => {
    serveToday()
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(texts(r)).toContain('Next job')
    expect(texts(r)).toContain('11:00 PM')
    expect(texts(r)).toContain('14 Cleveland St, Paddington')
    expect(texts(r)).toContain('Sarah Kowalski · 1 hr job')
    expect(hasText(r, 'min away')).toBe(false)
    expect(hasText(r, 'Upcoming')).toBe(false)
    // ADR-0067: Later today cards show explicit StatusText ("Confirmed") instead of a colour-only dot.
    expect(hasText(r, 'Confirmed')).toBe(true)

    const openURL = jest.spyOn(Linking, 'openURL').mockImplementation(() => Promise.resolve())
    await press(r, 'Navigate')
    expect(openURL).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent('14 Cleveland St, Paddington')))
    await press(r, 'Call Sarah Kowalski')
    expect(openURL).toHaveBeenCalledWith('tel:0412345678')
    expect(pressable(r, 'Message Sarah Kowalski')).toBeDefined()
    openURL.mockRestore()
  })

  it('hides the sample travel time in release builds', async () => {
    const g = global as any
    const dev = g.__DEV__
    g.__DEV__ = false
    try {
      serveToday()
      const r = await render(<DashboardScreen navigation={navigation} />)
      expect(texts(r)).toContain('Sarah Kowalski · 1 hr job')
      expect(hasText(r, 'min away')).toBe(false)
    } finally {
      g.__DEV__ = dev
    }
  })

  it('lists later jobs with a 12 hour time, "Suburb · Customer" and no status', async () => {
    // The 11:30 PM fixture becomes past work if the suite runs late at night.
    // Leave React's act() queue on real timers, including during cleanup on Node 22.
    jest.useFakeTimers({ now: at(10, 0), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'] })
    try {
      serveToday()
      const r = await render(<DashboardScreen navigation={navigation} />)
      expect(texts(r)).toContain('Later today')
      expect(texts(r)).toContain('11:30 PM')
      expect(texts(r)).toContain('Bondi · Mark T.')
    } finally {
      jest.useRealTimers()
    }
  })
})

describe('Job detail copy', () => {
  it('reserves the measured slider area for completion and restores iOS back gestures afterwards', async () => {
    mockTripProfile = true
    serve({ '/jobs/j1': { id: 'j1', title: 'Tap', version: 1, status: 'IN_PROGRESS' } })
    const setOptions = jest.fn()
    const r = await render(
      <JobDetailScreen navigation={{ ...navigation, setOptions }} route={{ params: { jobId: 'j1' } }} />,
    )
    const footer = r.root.findByType(ScreenFooter)
    await act(async () => footer.parent!.props.onLayout({ nativeEvent: { layout: { y: 690 } } }))
    expect(setOptions).toHaveBeenLastCalledWith({ gestureResponseDistance: { bottom: 690 } })
    mockApi.patch.mockImplementationOnce(() => body({ status: 'COMPLETED' }))
    await act(async () => { await r.root.findByType(SlideAction).props.onComplete() })
    expect(setOptions).toHaveBeenLastCalledWith({ gestureResponseDistance: undefined })
  })

  it('does not request GPS to book a quote or preview a route without a destination', async () => {
    const job = { id: 'q1', title: 'Tap', status: 'UPCOMING', source: 'WEBSITE', address: '1 Test St',
      canTrack: true, version: 1 }
    jest.mocked(getCurrentPosition).mockClear()
    serve({ '/jobs/q1': job })
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'q1' } }} />)
    expect(hasText(r, 'Accepted')).toBe(true)
    expect(r.root.findAllByType(SlideAction)).toHaveLength(0)
    serve({ '/jobs/q2': { ...job, id: 'q2', scheduledAt: new Date().toISOString() } })
    const confirmed = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'q2' } }} />)
    expect(hasText(confirmed, 'Confirmed')).toBe(true)
    expect(getCurrentPosition).not.toHaveBeenCalled()
  })

  it('asks for an agreed appointment before starting an accepted customer request', async () => {
    mockTripProfile = true
    const job = { id: 'r1', title: 'Replace tap', source: 'CUSTOMER_BOOKING', enquiryId: 'e1',
      suburb: 'Bardon', address: 'Bardon', status: 'UPCOMING', version: 2 }
    serve({ '/jobs/r1': job })
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'r1' } }} />)
    expect(hasText(r, 'Accepted')).toBe(true)
    expect(r.root.findAllByType(SlideAction)).toHaveLength(0)
    await press(r, 'Save appointment')
    expect(mockApi.patch).not.toHaveBeenCalled()
    const address = '14 Hill St, Bardon'
    const field = r.root.find(n => n.props.label === 'Street address and suburb' && typeof n.props.onChangeText === 'function')
    await act(async () => { field.props.onChangeText(address) })
    mockApi.patch.mockImplementationOnce((_url, details) => {
      serve({ '/jobs/r1': { ...job, ...details, version: 3 } })
      return body({ ...job, ...details })
    })
    await press(r, 'Save appointment')
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/r1/schedule', expect.objectContaining({
      address, expectedVersion: 2, estimatedDurationMin: 60, scheduledAt: expect.any(String),
      appointmentTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }), { headers: { 'X-Expected-Profile-Id': 'trip-profile' } })
    expect(hasText(r, 'Confirmed')).toBe(true)
    expect(r.root.findByType(SlideAction).props.label).toBe('Slide to start job')
  })

  it('starts a Free job on site without asking for location or sharing a link', async () => {
    mockTripProfile = true
    serve({ '/jobs/j1': { id: 'j1', title: 'Fix tap', address: '1 Pipe St', version: 3, canTrack: false, status: 'UPCOMING' } })
    mockApi.patch.mockImplementationOnce(() => body({ status: 'IN_PROGRESS' }))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    const slide = r.root.findByType(SlideAction)
    expect(slide.props.label).toBe('Slide to start job')
    await act(async () => { await slide.props.onComplete() })
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/j1/status', { status: 'IN_PROGRESS', expectedVersion: 3 },
      { headers: { 'X-Expected-Profile-Id': 'trip-profile', 'Idempotency-Key': expect.stringMatching(/^job:/) } })
    expect(mockApi.post).not.toHaveBeenCalled()
    expect(r.root.findByType(SlideAction).props.label).toBe('Slide to complete job')
  })

  it.each([
    ['UPCOMING', 'Slide to start commute'],
    ['COMMUTING', 'Slide to arrive and start job'],
    ['IN_PROGRESS', 'Slide to complete job'],
  ])('%s reads "%s"', async (status, label) => {
    serve({ '/jobs/j1': { id: 'j1', title: 'Fix tap', address: '1 Pipe St', canTrack: true, status, scheduledAt: new Date().toISOString() } })
    mockApi.post.mockImplementation(() => body({}))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />)
    expect(r.root.findByType(SlideAction).props.label).toBe(label)
  })
})

describe('ADR-0143 form removal', () => {
  const state = () => (usePreventRemove as jest.Mock).mock.calls.at(-1)
  const action = { type: 'POP', target: 'jobs' }
  const leave = () => state()[1]({ data: { action } })
  const respond = (index: number) => (Alert.alert as jest.Mock).mock.calls.at(-1)[2][index].onPress()

  it('does not prompt for prefill or reverted edits and replays the original action once', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const nav = { ...navigation, dispatch: jest.fn() }
    const r = await render(<NewJobScreen navigation={nav} route={{ params: { customer: { name: 'Jo' } } }} />)
    expect(state()[0]).toBe(false)
    const phone = () => r.root.findAll(n => n.props.label === 'Phone' && n.props.onChangeText)[0]
    await act(async () => phone().props.onChangeText('0412345678'))
    expect(state()[0]).toBe(true)
    leave()
    respond(0)
    expect(phone().props.value).toBe('0412345678')
    expect(nav.dispatch).not.toHaveBeenCalled()
    await act(async () => phone().props.onChangeText(''))
    expect(state()[0]).toBe(false)
    await act(async () => phone().props.onChangeText('0412345678'))
    leave()
    respond(1)
    respond(1)
    expect(nav.dispatch).toHaveBeenCalledTimes(1)
    expect(nav.dispatch).toHaveBeenCalledWith(action)
    expect(mockApi.post).not.toHaveBeenCalled()
    alert.mockRestore()
  })

  it('retains the invoice after a failed save and cancelled exit, then releases it after saving', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const nav = { ...navigation, dispatch: jest.fn() }
    serve({ '/invoices/settings': { hasAbn: true, gstRegistered: true, acceptedQuotes: [] } })
    const r = await render(<InvoiceScreen navigation={nav} route={{ params: { jobId: 'j1' } }} />)
    expect(state()[0]).toBe(false)
    await press(r, 'Labour 1hr')
    expect(state()[0]).toBe(true)
    mockApi.post.mockRejectedValueOnce(new Error('Timeout'))
    await press(r, 'Create invoice')
    leave()
    respond(0)
    expect(hasText(r, '$104.50')).toBe(true)
    expect(nav.dispatch).not.toHaveBeenCalled()
    expect(mockApi.post).toHaveBeenCalledTimes(1)
    mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'i1', totalCents: 10450, gstCents: 950 } })
    await press(r, 'Create invoice')
    expect(state()[0]).toBe(false)
    alert.mockRestore()
  })
})

describe('New job follows NewJob.dc.html', () => {
  it('keeps one Save job action in the footer', async () => {
    const owner = jest.spyOn(snapshots, 'snapshotOwner').mockReturnValue('snapshot:first:org:p:')
    mockApi.post.mockImplementation((url: string) => body(url === '/maps/geocode' ? { confidence: 100 } : { id: 'job' }))
    const r = await render(<NewJobScreen navigation={navigation} />)
    expect(texts(r)).toContain('New job')
    for (const label of ['Customer', 'Phone', 'Job', 'Address', 'When', 'Est. duration']) {
      expect(texts(r)).toContain(label)
    }
    expect(hasText(r, 'Add photo')).toBe(false)
    const values: Record<string, string> = { Customer: 'Sam', Phone: '0412345678', Job: 'Leak', Address: '1 Pipe St' }
    for (const [label, value] of Object.entries(values)) {
      const [field] = r.root.findAll((n) => n.props.label === label && typeof n.props.onChangeText === 'function')
      await act(async () => {
        field.props.onChangeText(value)
      })
    }
    expect(pressable(r, 'Save')).toBeUndefined()
    await press(r, 'Save job')
    owner.mockRestore()
    expect(mockApi.post).toHaveBeenCalledWith('/jobs', expect.objectContaining({ title: 'Leak', customerName: 'Sam' }),
      expect.objectContaining({ headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }) }))
  })
})

describe('Quick job submission', () => {
  async function fillQuickJob() {
    const r = await render(<QuickJobScreen navigation={navigation} />)
    const values = { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '11 River St' }
    for (const [label, value] of Object.entries(values)) {
      const field = r.root.find(n => n.props.label === label && typeof n.props.onChangeText === 'function')
      await act(async () => { field.props.onChangeText(value) })
    }
    return r
  }

  it('does not show a success alert if the offline queue refuses the job', async () => {
    mockOnline = false
    mockEnqueue.mockReturnValueOnce(false)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const r = await fillQuickJob()
    await press(r, 'Add Quick Job')
    expect(mockEnqueue).toHaveBeenCalledWith('CREATE_JOB', expect.objectContaining({ customerName: 'Sam' }))
    expect(alert).toHaveBeenCalledWith('Job not saved', expect.any(String))
    expect(navigation.goBack).not.toHaveBeenCalled()
    expect(mockApi.post).not.toHaveBeenCalled()
    alert.mockRestore()
  })

  it('ignores a second tap in the same render', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const owner = jest.spyOn(snapshots, 'snapshotOwner').mockReturnValue('snapshot:first:org:p:')
    mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'job' } })
    const r = await fillQuickJob()
    const submit = pressable(r, 'Add Quick Job')!.props.onPress
    await act(async () => { await Promise.all([submit(), submit()]) })
    owner.mockRestore()
    expect(mockApi.post).toHaveBeenCalledTimes(1)
    alert.mockRestore()
  })
})

describe('Inbox actions and links (Notifications.dc.html)', () => {
  const now = new Date().toISOString()
  const items = [
    { id: 'call', type: 'CALL_JOB_CREATED', title: 'New job from a call', body: 'Leaking tap', isRead: false, createdAt: now, data: { jobId: 'j9', callLogId: 'c1' } },
    { id: 'doc', type: 'DOC_EXPIRING', title: 'Document expiring soon', body: 'Renew it', isRead: false, createdAt: now, data: { documentId: 'd1', docType: 'WHITE_CARD' } },
    { id: 'pay', type: 'PAYMENT_RECEIVED', title: 'Payment received', body: '$308.00 paid', isRead: false, createdAt: now, data: { invoiceId: 'i1' } },
  ]

  it('works out where a notification leads', () => {
    expect(notificationTarget(items[0])).toEqual({ kind: 'job', jobId: 'j9' })
    expect(notificationTarget(items[1])).toEqual({ kind: 'documents' })
    expect(notificationTarget(items[2])).toEqual({ kind: 'invoice', invoiceId: 'i1' })
    expect(notificationTarget({ type: 'PAYMENT_RECEIVED', data: { invoiceId: '../other' } })).toBeNull()
    expect(notificationTarget({ type: 'CALL_JOB_CREATED', data: null })).toBeNull()
  })

  it('opens an unversioned notification for review before accepting the call job', async () => {
    serve({ '/notifications': { notifications: items }, '/jobs/j9': { id: 'j9', title: 'Tap', source: 'PHONE_CALL', status: 'DRAFT', version: 4 } })
    mockApi.patch.mockImplementation(() => body({}))
    const inbox = await render(<NotificationsScreen navigation={navigation} />)
    await press(inbox, 'Review job, New job from a call, Leaking tap')
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j9' })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/call/read')
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    mockTripProfile = true
    const detail = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j9' } }} />)
    await press(detail, 'Accept job')
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/j9/status', { status: 'UPCOMING', expectedVersion: 4 },
      { headers: { 'X-Expected-Profile-Id': 'trip-profile', 'Idempotency-Key': expect.stringMatching(/^job:/) } })
  })

  it('does not claim success when accepting fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockTripProfile = true
    serve({ '/jobs/j9': { id: 'j9', status: 'DRAFT', title: 'Tap', source: 'PHONE_CALL', version: 4 } })
    mockApi.patch.mockRejectedValueOnce(Object.assign(new Error('nope'), { code: 'JOB_VERSION_CONFLICT', status: 409 }))
    const r = await render(<JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j9' } }} />)
    await press(r, 'Accept job')
    expect(alert).toHaveBeenCalledWith('Review this job', expect.stringContaining('has changed'))
    expect(texts(r)).not.toContain('Accepted')
    alert.mockRestore()
  })

  it('opens the job and the documents from their actions', async () => {
    serve({ '/notifications': { notifications: items } })
    mockApi.patch.mockImplementation(() => body({}))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    await press(r, 'Review job')
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j9' })
    await press(r, 'Renew now')
    expect(navigation.navigate).toHaveBeenCalledWith('Profile', { screen: 'Documents', initial: false })
  })

  it('marks a plain row read without going anywhere', async () => {
    serve({ '/notifications': { notifications: [{ ...items[2], data: {} }] } })
    mockApi.patch.mockImplementation(() => body({}))
    const r = await render(<NotificationsScreen navigation={navigation} />)
    const row = r.root.findAll(
      (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).includes('Payment received'),
    )[0]
    await act(async () => {
      await row.props.onPress()
    })
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/pay/read')
    expect(navigation.navigate).not.toHaveBeenCalled()
  })

  it('opens the job when a job row is tapped', async () => {
    serve({
      '/notifications': {
        notifications: [{ id: 'as', type: 'JOB_ASSIGNED', title: 'New job assigned', body: 'Hot water', isRead: true, createdAt: now, data: { jobId: 'j3' } }],
      },
    })
    const r = await render(<NotificationsScreen navigation={navigation} />, 'dark')
    // Assigned jobs are already confirmed: no Accept, only View details.
    expect(pressable(r, 'Accept job, New job from a call, Leaking tap')).toBeUndefined()
    await press(r, 'View details')
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j3' })
  })
})

// ADR-0058 — a failed read is never proof that a ledger or schedule is empty.
describe('unavailable and saved data', () => {
  const job = { id: 'j1', title: 'Repair pump', scheduledAt: at(12).toISOString(), status: 'UPCOMING' }
  const stats = { jobs_today: 1, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: job }

  it.each([
    ['Jobs', JobListScreen],
    ['Invoices', InvoiceListScreen],
    ['Today', DashboardScreen],
  ] as const)('%s fetches on focus but only shows the native refresh control for a pull', async (_, Component) => {
    const addListener = jest.fn()
    const routes = { '/jobs': { jobs: [job] }, '/invoices': { invoices: [] }, '/tradies/dashboard': stats }
    serve(routes)
    const r = await render(<Component navigation={{ addListener }} />)
    const control = () => r.root.findByType(RefreshControl).props
    const focus = addListener.mock.calls.filter(([event]) => event === 'focus').map(([, handler]) => handler)
    expect(focus.length).toBeGreaterThan(0)

    let finish!: () => void
    const gate = new Promise<void>(resolve => { finish = resolve })
    const get = mockApi.get.getMockImplementation()!
    mockApi.get.mockClear().mockImplementation((url: string) => gate.then(() => get(url)))
    await act(async () => { focus.forEach(handler => handler()) })
    expect(mockApi.get).toHaveBeenCalledTimes(focus.length)
    expect(control().refreshing).toBe(false)

    // Pulling while the focus read is pending reuses that request.
    await act(async () => { control().onRefresh() })
    expect(control().refreshing).toBe(true)
    expect(mockApi.get).toHaveBeenCalledTimes(focus.length)
    await act(async () => { finish() })
    expect(control().refreshing).toBe(false)

    let fail!: () => void
    mockApi.get.mockClear().mockReturnValue(new Promise((_, reject) => { fail = () => reject(new Error('offline')) }))
    await act(async () => { control().onRefresh() })
    expect(mockApi.get).toHaveBeenCalledTimes(focus.length)
    expect(control().refreshing).toBe(true)
    await act(async () => { fail() })
    expect(control().refreshing).toBe(false)
  })

  it.each([{ success: false }, { success: true, data: {} }, { success: true, data: { invoices: [{}] } }])(
    'hides unknown invoice totals until a successful retry (%j)', async response => {
      mockApi.get.mockResolvedValueOnce(response)
      const r = await render(<InvoiceListScreen navigation={navigation} />)
      expect(hasText(r, 'Couldn’t load invoices')).toBe(true)
      expect(hasText(r, 'No invoices yet')).toBe(false)
      expect(hasText(r, 'To collect')).toBe(false)
      expect(hasText(r, 'Paid this week')).toBe(false)
      serve({ '/invoices': { invoices: [] } })
      await press(r, 'Retry loading invoices')
      expect(hasText(r, 'No invoices yet')).toBe(true)
      expect(hasText(r, 'Couldn’t load')).toBe(false)
      expect(r.root.findByProps({ accessibilityLabel: 'To collect, $0.00' })).toBeDefined()
    },
  )

  it('keeps invoice rows and totals together after a failed focus refresh', async () => {
    const addListener = jest.fn()
    serve({ '/invoices': { invoices: [{ id: 'a', invoiceNumber: 'INV-9', totalCents: 700,
      createdAt: at(9).toISOString(), status: 'SENT' }] } })
    const r = await render(<InvoiceListScreen navigation={{ addListener }} />)
    mockApi.get.mockRejectedValueOnce(new Error('timeout'))
    await act(async () => { await addListener.mock.calls[0][1]() })
    expect(hasText(r, 'Showing saved invoices')).toBe(true)
    expect(hasText(r, 'INV-9')).toBe(true)
    expect(r.root.findByProps({ accessibilityLabel: 'To collect, $7.00' })).toBeDefined()
  })

  it('ignores a late failure after a newer successful focus request', async () => {
    const addListener = jest.fn()
    let resolve!: (value: unknown) => void
    mockApi.get.mockReturnValueOnce(new Promise(done => { resolve = done }))
    const r = await render(<JobListScreen navigation={{ addListener }} />)
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Loading jobs' && n.props.accessibilityState?.busy === true).length).toBeGreaterThan(0)
    serve({ '/jobs': { jobs: [job] } })
    await act(async () => { await addListener.mock.calls[0][1]() })
    await act(async () => { resolve({ success: false }) })
    expect(hasText(r, job.title)).toBe(true)
    expect(hasText(r, 'Couldn’t load')).toBe(false)
  })

  it('reports offline jobs without first-job guidance even when the cache fails', async () => {
    mockOnline = false
    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    jest.mocked(getLocalJobs).mockRejectedValueOnce(new Error('cache'))
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(hasText(r, 'Reconnect to load jobs')).toBe(true)
    expect(hasText(r, 'first job')).toBe(false)
    mockOnline = true
    await press(r, 'Retry loading jobs')
    expect(hasText(r, 'first job')).toBe(true)
  })

  it('labels cached jobs when the server returns an invalid payload', async () => {
    serve({ '/jobs': { jobs: null } })
    jest.mocked(getLocalJobs).mockResolvedValueOnce([job])
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(hasText(r, 'Showing saved jobs')).toBe(true)
    expect(hasText(r, job.title)).toBe(true)
  })

  it('shows all available jobs when the summary is missing', async () => {
    serve({ '/jobs': { jobs: [job] } })
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(r, "Couldn’t load today's summary")).toBe(true)
    expect(hasText(r, job.title)).toBe(true)
    expect(hasText(r, 'Today’s jobs')).toBe(true)
    expect(hasText(r, 'No other jobs')).toBe(false)
  })

  it('keeps the next appointment when schedule and bell fail', async () => {
    mockApi.get.mockImplementation(url => url === '/tradies/dashboard' ? body(stats) : Promise.reject(new Error('timeout')))
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(r, "Couldn’t load today's schedule")).toBe(true)
    expect(hasText(r, 'Next job')).toBe(true)
    expect(hasText(r, 'No other jobs')).toBe(false)
  })

  it('unifies error display when both Today requests fail with no saved data', async () => {
    mockApi.get.mockRejectedValue(new Error('network'))
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(r, "Couldn’t load today's work")).toBe(true)
    const retries = r.root.findAll(
      (n) => String(n.type) === 'View' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel?.startsWith('Retry loading'),
    )
    expect(retries).toHaveLength(1)
  })
})

describe('ADR-0058 recovery and navigation', () => {
  it('drops the previous account’s snapshot even when the next read fails', async () => {
    const jobs = [{ id: 'j1', title: 'First account only', status: 'UPCOMING' }]
    serve({ '/jobs': { jobs } })
    const view = <JobListScreen navigation={navigation} />
    const r = await render(view)
    expect(hasText(r, 'First account only')).toBe(true)
    mockOwner = 'second'
    mockApi.get.mockRejectedValueOnce(new Error('timeout'))
    await act(async () => {
      r.update(<ThemeProvider scheme="light"><JobListScreen navigation={navigation} /></ThemeProvider>)
    })
    expect(hasText(r, 'First account only')).toBe(false)
    expect(hasText(r, 'Couldn’t load jobs')).toBe(true)
  })

  it.each([false, true])('reconnects, opens the job, creates one invoice and reaches payment after signature (quote %s)', async quoted => {
    const nav = { ...navigation, popToTop: jest.fn() }
    const job = { id: 'j1', title: 'Repair pump', customerName: 'Mia', address: '1 Test St', scheduledAt: at(12).toISOString(), status: 'UPCOMING' }
    mockOnline = false
    serve({ '/jobs': { jobs: [job] } })
    const home = await render(<DashboardScreen navigation={nav} />)
    mockOnline = true
    serve({
      '/tradies/dashboard': { jobs_today: 1, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: job },
      '/jobs/j1': { ...job, status: 'COMPLETED' },
      '/invoices/settings': { hasAbn: true, gstRegistered: true, acceptedQuotes: quoted ? [{
        id: 'q1', totalCents: 8250, gstCents: 750, createdAt: '2026-12-28T01:00:00Z',
        items: [{ kind: 'labour', description: 'Pump service', quantity: 1.5, unitPriceCents: 5000, lineTotalCents: 7500 }],
      }] : [] },
    })
    const retry = pressable(home, "Retry loading today's summary")
    await act(async () => { await Promise.all([retry.props.onPress(), retry.props.onPress()]) })
    expect(mockApi.get.mock.calls.filter(([url]) => url === '/tradies/dashboard')).toHaveLength(2)
    const next = home.root.find(n => n.props.accessibilityHint === 'Opens the job' && !!n.props.onPress)
    await act(async () => next.props.onPress())
    expect(nav.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j1' })
    const params = nav.navigate.mock.calls[0][1]
    const detail = await render(<JobDetailScreen navigation={nav} route={{ params }} />)
    expect(pressable(detail, 'Share review link')).toBeUndefined()
    await press(detail, 'Generate invoice')
    const context = { jobId: job.id, jobTitle: job.title, customerName: job.customerName }
    expect(nav.navigate).toHaveBeenLastCalledWith('Invoice', context)
    const invoice = await render(<InvoiceScreen navigation={nav} route={{ params: nav.navigate.mock.calls[1][1] }} />)
    if (!quoted) await press(invoice, 'Labour 1hr')
    const amountCents = quoted ? 8250 : 10450
    const gstCents = quoted ? 750 : 950
    const item = quoted ? { description: 'Pump service', quantity: 1.5, amountCents: 7500 }
      : { description: 'Labour 1hr', quantity: 1, amountCents: 9500 }
    mockApi.post.mockResolvedValueOnce({ success: true, data: { id: 'i1', invoiceNumber: 'INV-0042', totalCents: amountCents, gstCents } })
    await press(invoice, 'Create invoice')
    expect(mockApi.post.mock.calls.filter(([url]) => url === '/invoices')).toHaveLength(1)
    expect(nav.navigate).toHaveBeenLastCalledWith('Signature', { ...context, invoiceNumber: 'INV-0042', invoiceId: 'i1', amountCents, gstCents, items: [item] })
    const sign = await render(<SignatureScreen navigation={nav} route={{ params: nav.navigate.mock.calls[2][1] }} />)
    expect(hasText(sign, item.description)).toBe(true)
    const canvas = sign.root.find(n => !!n.props.onOK && !!n.props.onEnd)
    mockApi.patch.mockResolvedValueOnce({ success: true })
    await act(async () => canvas.props.onEnd())
    await act(async () => canvas.props.onOK('test-signature'))
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    expect(nav.navigate).toHaveBeenLastCalledWith('Payment', { ...context, invoiceNumber: 'INV-0042', invoiceId: 'i1', amountCents, gstCents })
    const payment = await render(<PaymentScreen navigation={nav} route={{ params: nav.navigate.mock.calls[3][1] }} />)
    expect(hasText(payment, 'Collect payment')).toBe(true)
  })
})

describe('ADR-0143 mobile shortcuts and language', () => {
  const owner = JSON.stringify(['first', null, null])
  const invoice = { id: 'i1', invoiceNumber: 'INV-0042', customerName: 'Jo', jobTitle: 'Pump', status: 'VOID',
    totalCents: 28600, createdAt: '2026-12-20T09:00:00Z', dueAt: '2027-01-01T09:00:00Z' }

  it('matches device-local midnight and all scheduled work, including finished jobs', () => {
    const now = new Date(2026, 11, 30, 8)
    const matches = (date: Date, status = 'COMPLETED') => isDashboardJob({ scheduledAt: date.toISOString(), status }, now)
    expect(matches(new Date(2026, 11, 29, 23, 59))).toBe(false)
    for (const status of ['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED']) {
      expect(matches(new Date(2026, 11, 30, 0), status)).toBe(true)
      expect(matches(new Date(2026, 11, 30, 23, 30), status)).toBe(true)
    }
    expect(matches(new Date(2026, 11, 31, 0))).toBe(false)
    expect(matches(now, 'CANCELLED')).toBe(false)
    expect(matches(now, 'DRAFT')).toBe(false)
  })

  it('shows one customer request before future bookings and distinguishes unscheduled work', async () => {
    const request = { id: 'r', title: 'New lead', source: 'CUSTOMER_BOOKING', enquiryId: 'e', status: 'DRAFT' }
    serve({ '/jobs': { jobs: [
      ...Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: 'Visit ' + i,
        status: 'UPCOMING', scheduledAt: at(12, 0, i + 1).toISOString() })),
      request, { ...request, id: 'personal', title: 'My draft', enquiryId: null },
      { ...request, id: 'accepted', title: 'Book a time', status: 'UPCOMING' },
    ] } })
    const r = await render(<JobListScreen navigation={navigation} />)
    const labels = texts(r)
    expect(labels.filter(text => text === 'New lead')).toHaveLength(1)
    expect(labels).toEqual(expect.arrayContaining(['Needs response', 'Visit 0']))
    expect(labels.indexOf('Needs response')).toBeLessThan(labels.indexOf('New lead'))
    expect(labels.indexOf('New lead')).toBeLessThan(labels.indexOf('Visit 0'))
    expect(texts(r).filter(text => text === 'Customer request')).toHaveLength(1)
    await press(r, 'Search jobs')
    await act(async () => r.root.findByType(SearchField).props.onChangeText('draft'))
    expect(hasText(r, 'Needs response')).toBe(false)
    expect(hasText(r, 'My draft')).toBe(true)
  })

  it('clears stale search and consumes the completed-jobs shortcut only for its owner', async () => {
    const nav = { ...navigation, setParams: jest.fn() }
    const view = (scope: string) => <JobListScreen navigation={nav} route={{ params: { shortcut: 'completed', owner: scope } }} />
    serve({ '/jobs': { jobs: [{ id: 'c', title: 'Finished job', status: 'COMPLETED' }] } })
    const r = await render(view('other'))
    expect(hasText(r, 'Finished job')).toBe(false)
    await press(r, 'Search jobs')
    await act(async () => r.root.findByType(SearchField).props.onChangeText('missing'))
    await act(async () => r.update(<ThemeProvider scheme="light">{view(owner)}</ThemeProvider>))
    expect(hasText(r, 'Finished job')).toBe(true)
    expect(r.root.findAllByType(SearchField)).toHaveLength(0)
    expect(nav.setParams).toHaveBeenLastCalledWith({ shortcut: undefined, owner: undefined })
  })

  it('finds voided invoices across pages without counting them, preserving the query and date filter', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { invoices: [], meta: { nextCursor: 'more' } } })
      .mockResolvedValueOnce({ success: true, data: { invoices: [invoice] } })
    const r = await render(<InvoiceListScreen navigation={navigation} />)
    expect(hasText(r, 'Everything you have sent')).toBe(false)
    expect(hasText(r, 'No invoices are awaiting payment')).toBe(true)
    expect(texts(r).filter(v => v === '$0.00')).toHaveLength(2)
    await press(r, 'Search invoices')
    await act(async () => r.root.findByType(SearchField).props.onChangeText('0042'))
    await act(async () => r.root.findByType(ActivityFilters).props.onApply({ values: ['unpaid'], period: { kind: 'week' } }))
    await press(r, 'View matching voided invoices')
    expect(r.root.findByType(ActivityFilters).props.selection).toEqual({ values: ['voided'], period: { kind: 'week' } })
    await press(r, 'Clear date filter')
    expect(r.root.findByType(SearchField).props.value).toBe('0042')
    expect(hasText(r, 'INV-0042 · Created')).toBe(true)
    expect(texts(r)).not.toContain('Collect')
  })

  it.each(['DRAFT', 'OVERDUE'])('reviews %s after the last page and consumes the shortcut once', async status => {
    const nav = { ...navigation, setParams: jest.fn() }
    const params = { shortcut: 'review', owner }
    mockApi.get.mockResolvedValueOnce({ success: true, data: { invoices: [], meta: { nextCursor: 'more' } } })
      .mockResolvedValueOnce({ success: true, data: { invoices: [{ ...invoice, status }] } })
    const r = await render(<InvoiceListScreen navigation={nav} route={{ params }} />)
    expect(r.root.findByType(ActivityFilters).props.selection.values).toEqual([status === 'DRAFT' ? 'drafts' : 'unpaid'])
    expect(hasText(r, invoice.invoiceNumber)).toBe(true)
    expect(nav.setParams).toHaveBeenCalledTimes(1)
    await act(async () => r.root.findByType(ActivityFilters).props.onApply({ values: ['paid'], period: { kind: 'all' } }))
    await act(async () => r.update(<ThemeProvider scheme="light">
      <InvoiceListScreen navigation={nav} route={{ params }} />
    </ThemeProvider>))
    expect(r.root.findByType(ActivityFilters).props.selection.values).toEqual(['paid'])
  })

  it('asks which list to review, counts by status and clears stale dates', async () => {
    const nav = { ...navigation, setParams: jest.fn() }
    serve({ '/invoices': { invoices: ['DRAFT', 'SENT', 'OVERDUE', 'PAID'].map((status, i) => ({
      ...invoice, id: 'id' + i, invoiceNumber: 'BILL-' + i, status,
    })) } })
    const r = await render(<InvoiceListScreen navigation={nav} />)
    await act(async () => r.root.findByType(ActivityFilters).props.onApply({ values: ['paid'], period: { kind: 'week' } }))
    await act(async () => r.update(<ThemeProvider scheme="light">
      <InvoiceListScreen navigation={nav} route={{ params: { shortcut: 'review', owner } }} />
    </ThemeProvider>))
    expect(pressable(r, 'Unpaid · 2')).toBeDefined()
    await press(r, 'Drafts · 1')
    expect(r.root.findByType(ActivityFilters).props.selection).toEqual({ values: ['drafts'], period: { kind: 'all' } })
    expect(hasText(r, 'BILL-0')).toBe(true)
  })

  it('offers retry and uncounted choices if a review could not load all pages', async () => {
    const nav = { ...navigation, setParams: jest.fn() }
    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    const r = await render(<InvoiceListScreen navigation={nav} route={{ params: { shortcut: 'review', owner } }} />)
    expect(pressable(r, 'Try again')).toBeDefined()
    expect(pressable(r, 'Drafts')).toBeDefined()
    expect(pressable(r, 'Unpaid')).toBeDefined()
  })

  it('restores all dates with two unpaid invoices, and keeps drafts out of Outstanding', async () => {
    const nav = { ...navigation, setParams: jest.fn() }
    serve({ '/invoices': { invoices: ['SENT', 'OVERDUE', 'DRAFT', 'PAID', 'VOID']
      .map((status, i) => ({ ...invoice, id: 'id' + i, invoiceNumber: 'REF-' + i, status })) } })
    const r = await render(<InvoiceListScreen navigation={nav} />)
    await act(async () => r.root.findByType(ActivityFilters).props.onApply({ values: ['paid'], period: { kind: 'week' } }))
    await act(async () => r.update(<ThemeProvider scheme="light">
      <InvoiceListScreen navigation={nav} route={{ params: { owner, shortcut: 'outstanding' } }} />
    </ThemeProvider>))
    expect(r.root.findByType(ActivityFilters).props.selection).toEqual({ values: ['unpaid'], period: { kind: 'all' } })
    expect(hasText(r, '$572.00')).toBe(true)
    expect(texts(r).filter(v => v === 'Collect')).toHaveLength(2)
    expect(hasText(r, 'REF-2')).toBe(false)
  })

  it('retranslates field errors and quick slots without losing the job draft', async () => {
    const language = createI18nInstance()
    const r = await render(<I18nextProvider i18n={language}><NewJobScreen navigation={navigation} /></I18nextProvider>)
    const input = (label: string) => r.root.findAll(n => n.props.label === label && n.props.onChangeText)[0]
    await act(async () => input('Customer').props.onChangeText('Alex'))
    await press(r, 'Save job')
    expect(hasText(r, 'Enter a valid phone number.')).toBe(true)
    await act(async () => { await language.changeLanguage('zh-Hans') })
    expect(input('客户姓名').props.value).toBe('Alex')
    expect(hasText(r, '请输入有效的电话号码。')).toBe(true)
    expect(hasText(r, '明天 09:00')).toBe(true)
    expect(hasText(r, 'Enter a valid phone number.')).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
  })
})

describe('ADR-0149 · sharing a trip', () => {
  beforeEach(() => { mockTripProfile = true })
  afterEach(() => { mockTripProfile = false })
  const open = async (phone = '0400000012') => {
    serve({ '/jobs/j1': { id: 'j1', title: 'Tap repair', customerName: 'Mia', customerPhone: phone,
      version: 3, canTrack: true, status: 'UPCOMING', source: 'MANUAL', address: '1 King St' } })
    return render(<I18nextProvider i18n={createI18nInstance()}>
      <JobDetailScreen navigation={navigation} route={{ params: { jobId: 'j1' } }} />
    </I18nextProvider>)
  }

  it('offers tap confirmation on the slider and keeps on-site work independent of sharing', async () => {
    const r = await open()
    const notice = 'Share live location by SMS link with Mia · ••0012.'
    expect(hasText(r, notice)).toBe(true)
    expect(pressable(r, 'Start trip')).toBeUndefined()
    expect(hasText(r, 'Or tap to confirm')).toBe(true)
    expect(r.root.findByType(SlideAction).props.accessibilityHint).toContain(notice)
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      await press(r, 'Slide to share trip')
      expect(alert).toHaveBeenCalledTimes(1)
      expect(alert.mock.calls[0][0]).toBe('Start sharing your trip?')
      expect(alert.mock.calls[0][1]).toBe(notice)
      expect(alert.mock.calls[0][2]?.[0].style).toBe('cancel')
      expect(alert.mock.calls[0][2]?.[1].text).toBe('Share trip')
      await act(async () => { alert.mock.calls[0][2]?.[0].onPress?.() })
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(mockApi.patch).not.toHaveBeenCalled()
      mockApi.patch.mockResolvedValueOnce({ success: true, data: { status: 'IN_PROGRESS' } })
      await press(r, 'Start work now')
      expect(mockApi.patch).toHaveBeenCalledWith('/jobs/j1/status', { status: 'IN_PROGRESS', expectedVersion: 3 },
      { headers: { 'X-Expected-Profile-Id': 'trip-profile', 'Idempotency-Key': expect.stringMatching(/^job:/) } })
      expect(mockApi.post).not.toHaveBeenCalled()
    } finally {
      alert.mockRestore()
    }
  })

  it.each([[true, 'Tracking link sent by SMS'], [false, 'SMS not sent'], [undefined, 'SMS status unknown']] as const)(
    'reports the actual smsSent result (%s) and never repeats a trip automatically', async (smsSent, expected) => {
      const r = await open('')
      expect(hasText(r, 'No number shown')).toBe(true)
      expect(hasText(r, 'SMS link')).toBe(false)
      mockApi.post.mockResolvedValueOnce({ success: true, data: { smsSent } })
      await act(async () => { await r.root.findByType(SlideAction).props.onComplete() })
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.post).toHaveBeenCalledWith('/jobs/j1/start-commute', { expectedVersion: 3 }, {
        headers: { 'X-Expected-Profile-Id': 'trip-profile', 'Idempotency-Key': expect.stringMatching(/^job:/) },
      })
      expect(hasText(r, expected)).toBe(true)
    },
  )

  it('requires confirmation without a phone number and only starts the commute once', async () => {
    const r = await open('')
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      mockApi.post.mockResolvedValueOnce({ success: true, data: { smsSent: false } })
      await press(r, 'Slide to start commute')
      expect(alert.mock.calls[0][1]).toContain('No number shown')
      expect(alert.mock.calls[0][1]).not.toContain('SMS')
      expect(mockApi.post).not.toHaveBeenCalled()
      const confirm = alert.mock.calls[0][2]?.[1].onPress
      expect(confirm).toBeDefined()
      await act(async () => { await Promise.all([confirm?.(), confirm?.()]) })
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.post).toHaveBeenCalledWith('/jobs/j1/start-commute', { expectedVersion: 3 }, {
        headers: { 'X-Expected-Profile-Id': 'trip-profile', 'Idempotency-Key': expect.stringMatching(/^job:/) },
      })
      expect(r.root.findByType(SlideAction).props.tapAlternative).toBeUndefined()
      expect(hasText(r, 'Or tap to confirm')).toBe(false)
    } finally {
      alert.mockRestore()
    }
  })

  it.each([
    { customerName: 'Alex', customerPhone: '0400000088' },
    { customerPhone: '0411110012' }, // same masked suffix
    { customerId: 'other' },
    { canTrack: false },
    { status: 'IN_PROGRESS' },
  ])('checks the live recipient and stops when the job changed (%p)', async patch => {
    const r = await open()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      serve({ '/jobs/j1': { id: 'j1', title: 'Tap repair', customerName: 'Mia', customerPhone: '0400000012',
        version: 3, canTrack: true, status: 'UPCOMING', source: 'MANUAL', address: '1 King St', ...patch } })
      await act(async () => { await r.root.findByType(SlideAction).props.onComplete() })
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(alert).toHaveBeenCalledWith('Trip not started', expect.stringContaining('changed'))
      if (patch.customerName === 'Alex') expect(hasText(r, 'Alex · ••0088')).toBe(true)
    } finally {
      alert.mockRestore()
    }
  })

  it('does not send a tracking SMS if the current contact cannot be verified', async () => {
    const r = await open()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      mockApi.get.mockRejectedValueOnce(new Error('timeout'))
      await act(async () => { await r.root.findByType(SlideAction).props.onComplete() })
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(alert).toHaveBeenCalledWith('Trip not started', expect.stringContaining('verify'))
    } finally {
      alert.mockRestore()
    }
  })

  it('recovers the original SMS outcome by reading the job without sharing a second time', async () => {
    const r = await open()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      mockApi.post.mockImplementationOnce(async () => {
        mockApi.get.mockResolvedValueOnce({ success: true, data: { id: 'j1', title: 'Tap repair',
          version: 4, status: 'COMMUTING', canTrack: true }, tripReceipt: { appliedVersion: 4, active: true, smsSent: true } })
        throw new Error('lost response')
      })
      await act(async () => { await r.root.findByType(SlideAction).props.onComplete() })
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      const key = (mockApi.post.mock.calls[0][2] as any).headers['Idempotency-Key']
      expect(mockApi.get).toHaveBeenCalledWith('/jobs/j1', {
        headers: { 'X-Expected-Profile-Id': 'trip-profile', 'X-Trip-Command-Key': key },
      })
      expect(hasText(r, 'Tracking link sent by SMS')).toBe(true)
    } finally {
      alert.mockRestore()
    }
  })

  it('checks job status once when the confirmed tap loses the trip response', async () => {
    const r = await open()
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    try {
      mockApi.post.mockRejectedValueOnce(new Error('timeout'))
      await press(r, 'Slide to share trip')
      await act(async () => { await alert.mock.calls[0][2]?.[1].onPress?.() })
      expect(alert.mock.calls[1][0]).toBe('Trip status unknown')
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockApi.get).toHaveBeenCalledTimes(3)
    } finally {
      alert.mockRestore()
    }
  })
})
