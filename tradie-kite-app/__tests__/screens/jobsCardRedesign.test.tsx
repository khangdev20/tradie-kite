import React from 'react'
import { Linking } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { SearchField, SkeletonCard, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { JobListScreen } from '../../src/screens/jobs/JobListScreen'
import { ScheduleCard } from '../../src/components/jobs/ScheduleCard'
import { StopNumber } from '../../src/components/jobs/StopNumber'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))

let mockQueue: any[] = []
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, addToQueue: jest.fn() }),
}))

jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))

const mockAuth = { firstName: 'Mia', tradieId: 't1', token: 'tok' }
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select?: (s: typeof mockAuth) => unknown) => (select ? select(mockAuth) : mockAuth),
}))

jest.mock('../../src/offline/repositories/jobRepository', () => ({
  saveLocalJobs: jest.fn(() => Promise.resolve()),
  getLocalJobs: jest.fn(() => Promise.resolve([])),
}))

const mockApi = api as unknown as { get: jest.Mock }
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
const pressableByLabel = (r: Renderer, label: string) =>
  r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]

beforeEach(() => {
  jest.clearAllMocks()
  mockQueue = []
  mockApi.get.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0100: Jobs agenda', () => {
  it('summarises confirmed visits once per day and links only consecutive visible stops', async () => {
    const jobs = ['Tap 1', 'Tap 2', 'Tap 3', 'Tap 4', 'Tap 5', 'Tap 6'].map((title, i) => ({
      id: String(i), title, status: i < 2 ? 'COMPLETED' : 'UPCOMING',
      scheduledAt: new Date(2025, 0, i === 5 ? 16 : 15, 8 + i).toISOString(),
      customerName: i === 3 ? 'Sam' : 'Alex',
    }))
    mockApi.get.mockResolvedValue({ success: true, data: { jobs } })
    const r = await render(<JobListScreen navigation={navigation} />)
    const links = () => r.root.findAllByType(ScheduleCard).map(({ props }) =>
      [props.stop, props.connectedAbove, props.connectedBelow],
    )
    expect(links()).toEqual([
      [3, false, true], [4, true, true], [5, true, false], [1, false, false],
    ])
    expect(r.root.findAllByType(StopNumber).every(n => n.props.muted)).toBe(true)
    expect(texts(r).filter(text => text === 'Confirmed')).toHaveLength(2)
    expect(r.root.findAllByProps({ accessibilityLabel: 'Wed 15 Jan, 3 jobs, Confirmed' }).length).toBeGreaterThan(0)
    for (const card of r.root.findAllByType(ScheduleCard)) {
      expect(card.findAll(n => n.props.accessibilityRole === 'button' &&
        n.props.accessibilityLabel?.endsWith(', Confirmed')).length).toBeGreaterThan(0)
    }

    await act(async () => pressableByLabel(r, 'Search jobs').props.onPress())
    await act(async () => r.root.findByType(SearchField).props.onChangeText('Alex'))
    expect(links()).toEqual([[3, false, false], [5, false, false], [1, false, false]])
  })

  it('keeps the date and original stop number when filtering a multi-job day to one job', async () => {
    const date = new Date(2035, 0, 15, 8, 0)
    const jobs = ['First visit', 'Tap service', 'Hot water service'].map((title, index) => ({
      id: String(index), title, status: 'UPCOMING',
      scheduledAt: new Date(date.getTime() + index * 3600000).toISOString(),
    }))
    mockApi.get.mockResolvedValue({ success: true, data: { jobs } })
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(texts(r)).toContain('3 jobs')
    expect(texts(r)).toContain('Mon 15 Jan')
    await act(async () => pressableByLabel(r, 'Search jobs').props.onPress())
    await act(async () => r.root.findByType(SearchField).props.onChangeText('Tap service'))
    expect(texts(r)).toContain('Mon 15 Jan')
    expect(texts(r)).not.toContain('1 job')
    expect(texts(r)).toContain('1 job found')
    expect(r.root.findAll(node =>
      node.props.accessibilityRole === 'button' &&
      node.props.accessibilityLabel?.includes('Stop 2, Tap service, 15 Jan 2035'),
    ).length).toBeGreaterThan(0)
  })

  it('keeps unscheduled work accessible and opens its detail', async () => {
    const job = { id: 'j-unscheduled', title: 'Inspect pump', status: 'UPCOMING', scheduledAt: null }
    mockApi.get.mockResolvedValue({ success: true, data: { jobs: [job] } })
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(texts(r)).toContain('Unscheduled')
    const row = r.root.findAll(n =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityLabel?.includes('Inspect pump, Unscheduled'),
    )[0]
    await act(async () => { row.props.onPress() })
    expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: job.id })
  })

  it('highlights an active COMMUTING job with sibling Directions & Call actions alongside an upcoming Next job', async () => {
    const now = Date.now()
    const in80Min = new Date(now + 80 * 60 * 1000).toISOString()
    const in120Min = new Date(now + 120 * 60 * 1000).toISOString()

    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        jobs: [
          {
            id: 'j-next',
            title: 'Kitchen Sink Leaking Repair',
            address: '12 Ann St, Fortitude Valley QLD 4006',
            customerName: 'Sarah Jenkins',
            customerPhone: '0412 000 111',
            status: 'UPCOMING',
            scheduledAt: in80Min,
            estimatedDurationMin: 60,
          },
          {
            id: 'j-active',
            title: 'Install Bathroom Shower Head',
            address: '88 Queen St, Brisbane City QLD 4000',
            customerName: 'Tom Reilly',
            customerPhone: '0412 999 888',
            status: 'COMMUTING',
            scheduledAt: in120Min,
            estimatedDurationMin: 45,
          },
        ],
      },
    })

    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any)

    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(<JobListScreen navigation={navigation} />, scheme)
      expect(hasText(r, 'Kitchen Sink Leaking Repair')).toBe(true)
      expect(hasText(r, 'Install Bathroom Shower Head')).toBe(true)
      expect(hasText(r, 'Fortitude Valley · Sarah Jenkins')).toBe(true)
      expect(hasText(r, 'Brisbane City · Tom Reilly')).toBe(true)
      expect(hasText(r, '45 min')).toBe(true)
      expect(hasText(r, 'On the way')).toBe(true)
      expect(hasText(r, 'Confirmed')).toBe(true)
      const markers = r.root.findAllByType(StopNumber)
      expect(markers.some(marker => marker.props.current)).toBe(true)
      expect(markers.every(marker => !marker.props.muted)).toBe(true)

      // Quick actions appear on the active job and invoke maps / tel links
      const directionsBtn = pressableByLabel(r, 'Directions to Brisbane City')
      const callBtn = pressableByLabel(r, 'Call Tom Reilly')
      expect(directionsBtn).toBeDefined()
      expect(callBtn).toBeDefined()

      await act(async () => {
        directionsBtn.props.onPress()
        callBtn.props.onPress()
      })
      expect(openUrlSpy).toHaveBeenCalledWith(expect.stringContaining('88%20Queen%20St'))
      expect(openUrlSpy).toHaveBeenCalledWith('tel:0412999888')
    }

    openUrlSpy.mockRestore()
  })

  it('shows Emergency and Waiting to sync badges and live search match count', async () => {
    const soon = new Date(Date.now() + 45 * 60 * 1000).toISOString()
    mockQueue = [{ id: 'q1', action: 'UPDATE_STATUS', payload: { jobId: 'j-urgent' } }]
    mockApi.get.mockResolvedValue({
      success: true,
      data: {
        jobs: [
          {
            id: 'j-urgent',
            title: 'Burst main water pipe',
            address: '4 Park Rd, Milton QLD 4064',
            customerName: 'Alex Brown',
            status: 'IN_PROGRESS',
            urgency: 'EMERGENCY',
            scheduledAt: soon,
            estimatedDurationMin: 90,
          },
          {
            id: 'j-regular',
            title: 'Tap washer swap',
            address: '10 Main St, Paddington QLD 4064',
            customerName: 'Kim Lee',
            status: 'UPCOMING',
            scheduledAt: soon,
            estimatedDurationMin: 30,
          },
        ],
      },
    })

    const r = await render(<JobListScreen navigation={navigation} />)
    expect(hasText(r, 'Emergency')).toBe(true)
    expect(hasText(r, 'Waiting to sync')).toBe(true)

    // Open search and filter
    const searchBtn = pressableByLabel(r, 'Search jobs')
    await act(async () => {
      searchBtn.props.onPress()
    })
    const searchField = r.root.findByType(SearchField)
    await act(async () => {
      searchField.props.onChangeText('Milton')
    })
    expect(hasText(r, '1 job found')).toBe(true)
    expect(hasText(r, 'Burst main water pipe')).toBe(true)
    expect(hasText(r, 'Tap washer swap')).toBe(false)
  })

  it('renders card-shaped SkeletonCard placeholders while loading', async () => {
    mockApi.get.mockReturnValue(new Promise(() => {}))
    const r = await render(<JobListScreen navigation={navigation} />)
    expect(r.root.findAllByType(SkeletonCard).length).toBeGreaterThanOrEqual(3)
  })
})
