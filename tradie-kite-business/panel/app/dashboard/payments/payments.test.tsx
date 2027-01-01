import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import PaymentsPage from './page'

const viewer = vi.hoisted(() => ({ role: 'owner', query: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(viewer.query) }))
vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: viewer.role, expiresAt: '2026-12-04T00:00:00Z' }),
}))

const summary = { owedCents: 342000, overdueCents: 86000, paidThisMonthCents: 1248000, gstCents: 113455, nextPayoutCents: 412000, nextPayoutAt: '2026-12-07T00:00:00Z', invoiceCount: 41, owedCount: 7, overdueCount: 2 }
const invoice = {
  id: '22222222-2222-4222-8222-222222222222', number: 'INV 1051', status: 'OVERDUE',
  totalCents: 64000, gstCents: 5818, paidCents: 12500, outstandingCents: 51500,
  customerName: 'Hamilton Cafe', dueAt: '2026-11-12T00:00:00Z', paidAt: null,
  profileId: '33333333-3333-4333-8333-333333333333', profileName: 'Dave P.',
}
const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const job = {
  jobId: uuid('4'), title: 'Outdoor lights', customerId: uuid('5'), customerName: invoice.customerName,
  invoiceId: null, hasAbn: true, gstRegistered: true, acceptedQuotes: [],
}
const detail = {
  ...invoice, jobId: job.jobId, jobTitle: job.title, customerId: job.customerId, subtotalCents: 58182,
  issuedAt: '2026-11-01T00:00:00Z', sentAt: '2026-11-01T00:00:00Z',
  items: [{ description: 'Fit lights', quantity: 1, unitPriceCents: 58182, lineTotalCents: 58182 }],
}
const detailUrl = '/v1/payments/invoices/' + invoice.id

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, status: 200, json: async () => handler(url, init) }))
  vi.stubGlobal('fetch', fn)
  return fn
}
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><PaymentsPage /></QueryClientProvider>)
}
afterEach(() => {
  vi.unstubAllGlobals()
  viewer.query = ''
  viewer.role = 'owner'
})

describe('Payments', () => {
  it('shows outstanding counts, invoice balances, a tradie column and a total count', async () => {
    mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: '22222222-2222-4222-8222-222222222222' }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('$3,420.00')).toBeTruthy())
    expect(screen.getByText('7 invoices')).toBeTruthy()
    expect(screen.getByText('2 invoices past due')).toBeTruthy()
    expect(screen.getByText('$860.00').classList.contains('text-amber-800')).toBe(true)
    await waitFor(() => expect(screen.getByText('INV 1051')).toBeTruthy())
    expect(screen.getByText('Hamilton Cafe')).toBeTruthy()
    expect(screen.getByText('$515.00')).toBeTruthy()
    expect(screen.getByText('$640.00')).toBeTruthy()
    // Tradie column (ADR-0042 B1).
    expect(screen.getByText('Dave P.')).toBeTruthy()
    // Total count from the summary (ADR-0042 B2).
    await waitFor(() => expect(screen.getByText(/Showing 1 of 41 invoices/)).toBeTruthy())
  })

  it('empty invoices', async () => {
    mockFetch((url) => (url.endsWith('/payments/summary') ? {
      owedCents: 0, overdueCents: 0, paidThisMonthCents: 0, gstCents: 0, nextPayoutCents: null, nextPayoutAt: null, invoiceCount: 0,
    } : { items: [], nextCursor: null }))
    renderPage()
    // ADR-0045: empty list uses the shared EmptyState card, not a "Showing 0 of 0" footer.
    await waitFor(() => expect(screen.getByText('No invoices yet')).toBeTruthy())
    expect(screen.queryByText('Next payout')).toBeNull()
    expect(screen.queryByText('Owed to you')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('keeps zero overdue neutral and does not imply a payout has a date', async () => {
    mockFetch(url => url.endsWith('/payments/summary')
      ? { ...summary, overdueCents: 0, overdueCount: 0, nextPayoutAt: null }
      : { items: [{ ...invoice, status: 'SENT' }], nextCursor: null })
    renderPage()
    await screen.findByText('0 invoices past due')
    expect(screen.getByText('$0.00').classList.contains('text-amber-800')).toBe(false)
    expect(screen.getByText('Date pending')).toBeTruthy()
    expect(screen.queryByText('No payout scheduled')).toBeNull()
  })

  it('opens one compact invoice row and never labels its total as a missing balance', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    mockFetch(url => {
      if (url.endsWith('/payments/summary')) return summary
      if (url === detailUrl) return detail
      return { items: [{ ...invoice, outstandingCents: undefined }], nextCursor: null }
    })
    renderPage()
    const list = await screen.findByRole('list', { name: 'Invoices' })
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(list).getByText('Total $640.00')).toBeTruthy()
    expect(within(list).queryByText(/outstanding/)).toBeNull()
    fireEvent.click(within(list).getByRole('button', { name: 'Open invoice INV 1051' }))
    await screen.findByRole('button', { name: 'Send reminder' })
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/payments/summary': [summary, '$3,420.00'],
      '/v1/payments/invoices': [{ items: [invoice], nextCursor: null }, 'INV 1051'],
    })
  })

  it('confirms the unpaid balance, never the face value, before texting a reminder', async () => {
    const fn = mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/remind')) return { messageId: 'submitted' }
      if (url === detailUrl) return detail
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: null }
      return {}
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Open invoice INV 1051' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send reminder' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain(invoice.customerName)
    expect(within(dialog).getByText('$515.00')).toBeTruthy()
    expect(within(dialog).queryByText('$640.00')).toBeNull()
    expect(fn.mock.calls.some(([u]) => u.endsWith('/remind'))).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm reminder' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/remind'))
      expect(call).toBeTruthy()
      expect(JSON.parse(call![1]?.body as string)).toEqual({ expectedOutstandingCents: 51500 })
      const headers = new Headers((call![1] as RequestInit).headers)
      expect(headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
    await screen.findByText('Reminder submitted.')
  })

  it('does not mix sample payouts with real invoices', async () => {
    mockFetch((url) => (url.endsWith('/payments/summary') ? summary : { items: [], nextCursor: null }))
    renderPage()
    await screen.findByText('No invoices yet')
    expect(screen.queryByText('Payouts')).toBeNull()
    expect(screen.queryByText('Sample data')).toBeNull()
  })

  it('no Stripe fee footer (stays removed, ADR-0042 §6)', async () => {
    mockFetch((url) => {
      if (url.endsWith('/payments/summary')) return summary
      if (url.includes('/payments/invoices')) return { items: [invoice], nextCursor: null }
      return {}
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('INV 1051')).toBeTruthy())
    expect(screen.queryByText(/Stripe fee/i)).toBeNull()
    expect(screen.queryByText(/processing fee/i)).toBeNull()
  })

  it('surfaces a 403 from Business when access to payments is denied', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: 'Only the owner can see payments', code: 'FORBIDDEN_ROLE' }) })))
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('owner'))).toBe(true))
  })
})

describe('ADR-0156 · Invoice operations', () => {
  const jobsUrl = '/v1/payments/invoice-jobs'
  const invoicesUrl = '/v1/payments/invoices'
  const previewUrl = invoicesUrl + '/preview'
  const draft = { ...detail, status: 'DRAFT', paidCents: 0, outstandingCents: 0, sentAt: null }
  const quote = {
    id: uuid('6'), totalCents: 11000, gstCents: 1000,
    items: [{ description: 'Install lights', kind: 'labour', quantity: 1, unitPriceCents: 10000, lineTotalCents: 10000 }],
  }
  const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
  const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
  const link = 'https://example.com/invoice#test-only-private-link'

  function setup(handler: (url: string, init: RequestInit) => Response | undefined = () => undefined) {
    const calls = vi.fn(async (url: string, init: RequestInit) => {
      const response = handler(url, init)
      if (response) return response
      if (url.endsWith('/payments/summary')) return Response.json(summary)
      if (url === detailUrl) return Response.json(detail)
      if (url === jobsUrl + '/' + job.jobId) return Response.json(job)
      if (url.startsWith(jobsUrl)) return Response.json({ items: [job], nextCursor: null })
      if (url === previewUrl) return Response.json({ subtotalCents: 11250, gstCents: 1125, totalCents: 12375 })
      return Response.json({ items: [invoice], nextCursor: null })
    })
    vi.stubGlobal('fetch', calls)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><PaymentsPage /></QueryClientProvider>)
    const writes = () => calls.mock.calls.filter(([, init]) => init.method === 'POST')
    return { calls, qc, writes }
  }

  it('limits manager deep links to the outstanding projection and confirms the current balance', async () => {
    viewer.role = 'manager'
    viewer.query = 'invoice=' + invoice.id
    const { calls, writes } = setup(url => url.startsWith('/v1/payments/receivables')
      ? Response.json({ items: [{ id: invoice.id, number: invoice.number, customerName: invoice.customerName,
          owedCents: 51500, dueAt: invoice.dueAt, overdue: true, lastRemindedAt: null, canRemind: true }], nextCursor: null })
      : undefined)
    await click('Overdue only')
    await click('Send reminder')
    expect(screen.getByRole('dialog').textContent).toContain('$515')
    expect(screen.queryByText('New invoice')).toBeNull()
    expect(calls.mock.calls.every(([url]) => url.startsWith('/v1/payments/receivables'))).toBe(true)
    expect(calls.mock.calls.at(-1)?.[0]).toContain('overdue=true')
    expect(writes()).toHaveLength(0)
  })

  it('opens only the requested invoice, never another returned id', async () => {
    viewer.query = 'invoice=' + uuid('8')
    const { writes } = setup(url => url.endsWith(uuid('8')) ? Response.json(detail) : undefined)
    await screen.findByText('Couldn’t open this invoice.')
    expect(screen.queryByRole('button', { name: 'Send reminder' })).toBeNull()
    expect(writes()).toHaveLength(0)
  })

  it('ignores an invalid deep link without fetching a fallback invoice', async () => {
    viewer.query = 'invoice=bad'
    const { calls } = setup()
    await screen.findByText(invoice.number)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls.mock.calls.some(([url]) => url.startsWith(invoicesUrl + '/'))).toBe(false)
  })

  it('rejects an existing invoice when the linked customer no longer matches', async () => {
    const { writes } = setup(url => {
      if (url === jobsUrl) return Response.json({ items: [{ ...job, invoiceId: invoice.id }], nextCursor: null })
      if (url === detailUrl) return Response.json({ ...draft, customerId: uuid('8') })
    })
    await click('New invoice')
    await click(/Open invoice for Outdoor lights/)
    await screen.findByText('Couldn’t open this invoice.')
    expect(screen.queryByRole('button', { name: 'Issue invoice' })).toBeNull()
    expect(writes()).toHaveLength(0)
  })

  it('adds a Price Book item after approved lines and keeps the accepted amount locked', async () => {
    const { writes } = setup(url => {
      if (url === jobsUrl + '/' + job.jobId) return Response.json({ ...job, acceptedQuotes: [quote] })
      if (url === '/v1/price-book') return Response.json({ items: [{
        id: uuid('2'), revision: 'b'.repeat(64),
        item: { name: 'Extra cable', itemKind: 'MATERIAL', gstIncluded: false, unitPriceCents: 1000 },
      }], gstRegistered: true, nextCursor: null })
    })
    await click('New invoice')
    await click(/Choose Outdoor lights/)
    await click('Add from Price Book')
    await click(/Extra cable/)
    expect(await screen.findByDisplayValue('Extra cable')).toBeTruthy()
    expect(screen.getAllByLabelText('Quantity')).toHaveLength(1)
    change('Quantity', '1.25')
    await click('Review invoice')
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(JSON.parse(writes()[0][1].body as string)).toMatchObject({
      quoteId: quote.id, expectedGstRegistered: true, items: [
        { description: 'Install lights', quantity: 1, unitPriceCents: 10000 },
        { description: 'Extra cable', quantity: 1.25, unitPriceCents: 1000 },
      ],
    })
  })

  it('requires a choice, preserves approved lines, previews extras and confirms the Core total before numbering', async () => {
    const other = { ...quote, id: uuid('7'), items: [{ ...quote.items[0], description: 'Replace switch' }] }
    const { writes } = setup((url, init) => {
      if (url === jobsUrl + '/' + job.jobId) return Response.json({ ...job, acceptedQuotes: [other, quote] })
      if (url === invoicesUrl && init.method === 'POST') return Response.json({ id: invoice.id }, { status: 201 })
      if (url === detailUrl) return Response.json({ ...draft, approvedLineCount: 1, items: [...quote.items, ...detail.items] })
    })
    await click('New invoice')
    await click(/Choose Outdoor lights/)
    await click('Review invoice')
    expect(document.activeElement).toBe(screen.getByRole('radiogroup'))
    expect(writes()).toHaveLength(0)
    fireEvent.click(screen.getByRole('radio', { name: /Install lights/ }))
    expect(screen.queryByLabelText('Description')).toBeNull()
    await click('Add line')
    change('Description', 'Extra cable')
    change('Quantity', '1.25')
    change('Unit price (AUD)', '10.005')
    await click('Review invoice')
    expect(document.activeElement).toBe(screen.getByLabelText('Unit price (AUD)'))
    change('Unit price (AUD)', '10.00')
    await click('Review invoice')
    await screen.findByText('$123.75')
    expect(writes().map(([url]) => url)).toEqual([previewUrl])
    const preview = {
      jobId: job.jobId, customerId: job.customerId, quoteId: quote.id, expectedGstRegistered: true,
      items: [
        { description: 'Install lights', quantity: 1, unitPriceCents: 10000 },
        { description: 'Extra cable', quantity: 1.25, unitPriceCents: 1000 },
      ],
    }
    expect(JSON.parse(writes()[0]![1].body as string)).toEqual(preview)
    await click('Edit')
    expect((await screen.findByLabelText('Description') as HTMLInputElement).value).toBe('Extra cable')
    await click('Review invoice')
    await click('Create draft')
    await screen.findByRole('button', { name: 'Issue invoice' })
    expect(screen.getByText('Accepted quote')).toBeTruthy()
    expect(screen.getByText('Additional work')).toBeTruthy()
    expect(writes().map(([url]) => url)).toEqual([previewUrl, previewUrl, invoicesUrl])
    const create = writes()[2]![1]
    expect(JSON.parse(create.body as string)).toEqual({ ...preview, expectedTotalCents: 12375 })
    expect(new Headers(create.headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
  })

  it('keeps the original creation key on retry, then opens a competing draft instead of issuing', async () => {
    let attempts = 0
    const { writes } = setup((url, init) => {
      if (url === jobsUrl + '/' + job.jobId) return Response.json({ ...job, gstRegistered: false })
      if (url === previewUrl) return Response.json({ subtotalCents: 1999, gstCents: 0, totalCents: 1999 })
      if (url === invoicesUrl && init.method === 'POST') {
        if (!attempts++) throw new Error('Network failure')
        return Response.json({ code: 'CONFLICT', details: { code: 'INVOICE_ALREADY_EXISTS', invoiceId: invoice.id } }, { status: 409 })
      }
      if (url === detailUrl) return Response.json(draft)
    })
    await click('New invoice')
    await click(/Choose Outdoor lights/)
    await screen.findByText(/Not registered for GST/)
    change('Description', 'Parts')
    change('Unit price (AUD)', '19.99')
    await click('Review invoice')
    await click('Create draft')
    await screen.findByText(/Couldn’t reach/)
    expect(writes()).toHaveLength(2)
    await click('Create draft')
    await click('Open invoice')
    await screen.findByRole('button', { name: 'Issue invoice' })
    expect(writes().map(([url]) => url)).toEqual([previewUrl, invoicesUrl, invoicesUrl])
    expect(JSON.parse(writes()[1]![1].body as string)).toMatchObject({ expectedGstRegistered: false, expectedTotalCents: 1999 })
    const keys = writes().slice(1).map(([, init]) => new Headers(init.headers).get('Idempotency-Key'))
    expect(keys[0]).toMatch(/[0-9a-f-]{36}/)
    expect(keys[0]).toBe(keys[1])
  })

  it('does not allow a draft without a valid ABN', async () => {
    const { writes } = setup(url => url === jobsUrl + '/' + job.jobId ? Response.json({ ...job, hasAbn: false }) : undefined)
    await click('New invoice')
    await click(/Choose Outdoor lights/)
    await screen.findByText('ABN required')
    expect(screen.queryByRole('button', { name: 'Review invoice' })).toBeNull()
    expect(writes()).toHaveLength(0)
  })

  it('keeps entered lines through a GST conflict and requires a fresh preview', async () => {
    let registered = true
    const { writes } = setup(url => {
      if (url === jobsUrl + '/' + job.jobId) return Response.json({ ...job, gstRegistered: registered })
      if (url === previewUrl && registered) {
        registered = false
        return Response.json({ error: 'GST registration changed.', details: { code: 'INVOICE_GST_CHANGED' } }, { status: 409 })
      }
      if (url === previewUrl) return Response.json({ subtotalCents: 2500, gstCents: 0, totalCents: 2500 })
    })
    await click('New invoice')
    await click(/Choose Outdoor lights/)
    await screen.findByText(/GST registered/)
    change('Description', 'Fitting')
    change('Unit price (AUD)', '25')
    await click('Review invoice')
    await click('Reload job')
    await screen.findByText(/Not registered for GST/)
    expect((screen.getByLabelText('Description') as HTMLInputElement).value).toBe('Fitting')
    await click('Review invoice')
    await screen.findByRole('button', { name: 'Create draft' })
    expect(writes().map(([url]) => url)).toEqual([previewUrl, previewUrl])
    expect(writes().map(([, init]) => JSON.parse(init.body as string).expectedGstRegistered)).toEqual([true, false])
  })

  it('opens an existing invoice from job search and requires separate confirmation to issue the draft total', async () => {
    let issued = false
    const { calls, writes } = setup(url => {
      if (url.startsWith(jobsUrl)) return Response.json({ items: [{ ...job, invoiceId: invoice.id }], nextCursor: null })
      if (url === detailUrl + '/issue') {
        issued = true
        return Response.json({ id: invoice.id })
      }
      if (url === detailUrl) return Response.json(issued ? detail : draft)
    })
    await click('New invoice')
    change('Search jobs', 'lights')
    await click(/Open invoice for Outdoor lights/)
    expect(calls.mock.calls.some(([url]) => url.includes('?q=lights'))).toBe(true)
    await click('Issue invoice')
    expect(writes()).toHaveLength(0)
    expect(within(screen.getByRole('dialog')).getByText('$640.00')).toBeTruthy()
    await click('Confirm issue')
    await screen.findByRole('button', { name: 'Payment link' })
    expect(writes().map(([url]) => url)).toEqual([detailUrl + '/issue'])
    expect(JSON.parse(writes()[0]![1].body as string)).toEqual({ expectedOutstandingCents: 64000 })
  })

  it('creates a private link for the confirmed outstanding amount without putting it in either cache', async () => {
    viewer.query = 'invoice=' + invoice.id
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const { qc, writes } = setup(url => url === detailUrl + '/link'
      ? Response.json({ url: link, expiresAt: '2027-02-03T00:00:00Z' }) : undefined)
    await click('Payment link')
    expect(writes()).toHaveLength(0)
    expect(within(screen.getByRole('dialog')).getByText('$515.00')).toBeTruthy()
    await click('Create private link')
    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }))
    await screen.findByText('Link copied.')
    expect(writeText).toHaveBeenCalledWith(link)
    expect(JSON.parse(writes()[0]![1].body as string)).toEqual({ expectedOutstandingCents: 51500 })
    expect(writes()).toHaveLength(1)
    expect(document.body.textContent).not.toContain(link)
    expect(JSON.stringify(qc.getQueryCache().getAll().map(q => q.state))).not.toContain(link)
    expect(JSON.stringify(qc.getMutationCache().getAll().map(m => m.state))).not.toContain(link)
  })

  it('requires reloading after a balance conflict without sending a second reminder automatically', async () => {
    let balance = 51500
    const { writes } = setup(url => {
      if (url.endsWith('/remind')) {
        balance = 40000
        return Response.json({ code: 'CONFLICT', error: 'Balance changed.' }, { status: 409 })
      }
      if (url === detailUrl) return Response.json({ ...detail, outstandingCents: balance })
    })
    await click('Open invoice INV 1051')
    await click('Send reminder')
    await click('Confirm reminder')
    await screen.findByText('Balance changed.')
    await click('Reload invoice')
    await screen.findByText('$400.00')
    expect(writes()).toHaveLength(1)
    await click('Send reminder')
    expect(within(screen.getByRole('dialog')).getByText('$400.00')).toBeTruthy()
  })

  it.each(['PAID', 'VOID', 'SENT', 'OVERDUE'])('prevents further billing and reminders for %s with no outstanding balance', async status => {
    const { writes } = setup(url => url === detailUrl
      ? Response.json({ ...detail, status, outstandingCents: 0, paidCents: status === 'PAID' ? 64000 : 0 }) : undefined)
    await click('Open invoice INV 1051')
    await screen.findByText('Fit lights')
    expect(screen.queryByRole('button', { name: /Send reminder|Payment link|Issue invoice/ })).toBeNull()
    expect(!!screen.queryByRole('button', { name: 'Receipt link' })).toBe(status === 'PAID')
    expect(writes()).toHaveLength(0)
  })
})
