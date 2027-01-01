import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import InsightsMoneyPage from './page'
import DigestPage from '../digest/page'

let role: 'owner' | 'manager' = 'owner'
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({
    accountId: 'a',
    profileId: 'p',
    orgId: 'o',
    orgName: 'Mitchell Trade Services',
    role,
    timezone: 'Australia/Brisbane',
    expiresAt: '2027-01-02T00:00:00Z',
  }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`

const profitability = {
  period: 'quarter',
  from: '2026-10-01',
  to: '2027-01-01',
  timezone: 'Australia/Brisbane',
  summary: {
    revenueCents: 385000,
    recordedCostCents: 94000,
    grossMarginCents: 291000,
    grossMarginPct: 75.6,
    jobsCount: 3,
    jobsWithCostCount: 2,
    jobsWithTimeCount: 2,
    incompleteCostCount: 1,
    incompleteTimeCount: 1,
  },
  byJobType: [
    {
      jobTypeId: uuid('a'),
      name: 'Hot water replacement',
      jobsCount: 2,
      revenueCents: 340000,
      recordedCostCents: 82000,
      grossMarginCents: 258000,
      grossMarginPct: 75.9,
      avgQuotedMinutes: 120,
      avgActualMinutes: 120,
      incompleteCostCount: 1,
      incompleteTimeCount: 1,
    },
  ],
}

const suburbs = {
  period: 'quarter',
  from: '2026-10-01',
  to: '2027-01-01',
  timezone: 'Australia/Brisbane',
  suburbs: [
    {
      suburb: 'Paddington',
      jobsCount: 2,
      revenueCents: 340000,
      avgJobCents: 170000,
      avgTravelMinutes: 18,
      avgActualMinutes: 120,
      incompleteTimeCount: 1,
    },
  ],
  unassignedSuburbJobsCount: 1,
}

const digest = {
  weekStart: '2026-12-21',
  weekEnd: '2026-12-27',
  timezone: 'Australia/Brisbane',
  generatedAt: '2027-01-01T00:00:00.000Z',
  summary: {
    paidLastWeekCents: 542000,
    jobsCompletedLastWeek: 8,
    estimatedBasSetAsideCents: 435800,
    overdueCents: 128000,
    overdueCount: 2,
  },
  basNote: 'Estimated from paid invoices and active expenses in your business timezone. Guide only, not tax advice.',
  priorities: [
    {
      id: 'digest:overdue',
      kind: 'overdue_invoices',
      title: '2 overdue invoices ($1,280 AUD)',
      detail: 'Follow up open balances so cash lands this week.',
      actionLabel: 'Review overdue invoices',
      href: '/dashboard/payments',
    },
  ],
}

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string) => {
    const r = handler(url)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderWithQuery(node: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}

beforeEach(() => { role = 'owner' })
afterEach(() => vi.unstubAllGlobals())

describe('ADR-0173 Wave 4 · Insights & Monday Digest', () => {
  it('renders live profitability, incomplete cost/time disclosure, suburbs, and digest preview for Owner', async () => {
    mockFetch((url) => {
      if (url.includes('/insights/profitability')) return { body: profitability }
      if (url.includes('/insights/suburbs')) return { body: suburbs }
      if (url.includes('/digest/latest')) return { body: digest }
      return { status: 404 }
    })

    renderWithQuery(<InsightsMoneyPage />)

    await waitFor(() => expect(screen.getByText('Hot water replacement')).toBeTruthy())
    expect(screen.getByText('Incomplete cost/time data')).toBeTruthy()
    expect(screen.getByText('Paddington')).toBeTruthy()
    expect(screen.getByText('18 min')).toBeTruthy()
    expect(screen.getByText('2 overdue invoices ($1,280 AUD)')).toBeTruthy()
    expect(screen.queryByText('Sample data')).toBeNull()
  })

  it('blocks Managers from Insights and Digest without firing financial API requests', () => {
    role = 'manager'
    const fetchSpy = mockFetch(() => ({ body: {} }))

    renderWithQuery(<InsightsMoneyPage />)
    expect(screen.getByText(/Only the business owner can view profitability insights/)).toBeTruthy()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('renders empty Monday Digest without inventing fake priority actions', async () => {
    mockFetch(() => ({ body: { ...digest, priorities: [] } }))
    renderWithQuery(<DigestPage />)
    await waitFor(() => expect(screen.getByText('All caught up this Monday')).toBeTruthy())
    expect(screen.getByText(/Guide only, not tax advice/)).toBeTruthy()
  })
})
