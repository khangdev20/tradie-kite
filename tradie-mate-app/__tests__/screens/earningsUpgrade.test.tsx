import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { SegmentedControl, SkeletonList, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { EarningsScreen } from '../../src/screens/earnings/EarningsScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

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
          chartData: [
            { label: '1', amount: 0 },
            { label: '21', amount: 110000 },
          ],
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
              paidAt: '2026-12-21T00:00:00.000Z',
            },
          ],
        })
      }
      return body({})
    })

    const r = await render(<EarningsScreen navigation={navigation} />)
    expect(hasText(r, 'Ex-GST $1,000.00 · GST $100.00')).toBe(true)
    expect(hasText(r, 'Peak $1,100.00')).toBe(true)
    expect(hasText(r, 'Tom Reilly')).toBe(true)
    expect(hasText(r, 'INV-0099')).toBe(true)

    // Tap bar 21 -> shows Day 21 · $1,100.00 readout; tap again -> clears
    await press(r, '21, $1,100.00')
    expect(hasText(r, 'Day 21 · $1,100.00')).toBe(true)
    await press(r, '21, $1,100.00')
    expect(hasText(r, 'Tap a bar to inspect')).toBe(true)

    // Shortcuts navigate to Expenses, TaxReport, and PayoutSetup
    await press(r, 'Expenses, track bills and GST')
    expect(navigation.navigate).toHaveBeenCalledWith('Expenses')

    await press(r, 'Tax and BAS report')
    expect(navigation.navigate).toHaveBeenCalledWith('TaxReport')

    await press(r, 'Payout settings')
    expect(navigation.navigate).toHaveBeenCalledWith('PayoutSetup')

    // Tapping a recent invoice opens InvoiceDetail
    const row = r.root.find((n) => n.props.title === 'Tom Reilly' && typeof n.props.onPress === 'function')
    await act(async () => {
      row.props.onPress()
    })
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
    chartData: [
      { label: '1', amount: 3000 },
      { label: '2', amount: 1500 },
    ],
  }
  mockApi.get.mockImplementation((url: string) =>
    url.endsWith('week') ? week : url.endsWith('year') ? body({ ...stats, totalEarned: 9100 }) : body(stats),
  )
  const r = await render(<EarningsScreen navigation={navigation} />)
  expect(hasText(r, 'Ex-GST')).toBe(false)
  await press(r, 'Next bar')
  expect(hasText(r, 'Day 1 · $30.00')).toBe(true)
  await press(r, 'Previous bar')
  expect(hasText(r, 'Day 2 · $15.00')).toBe(true)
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
})
