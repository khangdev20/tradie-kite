import React from 'react'
import { Alert, Share, RefreshControl } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { format, subDays } from 'date-fns'
import { SkeletonCard, SkeletonList, ThemeProvider } from '@tradiemate/ui-native'
import { ScheduleCard } from '../../src/components/jobs/ScheduleCard'
import api from '../../src/services/apiService'
import { CalendarScreen } from '../../src/screens/calendar/CalendarScreen'
import { QuickJobScreen } from '../../src/screens/jobs/QuickJobScreen'
import { AddExpenseScreen } from '../../src/screens/expenses/AddExpenseScreen'
import { TaxReportScreen } from '../../src/screens/expenses/TaxReportScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLimitReached: () => false }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown = state => state) =>
    select({ profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: 'owner' } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; delete: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })
const navigation: any = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }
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
  mockApi.post.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0068: Batch 1 Daily Core screens upgrade', () => {
  describe('CalendarScreen', () => {
    it('passes the selected local day to the new job instead of defaulting to today', async () => {
      mockApi.get.mockResolvedValue({ success: true, data: { jobs: [] } })
      const r = await render(<CalendarScreen navigation={navigation} />)
      const calendar = r.root.find(n => !!n.props.dayComponent && !!n.props.current)
      await act(async () => calendar.props.onDayPress({ dateString: '2030-01-10' }))
      await press(r, 'Add job')
      expect(navigation.navigate).toHaveBeenCalledWith('Jobs', {
        screen: 'NewJob', initial: false, params: { selectedDay: '2030-01-10' },
      })
    })

    it('provides separate month buttons and keeps the screen reader month adjustment', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { jobs: [] } })
      const r = await render(<CalendarScreen navigation={navigation} />)
      const month = () => r.root.findByProps({ accessibilityRole: 'adjustable' })
      const current = format(new Date(), 'MMMM yyyy')
      expect(month().props.accessibilityLabel).toBe(current)
      await press(r, 'Next month')
      expect(month().props.accessibilityLabel).not.toBe(current)
      await press(r, 'Previous month')
      expect(month().props.accessibilityLabel).toBe(current)
      await act(async () => { month().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }) })
      expect(month().props.accessibilityLabel).not.toBe(current)
      await act(async () => { month().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }) })
      expect(month().props.accessibilityLabel).toBe(current)
    })

    it('reads the next page before deciding whether today has any jobs', async () => {
      const now = new Date().toISOString()
      const row = { id: 'second', title: 'Late page appointment', status: 'UPCOMING', scheduledAt: now }
      mockApi.get
        .mockResolvedValueOnce({ success: true, data: { jobs: [{ ...row, id: 'first', scheduledAt: null }], meta: { nextCursor: 'page-2' } } })
        .mockResolvedValueOnce({ success: true, data: { jobs: [row], meta: { nextCursor: null } } })
      const r = await render(<CalendarScreen navigation={navigation} />)
      expect(mockApi.get).toHaveBeenCalledWith('/jobs', { params: { limit: 100, cursor: 'page-2' } })
      expect(hasText(r, row.title)).toBe(true)
      expect(hasText(r, 'No jobs scheduled')).toBe(false)
    })

    it('keeps the loaded schedule on refresh failure and rejects malformed dates', async () => {
      const job = { id: 'j1', title: 'Existing appointment', status: 'UPCOMING', scheduledAt: new Date().toISOString() }
      mockApi.get.mockResolvedValueOnce({ success: true, data: { jobs: [job] } })
      const r = await render(<CalendarScreen navigation={navigation} />)
      mockApi.get.mockResolvedValueOnce({ success: true, data: { jobs: [{ ...job, scheduledAt: 'bad date' }] } })
      await act(async () => { await r.root.findByType(RefreshControl).props.onRefresh() })
      expect(hasText(r, 'Showing saved jobs')).toBe(true)
      expect(hasText(r, job.title)).toBe(true)
      expect(hasText(r, 'No jobs scheduled')).toBe(false)
    })

    it('returns to the current month even if no day in the other month was selected', async () => {
      mockApi.get.mockResolvedValueOnce({ success: true, data: { jobs: [] } })
      const r = await render(<CalendarScreen navigation={navigation} />)
      const calendar = () => r.root.find(node => typeof node.props.onDayPress === 'function' && !!node.props.dayComponent && !!node.props.current)
      await act(async () => { calendar().props.onMonthChange({ dateString: '2040-03-01' }) })
      await press(r, 'Jump to today')
      expect(calendar().props.current).toBe(format(new Date(), 'yyyy-MM-dd'))
      expect(hasText(r, 'No jobs scheduled')).toBe(true)
    })

    it('shows card skeletons while loading, honest EmptyState on error, and sorted agenda rows when loaded', async () => {
      mockApi.get.mockReturnValue(new Promise(() => {}))
      const loadingView = await render(<CalendarScreen navigation={navigation} />)
      expect(loadingView.root.findAllByType(SkeletonCard).length).toBeGreaterThan(0)
      expect(loadingView.root.findAllByType(SkeletonList).length).toBeGreaterThan(0)

      // Error shows EmptyState + Try again without Alert.alert
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      mockApi.get.mockRejectedValueOnce(new Error('offline'))
      const errorView = await render(<CalendarScreen navigation={navigation} />)
      expect(alertSpy).not.toHaveBeenCalled()
      expect(hasText(errorView, 'Couldn’t load schedule')).toBe(true)
      alertSpy.mockRestore()

      // Calendar and Jobs share the same agenda layout.
      const morning = new Date()
      morning.setHours(9, 0, 0, 0)
      const afternoon = new Date()
      afternoon.setHours(14, 30, 0, 0)

      mockApi.get.mockResolvedValue(
        body({
          jobs: [
            {
              id: 'j-late',
              title: 'Afternoon pipe check',
              address: '9 St, Bardon QLD 4065',
              customerName: 'Tom Reilly',
              status: 'UPCOMING',
              scheduledAt: afternoon.toISOString(),
              estimatedDurationMin: 45,
            },
            {
              id: 'j-early',
              title: 'Morning tap fix',
              address: '4 Rd, Paddington QLD 4064',
              customerName: 'Sarah Jenkins',
              status: 'COMMUTING',
              scheduledAt: morning.toISOString(),
              estimatedDurationMin: 60,
            },
          ],
        }),
      )

      for (const scheme of ['light', 'dark'] as const) {
        const r = await render(<CalendarScreen navigation={navigation} />, scheme)
        const all = texts(r)
        const rows = r.root.findAllByType(ScheduleCard)
        expect(rows.map(row => row.props.job.id)).toEqual(['j-early', 'j-late'])
        expect(rows.every(row => row.props.agenda && !row.props.children)).toBe(true)
        expect(all).toContain('45 min')
        expect(rows.map(row => row.props.stop)).toEqual([1, 2])
        await press(r, 'Stop 2, Afternoon pipe check, 2:30 PM, Phone time · Zone unconfirmed, 45 min, Bardon · Tom Reilly, Confirmed')
        expect(navigation.navigate).toHaveBeenCalledWith('JobDetail', { jobId: 'j-late' })
        expect(all.indexOf('Morning tap fix')).toBeLessThan(all.indexOf('Afternoon pipe check'))
        expect(hasText(r, 'Paddington · Sarah Jenkins')).toBe(true)
        expect(hasText(r, 'On the way')).toBe(true)
        expect(hasText(r, 'Confirmed')).toBe(true)
      }
    })
  })

  describe('QuickJobScreen', () => {
    it('validates inline and supports 1-tap quick schedule presets + SchedulePickerSheet', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
      const r = await render(<QuickJobScreen navigation={navigation} />)

      await press(r, 'Add Quick Job')
      expect(alertSpy).not.toHaveBeenCalled()
      expect(hasText(r, 'Enter the customer’s name.')).toBe(true)
      expect(hasText(r, 'Enter a valid phone number.')).toBe(true)
      expect(hasText(r, 'Enter the street address.')).toBe(true)
      alertSpy.mockRestore()

      await press(r, 'Schedule for Tomorrow 9am')
      expect(hasText(r, 'Tomorrow, 9:00 AM')).toBe(true)
      expect(hasText(r, 'Ends 10:00 AM · 1 hr')).toBe(true)
    })
  })

  describe('AddExpenseScreen', () => {
    it('supports 1-tap Yesterday quick date chip', async () => {
      mockApi.post.mockResolvedValue(body({ expense: { id: 'e1' } }))
      const r = await render(<AddExpenseScreen navigation={navigation} route={{} as any} />)

      await press(r, 'Set date to Yesterday')
      const expectedDate = format(subDays(new Date(), 1), 'yyyy-MM-dd')

      await act(async () => {
        r.root.find((n) => n.props.label === 'Supplier' && typeof n.props.onChangeText === 'function').props.onChangeText('Reece')
        r.root.find((n) => n.props.accessibilityLabel === 'Amount including GST' && typeof n.props.onChangeText === 'function').props.onChangeText('55.00')
      })
      await press(r, 'GST can be claimed')
      await press(r, 'Save expense')

      expect(mockApi.post).toHaveBeenCalledWith(
        '/earnings/expenses',
        expect.objectContaining({ supplier: 'Reece', spentOn: expectedDate, amountCents: 5500, gstClaimable: true }),
        expect.any(Object),
      )
    })
  })

  describe('TaxReportScreen', () => {
    it('renders SkeletonList while loading and shares BAS summary from header action', async () => {
      mockApi.get.mockReturnValue(new Promise(() => {}))
      const loadingView = await render(<TaxReportScreen navigation={navigation} route={{} as any} />)
      expect(loadingView.root.findAllByType(SkeletonList).length).toBeGreaterThan(0)

      mockApi.get.mockResolvedValue(
        body({
          period: 'quarter',
          from: '2026-10-01',
          to: '2026-12-31',
          bas: {
            salesInclGstCents: 110000,
            gstCollectedCents: 10000,
            gstOnExpensesCents: 2000,
            basGstToPayCents: 8000,
          },
          exclusions: [],
          empty: false,
        }),
      )
      const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any)
      const r = await render(<TaxReportScreen navigation={navigation} route={{} as any} />)
      await press(r, 'Share BAS summary')
      expect(shareSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining('GST to pay (BAS estimate): $80.00'),
        }),
      )
      shareSpy.mockRestore()
    })
  })
})
