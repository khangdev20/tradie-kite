import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { expectRetryRecovery } from './retry-test-helper'
import OverviewPage from './page'

let role: 'owner' | 'manager' = 'owner'
let websiteAddonEnabled = false
vi.mock('../panel-session', () => ({
  usePanelSession: () => ({
    accountId: 'a', profileId: 'p', orgId: 'o', role,
    websiteAddonEnabled,
    expiresAt: '2026-12-04T00:00:00Z',
  }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const money = {
  owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455,
  nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 99600,
  expectedNext30Cents: 540000, expectedNext30Count: 6, afterBasCents: 1148400,
  paidPreviousMonthToDateCents: 1095000, owedCount: 7, overdueCount: 2,
}
const core = {
  money,
  today: [{ jobId: uuid('1'), title: 'Hot water', suburb: 'Paddington', scheduledAt: '2026-12-03T07:30:00Z', status: 'COMPLETED', profileId: uuid('2'), profileName: 'Dave' }],
  needsAttention: [{ kind: 'invoice_overdue', id: uuid('3'), label: 'Invoice INV-1 is overdue', detail: 'Hamilton Cafe · $640 owing' }],
  recentPayments: [{ invoiceId: uuid('4'), amountCents: 28600, paidAt: '2026-12-03T00:00:00Z', customerName: 'Sarah K.', invoiceNumber: 'INV 1042', method: 'card' }],
}
const native = {
  enquiriesNew: 1, enquiriesTotal: 9, enquiriesThisMonth: 4,
  websiteEnabled: false, viewsLast7Days: 0, sitesLive: 0, viewsThisMonth: 0, requestsThisMonth: 0, lastPublishedAt: null,
}
const nativeWithWebsite = {
  enquiriesNew: 1, enquiriesTotal: 9, enquiriesThisMonth: 4,
  websiteEnabled: true, viewsLast7Days: 40, sitesLive: 1, viewsThisMonth: 320, requestsThisMonth: 12, lastPublishedAt: '2026-12-02T00:00:00Z',
}
const overview = { core, native }
const reports = {
  period: 'quarter', revenueCents: 3505000, jobsCount: 118, averageJobCents: 29500, repeatRate: 0.41,
  weeklyRevenueCents: [182000, 214000], basGstCollectedCents: 318636, basGstOnExpensesCents: 41200, exclusions: [],
  from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 3855500, weeklySalesInclGstCents: [200200, 235400],
  bas: { from: '2026-10-01', to: '2026-12-05', salesInclGstCents: 3855500, gstCollectedCents: 318636, gstOnExpensesCents: 41200, basGstToPayCents: 277436 },
  previous: { from: '2026-07-01', to: '2026-09-05', revenueCents: 3075000, jobsCount: 101, averageJobCents: 30450, repeatRate: 0.37 },
  byProfile: [],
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
function defaultHandler(customOverview: unknown = overview, customReports: { body?: unknown; status?: number } = { body: reports }) {
  return (url: string) => (url.includes('/reports') ? customReports : { body: customOverview })
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><OverviewPage /></QueryClientProvider>)
}
beforeEach(() => { role = 'owner'; websiteAddonEnabled = false })
afterEach(() => vi.unstubAllGlobals())

describe('Overview (ADR-0182 Stitch Field-Clarity)', () => {
  it('standalone Panel: shows Owner KPI strip, weekly revenue chart, tasks, money summary, and omits website card', async () => {
    mockFetch(defaultHandler())
    renderPage()
    await waitFor(() => expect(screen.getByText('Paid this month')).toBeTruthy())
    await waitFor(() => expect(screen.getByText('$35,050.00')).toBeTruthy())
    expect(screen.getByRole('heading', { name: 'Weekly revenue (Ex GST)' })).toBeTruthy()
    expect(screen.getByText('View weekly table')).toBeTruthy()
    expect(screen.getByText('Up 14% on the same period last month')).toBeTruthy()
    expect(screen.getByText('Expected next 30 days')).toBeTruthy()
    expect(screen.getByText('Includes overdue invoices')).toBeTruthy()
    expect(screen.getByText('Hamilton Cafe · $640 owing')).toBeTruthy()
    expect(screen.getByText(/INV 1042 · Card/)).toBeTruthy()
    expect(screen.getByText('1 new enquiry')).toBeTruthy()
    expect(screen.getByText('4 received this month')).toBeTruthy()
    expect(screen.queryByText('Your website')).toBeNull()
    expect(screen.queryByText('Visits this month')).toBeNull()
  })

  it('empty: no jobs, no tasks, no payments, no new enquiries', async () => {
    mockFetch(defaultHandler({
      core: { money, today: [], needsAttention: [], recentPayments: [] },
      native: { ...native, enquiriesNew: 0 },
    }))
    renderPage()
    await waitFor(() => expect(screen.getByText('No jobs scheduled today.')).toBeTruthy())
    expect(screen.getByText('No follow-ups pending.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Recent payments' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Needs attention' })).toBeNull()
  })

  it('opens a job on its local calendar day and keeps Needs attention jump target focusable', async () => {
    const job = { ...core.today[0], scheduledAt: '2026-12-03T22:30:00Z', profileName: null, profileId: null, status: 'SCHEDULED' }
    mockFetch(defaultHandler({ ...overview, core: { ...core, today: [job] } }))
    renderPage()
    const link = await screen.findByRole('link', { name: /Hot water.*Paddington.*Unassigned/ })
    expect(link.getAttribute('href')).toBe(`/dashboard/schedule?day=2026-12-04#job-${job.jobId}`)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Weekly revenue (Ex GST)' })).toBeTruthy())
    const headings = screen.getAllByRole('heading', { level: 2 }).map(el => el.textContent)
    expect(headings).toEqual(['Weekly revenue (Ex GST)', 'Needs attention', "Today's schedule", 'Money (AUD)'])
    const destination = screen.getByRole('region', { name: 'Needs attention' })
    expect(screen.getByRole('link', { name: 'Needs attention' }).getAttribute('href')).toBe('#' + destination.id)
    expect(destination.tabIndex).toBe(-1)
  })

  it('isolates Reports failures so Today schedule and Needs attention still load', async () => {
    mockFetch(defaultHandler(overview, { status: 500, body: { error: { message: 'Reports offline' } } }))
    renderPage()
    await screen.findByText('Hot water')
    expect(screen.getByText('Hamilton Cafe · $640 owing')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Couldn’t load period revenue summary/)).toBeTruthy())
  })

  it('does not warn about zero overdue or infer publication status without history', async () => {
    mockFetch(defaultHandler({
      core: { ...core, money: { ...money, overdueCents: 0, overdueCount: 0 }, needsAttention: [] },
      native: { ...native, lastPublishedAt: null },
    }))
    renderPage()
    await screen.findByText('Nothing overdue')
    expect(screen.getByText('6 invoices due')).toBeTruthy()
    expect(screen.queryByText(/not published/i)).toBeNull()
    expect(screen.queryByText('Last published')).toBeNull()
  })

  it('hides cached owner figures and never requests Reports for managers', async () => {
    role = 'manager'
    const fetchSpy = mockFetch(defaultHandler())
    renderPage()
    await screen.findByText('Hot water')
    expect(screen.queryByText(/overdue|owing|INV 1042|Paid this month|Weekly revenue/)).toBeNull()
    expect(screen.queryByRole('link', { name: /invoice|payments/i })).toBeNull()
    const urls = fetchSpy.mock.calls.map(call => String(call[0]))
    expect(urls.some(u => u.includes('/reports'))).toBe(false)
  })

  it('offers scheduling independently of website setup', async () => {
    mockFetch(defaultHandler({ core, native: { ...native, sitesLive: 0 } }))
    renderPage()
    await screen.findByText('Hot water')
    expect(screen.getByRole('button', { name: /New job/ })).toBeTruthy()
    expect(screen.queryByText('Your website')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/overview': [overview, 'Hamilton Cafe · $640 owing'],
    })
  })

  it('shows website group only when Website Add-on is explicitly enabled and live', async () => {
    role = 'manager'
    websiteAddonEnabled = true
    mockFetch(defaultHandler({ core: { ...core, money: null, recentPayments: [] }, native: nativeWithWebsite }))
    renderPage()
    await waitFor(() => expect(screen.getByText('Hot water')).toBeTruthy())
    expect(screen.queryByText('Paid this month')).toBeNull()
    expect(screen.queryByText('Recent payments')).toBeNull()
    expect(screen.getByText('Your website')).toBeTruthy()
    expect(screen.getByText('Visits this month')).toBeTruthy()
  })
})
