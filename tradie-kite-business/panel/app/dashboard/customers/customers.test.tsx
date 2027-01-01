import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import { CustomerDirectory } from './CustomerDirectory'

let query = ''
let role: 'owner' | 'manager' = 'owner'
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', timezone: 'Australia/Sydney', profileId: 'p', orgId: 'o', role, expiresAt: '2026-12-04T00:00:00Z' }),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(query) }))

const customer = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Sarah Kowalski', phone: '0431220118', suburb: 'Paddington', source: 'WEBSITE',
  jobsCount: 3, spentCents: 124000, lastJobAt: '2026-12-01T00:00:00Z',
  owedCents: 64000, overdueCents: 64000,
}
const detail = { ...customer, email: 'sarah@example.com', notes: 'Dog in yard.', address: null }
const historyJob = {
  jobId: '33333333-3333-4333-8333-333333333333', title: 'Hot water unit', status: 'COMPLETED',
  scheduledAt: '2026-11-28T00:00:00Z', completedAt: '2026-11-29T00:00:00Z',
  invoice: { id: '77777777-7777-4777-8777-777777777777', number: 'INV 1051', status: 'OVERDUE', totalCents: 79000, owedCents: 64000 },
}
// Managers get the same customer with money redacted to null (ADR-0042 D11).
const managerCustomer = { ...customer, spentCents: null, owedCents: null, overdueCents: null }
const managerDetail = { ...detail, spentCents: null, owedCents: null, overdueCents: null }
const managerJob = { ...historyJob, invoice: { ...historyJob.invoice, totalCents: null, owedCents: null } }

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => handler(url, init) }))
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><CustomerDirectory /></QueryClientProvider>)
}
beforeEach(() => { role = 'owner'; query = '' })
afterEach(() => vi.unstubAllGlobals())

describe('Customers directory', () => {
  it('filled list + balance + history from API', async () => {
    mockFetch((url) => {
      if (url.includes('/v1/customers/') && url.includes('/jobs')) return { items: [historyJob], nextCursor: null }
      if (url.includes('/v1/customers?') || url.endsWith('/v1/customers')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah Kowalski').length).toBeGreaterThan(0))
    await waitFor(() => expect(screen.getByText('Dog in yard.')).toBeTruthy())
    // History region is wired (ADR-0042 B1).
    expect(screen.getByRole('heading', { name: 'History' })).toBeTruthy()
    await waitFor(() => expect(screen.getByText('Hot water unit')).toBeTruthy())
    expect(screen.getByText(/INV 1051.*\$640.00 owing/)).toBeTruthy()
    expect(screen.getByText('$790.00')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open invoice INV 1051' }).getAttribute('href'))
      .toBe('/dashboard/payments?invoice=' + historyJob.invoice.id)
    // Owner sees the balance (owed) in the detail.
    expect(screen.getByText(/overdue/)).toBeTruthy()
  })

  it('Owing filter asks the server for owing customers only', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/jobs')) return { items: [], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Owing' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Owing' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => /\/v1\/customers\?.*owing=true/.test(String(u)))
      expect(call).toBeTruthy()
    })
  })

  it('empty state', async () => {
    mockFetch(() => ({ items: [], nextCursor: null }))
    renderPage()
    await screen.findByText('No customers yet')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Add customer' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'From website' }))
    expect(screen.getByText('No customers match')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await screen.findByText('No customers yet')
    expect(document.activeElement).toBe(screen.getByRole('searchbox'))
  })

  it('keeps the compact list separate from details and restores focus to the selected customer', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const requests = mockFetch(url => {
      if (url.endsWith('/jobs')) return { items: [], nextCursor: null }
      if (url.endsWith(customer.id)) return detail
      return { items: [customer], nextCursor: null }
    })
    renderPage()
    const row = await screen.findByRole('button', { name: /Sarah Kowalski/ })
    expect(screen.queryByRole('table')).toBeNull()
    expect(requests).toHaveBeenCalledTimes(1)
    row.focus()
    fireEvent.click(row)
    await screen.findByRole('heading', { name: customer.name })
    expect(screen.queryByRole('searchbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to customers' }))
    await waitFor(() => expect(document.activeElement).toBe(row))
    expect(screen.queryByRole('heading', { name: customer.name })).toBeNull()
  })

  it('offers the next page when a local filter has no matches yet', async () => {
    const cursor = historyJob.jobId
    mockFetch(url => {
      if (url.endsWith('/jobs')) return { items: [], nextCursor: null }
      if (url.endsWith(customer.id)) return detail
      if (url.includes('cursor=')) return { items: [], nextCursor: null }
      return { items: [{ ...customer, jobsCount: 1 }], nextCursor: cursor }
    })
    renderPage()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('radio', { name: 'Repeat' }))
    expect(screen.getByText(/No matches in the customers loaded/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Load more customers' }))
    await screen.findByText('No customers match')
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/customers': [{ items: [customer], nextCursor: null }, 'Hot water unit'],
    }, {
      [`/v1/customers/${customer.id}`]: detail,
      [`/v1/customers/${customer.id}/jobs`]: { items: [historyJob], nextCursor: null },
    })
  })

  it('manager sees no money: no Owing filter, no balance, redacted history amounts', async () => {
    role = 'manager'
    mockFetch((url) => {
      if (url.includes('/jobs')) return { items: [managerJob], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [managerCustomer], nextCursor: null }
      if (url.includes('/v1/customers/')) return managerDetail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getAllByText('Sarah Kowalski').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: 'Owing' })).toBeNull()
    expect(screen.queryByText('Owing')).toBeNull()
    expect(screen.queryByText(/overdue/)).toBeNull()
    await waitFor(() => expect(screen.getByText('Hot water unit')).toBeTruthy())
    expect(screen.queryByRole('link', { name: /Open invoice/ })).toBeNull()
    // No invoice amount shown for a manager.
    expect(screen.queryByText('$640.00')).toBeNull()
  })

  it('note save goes through a confirm and PUTs', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/notes')) return { ok: true }
      if (url.includes('/jobs')) return { items: [], nextCursor: null }
      if (url.includes('/v1/customers') && !url.includes('/v1/customers/')) return { items: [customer], nextCursor: null }
      if (url.includes('/v1/customers/')) return detail
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit note/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Edit note/ }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save note' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/notes') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
    })
  })
})

describe('ADR-0156 · Customer identity and creation', () => {
  const linked = { ...detail, id: 'aaaa1111-1111-4111-8111-111111111111', name: 'Lin Walker', address: '7 George St' }
  const list = { items: [customer], nextCursor: null }
  const button = (name: string) => screen.getByRole('button', { name })

  it('opens a linked customer outside the first page and keeps the same ID through job review and save', async () => {
    query = 'customer=' + linked.id
    const requests = mockFetch(url => {
      if (url === '/v1/jobs') return { jobId: historyJob.jobId, customerId: linked.id, scheduledAt: '2027-01-04T22:30:00Z' }
      if (url.includes('/jobs')) return { items: [historyJob], nextCursor: null }
      if (url.endsWith(linked.id)) return linked
      return list
    })
    renderPage()
    await screen.findByRole('heading', { name: linked.name })
    expect(requests.mock.calls.some(([url]) => url.includes(customer.id))).toBe(false)
    fireEvent.click(button('New job'))
    expect(screen.queryByRole('button', { name: 'Change customer' })).toBeNull()
    expect(screen.getByDisplayValue(linked.address)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'New taps' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-01-05' } })
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '09:30' } })
    fireEvent.click(button('Review job'))
    expect(within(screen.getByRole('dialog')).getByText(/Lin Walker · 0431220118/)).toBeTruthy()
    expect(requests.mock.calls.some(([url]) => url === '/v1/jobs')).toBe(false)
    fireEvent.click(button('Create job'))
    const schedule = await screen.findByRole('link', { name: 'View job on schedule' })
    expect(schedule.getAttribute('href')).toBe('/dashboard/schedule?day=2027-01-05#job-' + historyJob.jobId)
    const jobs = requests.mock.calls.filter(([url]) => url === '/v1/jobs')
    expect(jobs).toHaveLength(1)
    expect(JSON.parse(jobs[0][1]?.body as string)).toEqual({
      customerId: linked.id, title: 'New taps', address: linked.address, day: '2027-01-05', time: '09:30', timezone: 'Australia/Sydney',
    })
    expect(requests.mock.calls.filter(([url]) => url.includes(linked.id + '/jobs')).length).toBeGreaterThan(1)
  })

  it.each(['', 'not-an-id', linked.id])('never falls back to another customer for an invalid or mismatched ID "%s"', async (id) => {
    query = 'customer=' + id
    mockFetch(url => url.endsWith(linked.id) ? detail : list)
    renderPage()
    await screen.findByText(customer.name)
    await screen.findByText(/Couldn’t open this customer/)
    expect(screen.queryByRole('button', { name: /Edit note|New job/ })).toBeNull()
  })

  it('shows a recoverable error for a missing customer without a write target', async () => {
    query = 'customer=' + linked.id
    vi.stubGlobal('fetch', async (url: string) => url.endsWith(linked.id)
      ? Response.json({ error: 'Missing' }, { status: 404 }) : Response.json(list))
    renderPage()
    await screen.findByText(/Couldn’t open this customer/)
    expect(screen.queryByRole('button', { name: /New job|Add note/ })).toBeNull()
    expect(button('Retry')).toBeTruthy()
  })

  it('keeps name, suburb or phone search on every cursor and includes off-page matches', async () => {
    const requests = mockFetch(url => {
      if (url.includes('/jobs')) return { items: [], nextCursor: null }
      if (url.includes('cursor=')) return { items: [linked], nextCursor: null }
      if (url.includes('q=')) return { items: [customer], nextCursor: customer.id }
      if (url.endsWith(customer.id)) return detail
      return list
    })
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '0431 220' } })
    fireEvent.click(await screen.findByRole('button', { name: /Load more customers/ }))
    await screen.findByText(linked.name)
    const matches = requests.mock.calls.filter(([url]) => url.includes('q='))
    expect(matches).toHaveLength(2)
    for (const [url] of matches) expect(new URL(url, 'https://panel.test').searchParams.get('q')).toBe('0431 220')
  })

  it('preserves the same creation key after a lost response and opens the saved customer for a manager', async () => {
    role = 'manager'
    const saves: RequestInit[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (init.method === 'POST') {
        saves.push(init)
        if (saves.length === 1) throw new Error('lost')
        return Response.json({ id: linked.id })
      }
      if (url.endsWith(linked.id)) return Response.json({ ...linked, spentCents: null })
      return Response.json({ items: [], nextCursor: null })
    })
    renderPage()
    fireEvent.click(button('Add customer'))
    fireEvent.click(button('Save customer'))
    const name = screen.getByLabelText('Customer name')
    expect(document.activeElement).toBe(name)
    fireEvent.change(name, { target: { value: linked.name } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: linked.phone } })
    fireEvent.click(button('Save customer'))
    await screen.findByText(/Couldn’t reach/)
    expect(saves).toHaveLength(1)
    expect(screen.getByDisplayValue(linked.name)).toBeTruthy()
    fireEvent.click(button('Save customer'))
    await screen.findByRole('heading', { name: linked.name })
    expect(saves).toHaveLength(2)
    const keys = saves.map(save => new Headers(save.headers).get('Idempotency-Key'))
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(keys[1]).toBe(keys[0])
    expect(JSON.parse(saves[0].body as string)).toEqual({ name: linked.name, phone: linked.phone })
  })

  it('requires a separate confirmation when an existing phone matches on create', async () => {
    const writes: Array<Record<string, unknown>> = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (init.method === 'POST') {
        writes.push(JSON.parse(String(init.body)))
        if (writes.length === 1) return Response.json({ code: 'CONFLICT', error: 'Phone already in use',
          details: { code: 'CUSTOMER_AMBIGUOUS', candidates: [customer] } }, { status: 409 })
        return Response.json({ id: linked.id })
      }
      if (url.endsWith(linked.id)) return Response.json(linked)
      return Response.json({ items: [], nextCursor: null })
    })
    renderPage()
    fireEvent.click(button('Add customer'))
    fireEvent.change(screen.getByLabelText('Customer name'), { target: { value: 'Other caller' } })
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: customer.phone } })
    fireEvent.click(button('Save customer'))
    await screen.findByText(/This phone is already/)
    expect(writes).toEqual([{ name: 'Other caller', phone: customer.phone }])
    fireEvent.click(button('Create separate customer'))
    await waitFor(() => expect(writes[1]?.confirmDuplicate).toBe(true))
  })

  it('keeps focus while typing a note and warns before discarding edits', async () => {
    mockFetch(url => url.endsWith(customer.id) ? detail : url.includes('/jobs') ? { items: [], nextCursor: null } : list)
    renderPage()
    const trigger = await screen.findByRole('button', { name: 'Edit note' })
    trigger.focus()
    fireEvent.click(trigger)
    const editor = screen.getByRole('textbox', { name: 'Note for Sarah Kowalski' })
    editor.focus()
    for (const value of ['A', 'A note']) {
      fireEvent.change(editor, { target: { value } })
      expect(document.activeElement).toBe(editor)
    }
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    fireEvent.click(button('Cancel'))
    expect(screen.getByDisplayValue('A note')).toBeTruthy()
    fireEvent.click(button('Cancel'))
    expect(document.activeElement).toBe(trigger)
    expect(confirm).toHaveBeenCalledTimes(2)
  })
})
