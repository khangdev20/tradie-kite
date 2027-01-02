import React from 'react'
import { Linking } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ProgressSegments, ThemeProvider } from '@tradiemate/ui-native'
import { ScheduleCard } from '../../src/components/jobs/ScheduleCard'
import * as dayStops from '../../src/components/jobs/dayStops'
import api from '../../src/services/apiService'
import { DashboardScreen } from '../../src/screens/dashboard/DashboardScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: jest.fn() }),
}))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: () => ({ firstName: 'Dave', tradieId: 't1' }),
}))

const mockApi = api as unknown as { get: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })
const navigation: any = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
  getParent: jest.fn(() => ({ addListener: jest.fn(() => jest.fn()) })),
}
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme={scheme}>{node}</ThemeProvider>)
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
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
const byLabel = (r: Renderer, label: string) => {
  const matches = r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label || n.props.label === label),
  )
  if (!matches.length) throw new Error(`No pressable found for "${label}"`)
  return matches[0]
}
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    await byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockApi.get.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('Today header actions', () => {
  it('requests just the unread total, including notifications beyond the first page', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/tradies/dashboard') {
        return body({ jobs_today: 0, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: null })
      }
      if (url === '/notifications') return body({ notifications: [], unreadCount: 47 })
      return body({ jobs: [] })
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    expect(mockApi.get).toHaveBeenCalledWith('/notifications', { params: { limit: 0 } })
    expect(byLabel(r, 'Notifications, 47 unread')).toBeDefined()
  })

  it.each([
    { isRead: true, label: 'Notifications' },
    { isRead: false, label: 'Notifications, 1 unread' },
  ])('opens sync, calendar and $label', async ({ isRead, label }) => {
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/tradies/dashboard') {
        return body({ jobs_today: 0, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: null })
      }
      if (url === '/notifications') return body({ notifications: [{ isRead: true }, { isRead }] })
      return body({ jobs: [] })
    })
    const r = await render(<DashboardScreen navigation={navigation} />)
    await press(r, 'Sync status: Online')
    expect(navigation.navigate).toHaveBeenLastCalledWith('Profile', { screen: 'SyncHealth', initial: false })
    await press(r, 'Calendar')
    expect(navigation.navigate).toHaveBeenLastCalledWith('Calendar')
    await press(r, label)
    expect(navigation.navigate).toHaveBeenLastCalledWith('Notifications')
  })
})

describe('ADR-0067: Today Command Center upgrade', () => {
  it('shows Active job Command Card, Today progress bento, Message/Open job dock, and honest "More jobs today" label', async () => {
    const earlierToday = new Date()
    earlierToday.setHours(Math.max(0, earlierToday.getHours() - 2), 15, 0, 0)
    const activeJob = {
      id: 'j-active',
      title: 'Install Bathroom Shower Head',
      address: '12 Queen St, Brisbane City QLD 4000',
      status: 'COMMUTING',
      scheduledAt: earlierToday.toISOString(),
      estimatedDurationMin: 45,
      customerName: 'Sarah Jenkins',
      customerPhone: '0412000111',
    }
    const otherEarlier = {
      id: 'j-other',
      title: 'Kitchen Sink Leaking Repair',
      address: '8 Ann St, Fortitude Valley QLD 4006',
      status: 'UPCOMING',
      scheduledAt: earlierToday.toISOString(),
      estimatedDurationMin: 45,
      customerName: 'Sarah Jenkins',
    }

    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/tradies/dashboard')) {
        return body({
          jobs_today: 3,
          completed_today: 1,
          pending_invoices: 1,
          estimated_revenue_today_cents: 28050,
          next_job: activeJob,
        })
      }
      if (url.startsWith('/jobs')) return body({ jobs: [activeJob, otherEarlier] })
      return body({ notifications: [] })
    })

    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any)

    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(<DashboardScreen navigation={navigation} />, scheme)
      expect(hasText(r, 'ACTIVE JOB')).toBe(true)
      expect(hasText(r, 'On the way')).toBe(true)
      // The local schedule contains two active jobs, despite Sydney's 1 of 3 summary.
      expect(hasText(r, '0 of 2 done')).toBe(true)
      expect(r.root.findAllByType(ProgressSegments).length).toBe(1)
      expect(hasText(r, 'More jobs today')).toBe(true)
      expect(hasText(r, 'Confirmed')).toBe(true)
      expect(hasText(r, 'Fortitude Valley · Sarah Jenkins')).toBe(true)

      const row = r.root.findByType(ScheduleCard)
      expect(row.props.agenda).toBe(true)
      expect(row.props.children).toBeUndefined()
      expect(row.props.job.id).toBe('j-other')
      await act(async () => { row.props.onPress() })
      expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j-other' })

      await press(r, 'Message Sarah Jenkins')
      expect(openUrlSpy).toHaveBeenCalledWith('sms:0412000111')

      await press(r, 'Open job')
      expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j-active' })
    }

    openUrlSpy.mockRestore()
  })

  it('switches primary CTA to Open job when IN_PROGRESS and shows All done for today when finished', async () => {
    const nowIso = new Date().toISOString()
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/tradies/dashboard')) {
        return body({
          jobs_today: 2,
          completed_today: 1,
          pending_invoices: 1,
          estimated_revenue_today_cents: 15000,
          next_job: {
            id: 'j-onsite',
            title: 'Switchboard upgrade',
            address: '10 Park Rd, Milton',
            status: 'IN_PROGRESS',
            scheduledAt: nowIso,
            estimatedDurationMin: 60,
            customerName: 'Tom Reilly',
            customerPhone: '0412999888',
          },
        })
      }
      if (url.startsWith('/jobs')) return body({ jobs: [] })
      return body({ notifications: [] })
    })

    const onSite = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(onSite, 'In progress')).toBe(true)
    await press(onSite, 'Open job')
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j-onsite' })

    // All done for today state
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/tradies/dashboard')) {
        return body({
          jobs_today: 2,
          completed_today: 2,
          pending_invoices: 1,
          estimated_revenue_today_cents: 44000,
          next_job: null,
        })
      }
      if (url.startsWith('/jobs')) {
        return body({
          jobs: [
            { id: 'c1', title: 'Job 1', status: 'COMPLETED', scheduledAt: nowIso, address: '1 St' },
            { id: 'c2', title: 'Job 2', status: 'INVOICED', scheduledAt: nowIso, address: '2 St' },
          ],
        })
      }
      return body({ notifications: [] })
    })

    const doneView = await render(<DashboardScreen navigation={navigation} />)
    expect(hasText(doneView, 'All done for today')).toBe(true)
    expect(hasText(doneView, '2 jobs completed today')).toBe(true)
    await press(doneView, 'Review invoices')
    expect(navigation.navigate).toHaveBeenCalledWith('Invoices', {
      screen: 'InvoiceList', initial: false, pop: true, params: { shortcut: 'review', owner: expect.any(String) },
    })
  })
})

describe('ADR-0086: In-progress job on Today', () => {
  const slot = (hour: number) => new Date(new Date().setHours(hour, 0, 0, 0)).toISOString()
  it('numbers only the local day and keeps completed stops in sequence', async () => {
    const visit = (id: string, hour: number, status: string) => ({
      id, status, title: id, address: 'Queen St', scheduledAt: slot(hour),
    })
    const current = visit('repair', 10, 'IN_PROGRESS')
    const jobs = [
      visit('tomorrow', 24, 'UPCOMING'), visit('later', 15, 'UPCOMING'), current,
      visit('cancelled', 9, 'CANCELLED'), visit('earlier', 0, 'COMPLETED'), visit('yesterday', -1, 'INVOICED'),
    ]
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/tradies/dashboard') {
        return body({ jobs_today: 3, pending_invoices: 0, estimated_revenue_today_cents: 0, next_job: current })
      }
      return url === '/jobs' ? body({ jobs }) : body({ notifications: [] })
    })
    const numbering = jest.spyOn(dayStops, 'dayStopNumbers')
    try {
      const r = await render(<DashboardScreen navigation={navigation} />)
      expect(r.root.findByType(ScheduleCard).props.stop).toBe(3)
      expect(hasText(r, '1 of 3 done')).toBe(true)
      const numbered = numbering.mock.calls.flatMap(([rows]) => rows.map(row => row.id))
      expect(numbered).not.toContain('tomorrow')
      expect(numbered).not.toContain('yesterday')
    } finally {
      numbering.mockRestore()
    }
  })

  async function runningJob(overrides: Record<string, unknown> = {}) {
    const job = {
      id: 'running',
      status: 'IN_PROGRESS',
      title: 'Kitchen Mixer & Pipe Leak Repair',
      address: '45 Brunswick St, Fortitude Valley QLD 4006',
      customerName: 'Sarah Jenkins',
      customerPhone: '0412000111',
      scheduledAt: slot(13),
      estimatedDurationMin: 75,
      ...overrides,
    }
    mockApi.get.mockImplementation((url: string) => {
      if (url === '/tradies/dashboard') {
        return body({
          jobs_today: 1,
          pending_invoices: 0,
          estimated_revenue_today_cents: 0,
          next_job: job,
        })
      }
      return url === '/jobs' ? body({ jobs: [job] }) : body({ notifications: [] })
    })
    return render(<DashboardScreen navigation={navigation} />)
  }

  it('shows a single estimate and keeps all actions available', async () => {
    const r = await runningJob()
    expect(texts(r)).toEqual(expect.arrayContaining([
      'In progress', 'Est. end', '2:15 PM', 'Kitchen Mixer & Pipe Leak Repair',
      '45 Brunswick St, Fortitude Valley QLD 4006', 'Sarah Jenkins',
    ]))
    for (const hidden of ['ACTIVE JOB', '1:00 PM', '1 hr 15 min', 'min away']) {
      expect(hasText(r, hidden)).toBe(false)
    }
    await press(r, 'Active job Kitchen Mixer & Pipe Leak Repair, In progress, Estimated end 2:15 PM, Phone time · Zone unconfirmed, Stop 1, 45 Brunswick St, Fortitude Valley QLD 4006, Sarah Jenkins')
    await press(r, 'Open job')
    expect(navigation.navigate).toHaveBeenCalledTimes(2)
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'running' })
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    try {
      await press(r, 'Call Sarah Jenkins')
      await press(r, 'Message Sarah Jenkins')
      await press(r, 'Navigate')
      expect(open.mock.calls).toEqual([
        ['tel:0412000111'],
        ['sms:0412000111'],
        ['https://www.google.com/maps/dir/?api=1&destination=45%20Brunswick%20St%2C%20Fortitude%20Valley%20QLD%204006'],
      ])
    } finally {
      open.mockRestore()
    }
  })

  it('separates the day from the clock but announces the full estimate across midnight', async () => {
    const r = await runningJob({ scheduledAt: slot(23) })
    expect(texts(r)).toEqual(expect.arrayContaining(['Tomorrow', '12:15 AM']))
    const label = 'Active job Kitchen Mixer & Pipe Leak Repair, In progress, Estimated end Tomorrow 12:15 AM, Phone time · Zone unconfirmed, Stop 1, 45 Brunswick St, Fortitude Valley QLD 4006, Sarah Jenkins'
    expect(byLabel(r, label)).toBeDefined()
  })

  it.each([null, 0, -10])('shows the scheduled start when duration is %s', async (estimatedDurationMin) => {
    const r = await runningJob({ estimatedDurationMin })
    expect(hasText(r, 'Scheduled')).toBe(true)
    expect(hasText(r, '1:00 PM')).toBe(true)
    expect(hasText(r, 'Est. end')).toBe(false)
  })

  it('keeps an unscheduled job accessible without inventing time or contact actions', async () => {
    const r = await runningJob({ scheduledAt: null, address: null, customerName: null, customerPhone: null })
    expect(hasText(r, 'In progress')).toBe(true)
    expect(hasText(r, 'Est. end')).toBe(false)
    expect(hasText(r, 'Scheduled')).toBe(false)
    for (const action of ['Navigate', 'Call customer', 'Message customer']) {
      expect(r.root.findAllByProps({ accessibilityLabel: action })).toHaveLength(0)
    }
    await press(r, 'Open job')
    expect(navigation.navigate).toHaveBeenCalledTimes(1)
  })
})
