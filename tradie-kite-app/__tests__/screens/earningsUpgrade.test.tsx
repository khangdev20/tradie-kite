import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { SegmentedControl, SkeletonList, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'
import { EarningsChart } from '../../src/screens/earnings/EarningsChart'
import { earningsSeries } from '../../src/screens/earnings/earningsSeries'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/utils/dates', () => ({ formatAEST: () => '2026-12-29' }))

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))

let mockRole: 'owner' | 'manager' | 'tradie' = 'owner'
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ profileContext: { activeProfile: { id: 'p1', orgId: 'o1', orgName: 'Dave Plumbing', role: mockRole } } }),
}))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
const body = (data: unknown) => Promise.resolve({ success: true, data })
const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []
const monthDays = (count: number, earnings: Record<number, number>) =>
  Array.from({ length: count }, (_, i) => ({ label: String(i + 1), amount: earnings[i + 1] ?? 0 }))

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
    (n) => (n.props.accessibilityLabel === label || n.props.label === label) && typeof n.props.onPress === 'function',
  )
  if (!matches.length) throw new Error(`No pressable found for "${label}"`)
  return matches[0]
}
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    byLabel(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockRole = 'owner'
  mockApi.get.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0065: EarningsScreen upgrade', () => {
  it('F12 refreshes an open earnings week at Sydney midnight without reloading invoice history', async () => {
    const midnight = Date.parse('2026-10-04T13:00:00Z')
    jest.useFakeTimers({ now: midnight - 100 })
    try {
      mockApi.get.mockImplementation((url: string) => {
        if (url.startsWith('/earnings/stats')) return body({ totalEarned: Date.now() < midnight ? 11000 : 22000 })
        return body({ invoices: [], payouts: [] })
      })
      let r!: Renderer
      await act(async () => {
        r = ReactTestRenderer.create(<ThemeProvider scheme="light"><EarningsScreen navigation={navigation} /></ThemeProvider>)
      })
      live.push(r)
      await act(async () => { r.root.findByType(SegmentedControl).props.onChange('week') })
      expect(hasText(r, '$110.00')).toBe(true)
      await act(async () => { jest.advanceTimersByTime(200) })
      expect(hasText(r, '$220.00')).toBe(true)
      expect(hasText(r, '$110.00')).toBe(false)
      expect(mockApi.get.mock.calls.filter(([url]) => url.startsWith('/invoices'))).toHaveLength(1)
    } finally {
      jest.useRealTimers()
    }
  })

  it('F13 ranks all pages by payment or issue time before choosing three recent invoices', async () => {
    const base = { totalCents: 11000, createdAt: '2026-12-25T01:00:00Z', timeZone: 'Australia/Sydney' }
    const newer = Array.from({ length: 100 }, (_, i) => ({
      ...base, id: String(i), invoiceNumber: 'NEW-' + i, status: i < 50 ? 'DRAFT' : 'VOID',
    }))
    const old = { ...base, createdAt: '2026-10-01T00:00:00Z' }
    const paid = { ...old, id: 'p', invoiceNumber: 'INV-P', status: 'PAID', paidAt: '2026-12-29T02:00:00Z' }
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/earnings/stats')) return body({ totalEarned: 11000, chartData: monthDays(31, { 29: 11000 }) })
      if (url === '/invoices?limit=100') return body({ invoices: newer, meta: { nextCursor: 'next' } })
      if (url === '/invoices?limit=100&cursor=next') return body({ invoices: [
        { ...old, id: 'a', invoiceNumber: 'INV-A', status: 'SENT' },
        { ...old, id: 'b', invoiceNumber: 'INV-B', status: 'OVERDUE', sentAt: '2026-12-10T00:00:00Z' },
        { ...old, id: 'c', invoiceNumber: 'INV-C', status: 'SENT', sentAt: '2026-12-28T00:00:00Z' },
        paid,
      ] })
      return body({ payouts: [] })
    })
    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(texts(r).filter(text => /^(INV-|NEW-)/.test(text))).toEqual(['INV-P', 'INV-C', 'INV-B'])
    await press(r, 'INV-P, $110.00, Paid Tue 29 Dec')
    expect(navigation.navigate).toHaveBeenCalledWith('Invoices', expect.objectContaining({
      screen: 'InvoiceDetail', params: { invoice: paid },
    }))
  })

  it('F13 refreshes Recent after a payment and ignores a late result from before leaving', async () => {
    let resolve!: (result: unknown) => void
    const first = new Promise(done => { resolve = done })
    const events: Record<string, () => void> = {}
    const nav = { ...navigation, addListener: (event: string, fn: () => void) => { events[event] = fn } }
    let reads = 0
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/earnings/stats')) return body({ totalEarned: reads ? 11000 : 0 })
      if (url.startsWith('/invoices')) return ++reads === 1 ? first : body({ invoices: [{
        id: 'p', invoiceNumber: 'INV-PAID', totalCents: 11000, status: 'PAID',
        createdAt: '2026-09-01T00:00:00Z', paidAt: '2026-12-29T00:00:00Z',
      }] })
      return body({ payouts: [] })
    })
    const r = await render(<EarningsScreen navigation={nav} />)
    await act(async () => { events.focus() })
    expect(reads).toBe(1)
    await act(async () => { events.blur(); events.focus() })
    await act(async () => { resolve({ success: true, data: { invoices: [] } }) })
    expect(hasText(r, 'INV-PAID')).toBe(true)
    expect(reads).toBe(2)
  })

  it('shows Ex-GST / GST breakdown, supports tap-to-inspect chart bars, and opens Recent invoice detail + shortcuts', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/earnings/stats')) {
        return body({
          period: 'month',
          totalEarned: 110000,
          netEarned: 100000,
          gstCollected: 10000,
          jobsCount: 2,
          avgJobValue: 55000,
          pendingPayout: 33000,
          chartData: monthDays(31, { 18: 40000, 21: 70000 }),
        })
      }
      if (url === '/earnings/payouts') return body({ payouts: [] })
      if (url.startsWith('/invoices')) {
        return body({
          invoices: [
            {
              id: 'inv-1',
              invoiceNumber: 'INV-0099',
              customerName: 'Tom Reilly',
              status: 'PAID',
              subtotalCents: 100000,
              gstCents: 10000,
              totalCents: 110000,
              jobId: 'j1',
              createdAt: '2026-12-20T00:00:00.000Z',
              dueAt: null,
              paidAt: '2026-12-21T12:00:00',
            },
          ],
        })
      }
      return body({})
    })

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Ex-GST $1,000.00 · GST $100.00')).toBe(true)
    expect(r.root.findAllByProps({ accessibilityLabel: 'Peak $1,100.00' }).length).toBeGreaterThan(0)
    expect(hasText(r, 'Tom Reilly')).toBe(true)
    expect(hasText(r, 'INV-0099')).toBe(true)

    await press(r, '15–21 Dec, $1,100.00')
    expect(hasText(r, '15–21 Dec · $1,100.00')).toBe(true)
    expect(r.root.findAllByProps({ accessibilityLabel: 'Peak $700.00' }).length).toBeGreaterThan(0)
    await press(r, 'Mon 21 Dec, $700.00')
    expect(hasText(r, 'Mon 21 Dec · $700.00')).toBe(true)
    await press(r, 'Mon 21 Dec, $700.00')
    expect(hasText(r, '15–21 Dec · $1,100.00')).toBe(true)
    await press(r, 'Back to full month')
    expect(hasText(r, 'December 2026')).toBe(true)
    expect(mockApi.get.mock.calls.filter(([url]) => url.startsWith('/earnings/stats'))).toHaveLength(1)

    // Shortcuts navigate to Expenses, TaxReport, and PayoutSetup
    await press(r, 'Expenses, track bills and GST')
    expect(navigation.navigate).toHaveBeenCalledWith('Expenses')

    await press(r, 'Tax and BAS report')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')

    await press(r, 'Payout settings')
    expect(navigation.navigate).toHaveBeenCalledWith('PayoutSetup')

    // Tapping a recent invoice opens InvoiceDetail
    await press(r, 'Tom Reilly, $1,100.00, INV-0099 · Paid Mon 21 Dec')
    expect(navigation.navigate).toHaveBeenCalledWith(
      'Invoices',
      expect.objectContaining({
        screen: 'InvoiceDetail',
        initial: false,
        params: expect.objectContaining({ invoice: expect.objectContaining({ id: 'inv-1' }) }),
      }),
    )
  })

  it('shows honest EmptyState on initial stats failure instead of fake $0.00, and recovers on Try again', async () => {
    let attempts = 0
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/earnings/stats')) {
        attempts += 1
        if (attempts === 1) return Promise.reject(new Error('Server unreachable'))
        return body({
          period: 'month',
          totalEarned: 0,
          jobsCount: 0,
          avgJobValue: 0,
          pendingPayout: 0,
          chartData: [{ label: '1', amount: 0 }],
        })
      }
      if (url === '/earnings/payouts') return body({ payouts: [] })
      return body({ invoices: [] })
    })

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Couldn’t load earnings')).toBe(true)
    expect(hasText(r, '$0.00')).toBe(false)

    await press(r, 'Try again')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(hasText(r, '$0.00')).toBe(true)
    expect(hasText(r, 'No paid invoices in this period')).toBe(true)
  })

  it('gates shortcuts by role (manager sees Expenses only; tradie sees neither) and renders SkeletonList while payouts load', async () => {
    mockApi.get.mockImplementation((url: string) => {
      if (url.startsWith('/earnings/stats')) {
        return body({
          period: 'month',
          totalEarned: 50000,
          jobsCount: 1,
          avgJobValue: 50000,
          pendingPayout: 0,
          chartData: [{ label: '1', amount: 50000 }],
        })
      }
      if (url === '/earnings/payouts') return new Promise(() => {})
      return body({ invoices: [] })
    })

    // Owner sees SkeletonList while payouts load
    const ownerView = await render(<EarningsScreen navigation={navigation} />, 'dark')
    expect(ownerView.root.findAllByType(SkeletonList).length).toBeGreaterThan(0)
    expect(hasText(ownerView, 'Expenses')).toBe(true)
    expect(hasText(ownerView, 'Tax & BAS')).toBe(true)

    // Manager sees Expenses, not Tax & BAS or Payout settings
    mockRole = 'manager'
    const managerView = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(managerView, 'Expenses')).toBe(true)
    expect(hasText(managerView, 'Tax & BAS')).toBe(false)
    expect(hasText(managerView, 'Payout settings')).toBe(false)

    // Tradie sees neither shortcut
    mockRole = 'tradie'
    const tradieView = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(tradieView, 'Expenses')).toBe(false)
    expect(hasText(tradieView, 'Tax & BAS')).toBe(false)

    // Period switch triggers new fetch
    const seg = tradieView.root.findByType(SegmentedControl)
    await act(async () => {
      seg.props.onChange('week')
    })
    expect(mockApi.get).toHaveBeenCalledWith('/earnings/stats?period=week')
  })
})

it('hides stale totals during rapid period changes, and exposes each day via large controls', async () => {
  let finishWeek!: (result: unknown) => void
  const week = new Promise((resolve) => {
    finishWeek = resolve
  })
  const stats = {
    totalEarned: 4500,
    chartData: monthDays(31, { 1: 3000, 7: 1500 }),
  }
  mockApi.get.mockImplementation((url: string) =>
    url.endsWith('week') ? week : url.endsWith('year') ? body({ ...stats, totalEarned: 9100 }) : body(stats),
  )
  const r = await render(<EarningsScreen navigation={navigation} />)
  expect(hasText(r, 'Ex-GST')).toBe(false)
  await press(r, 'Next bar')
  expect(hasText(r, '1–7 Dec · $45.00')).toBe(true)
  await press(r, '1–7 Dec, $45.00')
  await press(r, 'Next bar')
  expect(hasText(r, 'Tue 1 Dec · $30.00')).toBe(true)
  await press(r, 'Previous bar')
  expect(hasText(r, 'Mon 7 Dec · $15.00')).toBe(true)
  const change = (value: 'week' | 'year') =>
    act(async () => {
      r.root.findByType(SegmentedControl).props.onChange(value)
    })
  await change('week')
  expect(hasText(r, '$45.00')).toBe(false)
  await change('year')
  await act(async () => finishWeek({ data: { ...stats, totalEarned: 8000 } }))
  expect(hasText(r, '$91.00')).toBe(true)
  expect(hasText(r, '$80.00')).toBe(false)
  expect(hasText(r, 'All month')).toBe(false)
})

describe('ADR-0128: Earnings chart', () => {
  it.each([
    ['2027-02-10', 28, '22–28'],
    ['2028-02-29', 29, '29'],
    ['2026-11-30', 30, '29–30'],
    ['2026-12-31', 31, '29–31'],
  ] as const)('keeps every day and every cent for %s', (date, length, last) => {
    const points = monthDays(length, { 1: 101, 7: 202, 8: 7, [length]: 1 })
    const { bars } = earningsSeries('month', points, date)
    expect(bars.map(b => b.label)).toEqual(length === 28
      ? ['1–7', '8–14', '15–21', last]
      : ['1–7', '8–14', '15–21', '22–28', last])
    expect(bars[0].amount).toBe(303)
    expect(bars[1].amount).toBe(7)
    expect(bars.reduce((sum, bar) => sum + bar.amount, 0)).toBe(311)
    expect(bars.flatMap(b => b.days?.map(day => day.label))).toEqual(points.map(p => p.label))
  })

  it('labels the Monday to Sunday week across New Year and leaves zero days blank', async () => {
    const r = await render(<EarningsChart period="week" points={monthDays(7, { 4: 100 })} sydneyDay="2027-01-01" />)
    expect(hasText(r, '28 Dec 2026 – 3 Jan 2027')).toBe(true)
    expect(r.root.findAllByProps({ testID: 'earnings-bar' }).filter(n => typeof n.type === 'string')).toHaveLength(1)
    await press(r, 'Previous bar')
    expect(hasText(r, 'Sun 3 Jan · $0.00')).toBe(true)
    await press(r, 'Next bar')
    expect(hasText(r, 'Mon 28 Dec · $0.00')).toBe(true)
  })

  it('lets a tradie return from a single empty leap day without showing a false peak', async () => {
    const r = await render(<EarningsChart period="month" points={monthDays(29, { 1: 101 })} sydneyDay="2028-02-29" />)
    await press(r, '29 Feb, $0.00')
    expect(hasText(r, 'No paid invoices in this range')).toBe(true)
    expect(r.root.findAllByProps({ testID: 'earnings-bar' })).toHaveLength(0)
    await press(r, 'Back to full month')
    expect(hasText(r, 'February 2028')).toBe(true)
  })

  it('exposes all twelve months, including zero months, via the large controls', async () => {
    const points = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map(label =>
      ({ label, amount: label === 'Dec' ? 18731 : 0 }))
    const r = await render(<EarningsChart period="year" points={points} sydneyDay="2026-12-29" />, 'dark')
    await press(r, 'Previous bar')
    expect(hasText(r, 'December · $187.31')).toBe(true)
    await press(r, 'Next bar')
    expect(hasText(r, 'January · $0.00')).toBe(true)
  })
})
