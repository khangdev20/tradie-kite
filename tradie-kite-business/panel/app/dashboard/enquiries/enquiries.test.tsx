import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import { EnquiryInbox } from './EnquiryInbox'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const enquiry = {
  id: uuid('1'), siteId: uuid('2'), kind: 'booking', name: 'Sarah K.', phone: '0431 220 118',
  status: 'new', source: 'website', pagePath: '/', preferredTime: null, photoCount: 2,
  createdAt: '2026-12-03T00:00:00Z', repliedAt: null, messagePreview: 'Hot water unit is leaking in the laundry',
}
const detail = { ...enquiry, message: 'Hot water unit is leaking in the laundry. Water pooling under it.', email: null, customerId: null, jobId: null, closedReason: null, photos: [] }

function mockFetch(handler: (url: string, init?: RequestInit) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const r = handler(url, init)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><EnquiryInbox /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Enquiries', () => {
  it('filled: real list with messagePreview and full message, no suburb, no Sample data', async () => {
    mockFetch((url) => {
      if (/\/v1\/enquiries\/[0-9a-f-]+$/.test(url)) return ok(detail)
      if (url.includes('/v1/enquiries')) return ok({ items: [enquiry], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah K.').length).toBeGreaterThan(0))
    // messagePreview in the row (ADR-0042 B3).
    expect(screen.getAllByText('Hot water unit is leaking in the laundry').length).toBeGreaterThan(0)
    // Full message from the detail fetch.
    await waitFor(() => expect(screen.getByText(/Water pooling under it/)).toBeTruthy())
    // Suburb stays removed (ADR-0042 §6): no Paddington-style suburb text invented.
    expect(screen.queryByText(/Paddington/)).toBeNull()
  })

  it('filter sends the status to the server', async () => {
    const fn = mockFetch((url) => {
      if (/\/v1\/enquiries\/[0-9a-f-]+$/.test(url)) return ok(detail)
      if (url.includes('/v1/enquiries')) return ok({ items: [enquiry], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Job created' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Job created' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => /\/v1\/enquiries\?.*status=booked/.test(String(u)))
      expect(call).toBeTruthy()
    })
  })

  it('confirms an accept, preserves its key after a lost response and links to the booked job', async () => {
    const jobId = uuid('3')
    let attempts = 0
    const fn = mockFetch((url) => {
      if (url.endsWith('/accept')) {
        attempts++
        return attempts === 1
          ? { status: 503, body: { error: 'Try again', code: 'CORE_UNREACHABLE' } }
          : ok({ status: 'booked', customerId: uuid('4'), jobId })
      }
      if (/\/v1\/enquiries\/[0-9a-f-]+$/.test(url)) return ok(detail)
      return ok({ items: [enquiry], nextCursor: null })
    })
    renderPage()
    const add = await screen.findByRole('button', { name: 'Add to my jobs' })
    add.focus()
    fireEvent.click(add)
    const dialog = screen.getByRole('alertdialog', { name: 'Add this enquiry to your jobs?' })
    expect(dialog.textContent).toContain('Sarah K.')
    expect(document.activeElement?.textContent).toBe('Add job')

    fireEvent.click(screen.getByRole('button', { name: 'Add job' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Try again')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add job' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add job' }))
    const link = await screen.findByRole('link', { name: 'View job in Schedule' })
    expect(link.getAttribute('href')).toBe(`/dashboard/schedule#job-${jobId}`)
    expect(document.activeElement).toBe(link)
    expect(link.closest('[role=status]')?.textContent).toContain('Job created')
    const requests = fn.mock.calls.filter(([url]) => url.endsWith('/accept'))
    const keys = requests.map(([, init]) => new Headers(init?.headers).get('Idempotency-Key'))
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBeTruthy()
    expect(keys[1]).toBe(keys[0])
  })

  it('empty', async () => {
    mockFetch(() => ok({ items: [], nextCursor: null }))
    renderPage()
    await screen.findByText('No enquiries yet')
    expect(screen.queryByRole('list')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Job created' }))
    await screen.findByText('No converted enquiries')
    expect(screen.queryByText('No enquiries yet')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show all enquiries' }))
    await screen.findByText('No enquiries yet')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add first enquiry' }))
  })

  it('supports manual enquiry creation, reply, quote draft, and owner share link without a website', async () => {
    const manualEnquiry = { ...enquiry, siteId: null, intakeChannel: 'panel_link', suburb: 'Newstead' }
    const manualDetail = { ...detail, siteId: null, intakeChannel: 'panel_link', suburb: 'Newstead', quoteId: null }
    mockFetch((url, init) => {
      if (url === '/v1/intake-link') {
        return ok({ enabled: true, key: 'k'.repeat(24), version: 1, url: 'https://panel.example.test/request/' + 'k'.repeat(24), rotatedAt: '2027-01-01T00:00:00Z' })
      }
      if (url.endsWith('/quote') && init?.method === 'POST') {
        return ok({ status: 'quoted', quoteId: uuid('9'), customerId: uuid('8') })
      }
      if (url === '/v1/enquiries' && init?.method === 'POST') {
        return { status: 201, body: { id: uuid('8'), status: 'new', intakeChannel: 'panel_manual', createdAt: '2027-01-01T00:00:00Z' } }
      }
      if (/\/v1\/enquiries\/[0-9a-f-]+$/.test(url)) return ok(manualDetail)
      return ok({ items: [manualEnquiry], nextCursor: null })
    })
    renderPage()
    expect((await screen.findAllByText(/TradieKite link/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Newstead/).length).toBeGreaterThan(0)

    // Create quote draft button wired (F04).
    fireEvent.click(await screen.findByRole('button', { name: 'Create quote' }))
    fireEvent.change(screen.getByLabelText(/Labour amount/), { target: { value: '125.50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('Quote draft created from enquiry.')
    expect(screen.getByRole('link', { name: 'Open linked quote' }).getAttribute('href')).toContain(uuid('9'))

    // Owner share link dialog loads without Website Add-on.
    fireEvent.click(screen.getByRole('button', { name: 'Share request link' }))
    await screen.findByText(/Active · Version 1/)
    expect(screen.getByText(/https:\/\/panel\.example\.test\/request\//)).toBeTruthy()
  })

  it('does not offer a booking from an unavailable or redacted enquiry', async () => {
    mockFetch(url => url.endsWith(enquiry.id)
      ? ok({ ...detail, name: null, phone: null })
      : ok({ items: [{ ...enquiry, name: null, phone: null, messagePreview: null }], nextCursor: null }))
    renderPage()
    await screen.findByText(/Contact details have been removed/)
    expect(screen.queryByText(/Water pooling under it/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add to my jobs' })).toBeNull()
  })

  it('opens a single enquiry on mobile and returns to its row', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    mockFetch(url => url.endsWith(enquiry.id) ? ok(detail) : ok({ items: [enquiry], nextCursor: null }))
    renderPage()
    const row = await screen.findByRole('button', { name: /Sarah K/ })
    expect(screen.queryByRole('button', { name: 'Add to my jobs' })).toBeNull()
    fireEvent.click(row)
    await screen.findByText(/Water pooling under it/)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Sarah K.' }))
    expect(screen.queryByRole('list')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to enquiries' }))
    await waitFor(() => expect(document.activeElement).toBe(row))
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/enquiries': [{ items: [enquiry], nextCursor: null }, /Water pooling under it/],
    }, {
      [`/v1/enquiries/${enquiry.id}`]: detail,
    })
  })
})
