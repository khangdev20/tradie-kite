import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import QuotesPage from './page'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const summary = {
  winRate: 0.6, waitingCents: 932000, averageReplyHours: 4, exclusions: [],
  nudgeEligibleCount: 3, nudgeRevision: 'a'.repeat(64),
  nudgeRecipients: ['Tom R.', 'Lisa M.', 'Hannah W.'].map((customerName, index) => ({ quoteId: uuid(String(index + 1)), customerName,
    reference: 'Q-' + (index + 1), phoneEnding: '0156', jobTitle: 'Tap repair', totalCents: 11000, gstCents: 1000,
    segments: 1, message: 'Quote for tap repair. Reply STOP to opt out.' })),
  periodFrom: '2026-12-01', periodTo: '2026-12-05', waitingCount: 4,
  averageWonCents: 185000,
  previous: { winRate: 0.52, averageReplyHours: 6, averageWonCents: 170000 },
  won: {
    count: 2, totalCents: 370000,
    items: [
      { quoteId: uuid('9'), customerName: 'Mark L.', jobTitle: 'Cooktop install', totalCents: 210000 },
      { quoteId: uuid('a'), customerName: 'Jen W.', jobTitle: null, totalCents: 160000 },
    ],
  },
}
const quote = {
  id: uuid('5'), customerName: 'Tom R.', state: 'opened', totalCents: 160000, openedCount: 2,
  sentAt: '2026-11-20T00:00:00Z', lastOpenedAt: '2026-11-21T00:00:00Z',
  customerId: uuid('b'), jobTitle: 'Bathroom reno', suburb: 'Bardon',
}

function mockFetch(handler: (url: string) => { body?: unknown; status?: number }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    void init
    const r = handler(url)
    const status = r.status ?? 200
    return { ok: status < 400, status, json: async () => r.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}
const ok = (body: unknown) => ({ body })
function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><QuotesPage /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Quotes', () => {
  it('filled: metrics with notes, job line, view customer link, won this month', async () => {
    mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(summary)
      if (url.includes('/quotes')) return ok({ items: [quote], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tom R.' })).toBeTruthy())
    // Job title + suburb line (ADR-0042 B1).
    expect(screen.getByText('Bathroom reno · Bardon')).toBeTruthy()
    // View customer link to the customer id (ADR-0042 B1).
    const link = screen.getByRole('link', { name: /View customer Tom R\./ })
    expect(link.getAttribute('href')).toContain(`/dashboard/customers?customer=${uuid('b')}`)
    // Comparison note on win rate (ADR-0042 B4). 60% vs 52% = up 15%.
    expect(screen.getByText('Up 15% on last month')).toBeTruthy()
    // Won this month (ADR-0042 B5).
    expect(screen.getByText('Won this month')).toBeTruthy()
    expect(screen.getByText('Cooktop install')).toBeTruthy()
  })

  it('nudge confirm uses the eligible count and sends a key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/quotes/summary')) return ok(summary)
      if (url.includes('/quotes/nudge')) return ok({ nudged: 1 })
      if (url.includes('/quotes')) return ok({ items: [quote], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tom R.' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Nudge open quotes' }))
    const dialog = screen.getByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Send nudges' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    const choices = within(dialog).getAllByRole('checkbox')
    expect(choices).toHaveLength(3)
    expect(within(dialog).getByText('Q-2 · Tap repair')).toBeTruthy()
    expect(within(dialog).getAllByText(/Reply STOP to opt out/)).toHaveLength(3)
    fireEvent.click(choices[0])
    fireEvent.click(choices[1])
    fireEvent.click(choices[0])
    expect(within(dialog).getByRole('status').textContent).toMatch(/1 of 3 reminders selected · 1 SMS segment/)
    expect(within(dialog).getByText(/3 reminders/)).toBeTruthy()
    expect(within(dialog).getByText('Lisa M.')).toBeTruthy()
    expect(fn.mock.calls.some(([u]) => u.includes('/quotes/nudge'))).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send nudges' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/quotes/nudge'))
      expect(call).toBeTruthy()
      expect(JSON.parse(call![1]?.body as string)).toEqual({ nudgeRevision: summary.nudgeRevision, quoteIds: [uuid('2')] })
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('empty lists, no Fast replies / Why you lost (stay removed)', async () => {
    mockFetch((url) => (url.includes('/quotes/summary') ? ok({ winRate: null, waitingCents: 0, averageReplyHours: null, exclusions: [] }) : ok({ items: [], nextCursor: null })))
    renderPage()
    await screen.findByText('No issued quotes yet')
    expect(screen.queryByRole('button', { name: 'Nudge open quotes' })).toBeNull()
    expect(screen.queryByText('Win rate')).toBeNull()
    expect(screen.queryByText('Decisions and expiries')).toBeNull()
    expect(screen.queryByText(/Fast replies/i)).toBeNull()
    expect(screen.queryByText(/Why you lost/i)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Drafts' }))
    await screen.findByText('No drafts yet')
    expect(screen.queryByText('No issued quotes yet')).toBeNull()
  })

  it('limits issued figures to the issued view and keeps the open count independent of pagination', async () => {
    mockFetch(url => url.includes('/quotes/summary') ? ok(summary)
      : ok({ items: url.includes('state=draft') ? [] : [quote], nextCursor: null }))
    renderPage()
    await screen.findByText('4 open quotes')
    expect(screen.getByText(/decisions from 1 Dec 2026 to 5 Dec 2026/)).toBeTruthy()
    expect(screen.queryByText('Decisions and expiries')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Drafts' }))
    await screen.findByText('No drafts yet')
    expect(screen.queryByText('Won this month')).toBeNull()
    expect(screen.queryByText('Win rate')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Nudge open quotes' })).toBeNull()
  })

  it('does not show zero averages when there are no issued quotes or decisions', async () => {
    mockFetch(url => url.includes('/quotes/summary') ? ok({
      waitingCount: 0, waitingCents: 0, winRate: 0, averageReplyHours: 0, averageWonCents: 0, exclusions: [],
      won: { count: 0, items: [], totalCents: 0 },
    }) : ok({ items: [], nextCursor: null }))
    renderPage()
    await screen.findByText('No issued quotes yet')
    expect(screen.queryByLabelText('Issued quotes in AUD')).toBeNull()
    expect(screen.queryByText('0h')).toBeNull()
    expect(screen.queryByText('$0.00')).toBeNull()
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/quotes/summary': [summary, 'Cooktop install'],
      '/v1/quotes': [{ items: [quote], nextCursor: null }, 'Bathroom reno · Bardon'],
    })
  })
})

describe('ADR-0156 · Quote operations', () => {
  const customer = { id: quote.customerId, name: quote.customerName, phone: '0412 345 678', suburb: 'Ascot', source: 'MANUAL', jobsCount: 2, spentCents: 0, lastJobAt: null }
  const job = { jobId: uuid('6'), title: 'Wall lights', status: 'UPCOMING', scheduledAt: null, completedAt: null, invoice: null }
  const draft = {
    id: quote.id, updatedAt: '2026-12-30T06:00:00.000Z', status: 'draft', customerId: customer.id, customerName: customer.name,
    jobId: job.jobId, jobTitle: job.title, validUntil: null, totalCents: 11000, gstCents: 1000, gstRegistered: true,
    items: [{ description: 'Fit lights', kind: 'labour', quantity: 1, unitPriceCents: 10000, lineTotalCents: 10000 }],
  }
  const shared = { ...draft, status: 'sent', validUntil: '2027-01-12' }
  const detailUrl = '/v1/quotes/' + quote.id
  const privateLink = 'https://example.com/quote#test-only-opaque-link'
  const button = (name: string | RegExp) => screen.getByRole('button', { name })
  function openDrafts() {
    fireEvent.click(screen.getByRole('radio', { name: 'Drafts' }))
  }
  const change = (field: string, value: string) => fireEvent.change(screen.getByLabelText(field), { target: { value } })

  function setup(handler: (url: string, init: RequestInit) => Response | undefined = () => undefined) {
    const calls = vi.fn(async (url: string, init: RequestInit) => {
      const response = handler(url, init)
      if (response) return response
      if (url === '/v1/quotes/summary') return Response.json(summary)
      if (url === '/v1/customers') return Response.json({ items: [customer], nextCursor: null })
      if (url.endsWith('/jobs')) return Response.json({
        items: [job, { ...job, jobId: uuid('7'), title: 'Completed repair', status: 'COMPLETED' }], nextCursor: null,
      })
      if (url === detailUrl) return Response.json(draft)
      if (url === '/v1/quotes?state=draft') return Response.json({ items: [{ ...quote, state: 'draft', sentAt: null }], nextCursor: null })
      return Response.json({ items: [quote], nextCursor: null })
    })
    vi.stubGlobal('fetch', calls)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={qc}><QuotesPage /></QueryClientProvider>)
    return { qc, writes: () => calls.mock.calls.filter(([, init]) => init.method === 'POST' || init.method === 'PUT') }
  }

  it('keeps a whole kit in one package, previews GST and saves extras separately', async () => {
    const item = { name: 'Repair kit', itemKind: 'KIT', gstIncluded: false, kitLines: [
      { kind: 'labour', description: 'Fitting', quantity: 1, unitPriceCents: 10000 },
      { kind: 'material', description: 'Valve', quantity: 2, unitPriceCents: 1000 },
    ] }
    const { writes } = setup((url, init) => {
      if (url === '/v1/quotes/summary') return Response.json({ ...summary, gstRegistered: true })
      if (url === '/v1/price-book') return Response.json({
        items: [{ id: uuid('4'), revision: 'a'.repeat(64), item }], gstRegistered: true, nextCursor: null,
      })
      if (url === '/v1/quotes' && init.method === 'POST') return Response.json({ id: quote.id, updatedAt: draft.updatedAt })
    })
    fireEvent.click(button('New quote'))
    fireEvent.click(await screen.findByRole('button', { name: /0412 345 678/ }))
    fireEvent.click(button('Offer Good / Better / Best'))
    fireEvent.click(button('Add from Price Book'))
    fireEvent.click(await screen.findByRole('button', { name: /Repair kit/ }))
    const scopes = () => screen.getAllByLabelText<HTMLSelectElement>('Include in').map(el => el.value)
    expect(scopes()).toEqual(['good', 'good', 'better', 'best'])
    expect(screen.getByText(/\$132/)).toBeTruthy()
    fireEvent.click(button('Add line'))
    fireEvent.change(screen.getAllByLabelText('Include in')[4], { target: { value: 'optional' } })
    for (const i of [2, 3, 4]) {
      fireEvent.change(screen.getAllByLabelText('Description')[i], { target: { value: 'Work ' + i } })
      fireEvent.change(screen.getAllByLabelText('Unit price (AUD)')[i], { target: { value: String(i * 100) } })
    }
    fireEvent.click(button('Save draft'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(JSON.parse(writes()[0][1].body as string).items).toEqual([
      ...item.kitLines.map(line => ({ ...line, optionGroup: 'good' })),
      expect.objectContaining({ optionGroup: 'better', unitPriceCents: 20000 }),
      expect.objectContaining({ optionGroup: 'best', unitPriceCents: 30000 }),
      expect.objectContaining({ isOptional: true, unitPriceCents: 40000 }),
    ])
  })

  it('focuses the package selector when a draft offers just one alternative or only extras', async () => {
    const { writes } = setup()
    fireEvent.click(button('New quote'))
    fireEvent.click(await screen.findByRole('button', { name: /0412 345 678/ }))
    change('Description', 'Fitting')
    change('Unit price (AUD)', '129')
    change('Include in', 'better')
    fireEvent.click(button('Save draft'))
    expect(await screen.findByText(/Use at least two different packages/)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Include in')))
    change('Include in', 'optional')
    fireEvent.click(button('Save draft'))
    expect(await screen.findByText(/Include required work/)).toBeTruthy()
    expect(writes()).toHaveLength(0)
  })

  it('searches kit lines, replaces only the blank row and saves editable copies without catalog metadata', async () => {
    const item = { name: 'Repair kit', itemKind: 'KIT', gstIncluded: true, kitLines: [
      { kind: 'labour', description: 'Fitting', quantity: 1.25, unitPriceCents: 11000 },
      { kind: 'material', description: 'Valve', quantity: 2, unitPriceCents: 550 },
    ] }
    const { writes } = setup((url, init) => {
      if (url === '/v1/price-book') return Response.json({ items: [], gstRegistered: true, nextCursor: null })
      if (url === '/v1/price-book?q=valve') return Response.json({
        items: [{ id: uuid('4'), revision: 'a'.repeat(64), item }], gstRegistered: true, nextCursor: null,
      })
      if (url === '/v1/quotes' && init.method === 'POST') return Response.json({ id: quote.id, updatedAt: draft.updatedAt })
    })
    fireEvent.click(button('New quote'))
    fireEvent.click(await screen.findByRole('button', { name: /0412 345 678/ }))
    fireEvent.click(button('Add from Price Book'))
    await screen.findByText(/No saved items/)
    change('Search Price Book', 'valve')
    fireEvent.click(await screen.findByRole('button', { name: /Repair kit/ }))
    expect((await screen.findAllByLabelText('Description')).length).toBe(2)
    expect(screen.getByDisplayValue('100.00')).toBeTruthy()
    fireEvent.change(screen.getByDisplayValue('5.00'), { target: { value: '7.25' } })
    fireEvent.click(button('Add line'))
    fireEvent.click(button('Remove line 3'))
    fireEvent.click(button('Save draft'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(JSON.parse(writes()[0][1].body as string).items).toEqual([
      { ...item.kitLines[0], unitPriceCents: 10000 }, { ...item.kitLines[1], unitPriceCents: 725 },
    ])
  })

  it('creates a draft with an upcoming job and exact cents, then reviews the server totals separately', async () => {
    const { writes } = setup((url, init) => url === '/v1/quotes' && init.method === 'POST'
      ? Response.json({ id: quote.id, updatedAt: draft.updatedAt }) : undefined)
    fireEvent.click(button('New quote'))
    fireEvent.click(await screen.findByRole('button', { name: /0412 345 678/ }))
    await screen.findByRole('option', { name: job.title })
    expect(screen.queryByRole('option', { name: 'Completed repair' })).toBeNull()
    change('Job (optional)', job.jobId)
    change('Description', 'Fit lights')
    change('Quantity', '1.125')
    change('Unit price (AUD)', '19.999')
    fireEvent.click(button('Save draft'))
    expect(writes()).toHaveLength(0)
    expect(document.activeElement).toBe(screen.getByLabelText('Unit price (AUD)'))
    change('Unit price (AUD)', '19.99')
    fireEvent.click(button('Add line'))
    expect(document.activeElement).toBe(screen.getAllByLabelText('Description')[1])
    fireEvent.click(button('Remove line 2'))
    expect(document.activeElement).toBe(screen.getByLabelText('Description'))
    fireEvent.click(button('Save draft'))
    await screen.findByRole('button', { name: 'Edit draft' })
    expect(screen.getByText('$110.00')).toBeTruthy()
    expect(writes()).toHaveLength(1)
    expect(JSON.parse(writes()[0][1].body as string)).toEqual({
      customerId: customer.id, jobId: job.jobId,
      items: [{ description: 'Fit lights', quantity: 1.125, unitPriceCents: 1999, kind: 'labour' }],
    })
    expect(screen.queryByRole('radio', { name: 'Drafts' })).toBeNull()
    fireEvent.click(button('Done'))
    expect(screen.getByRole('radio', { name: 'Drafts' }).getAttribute('aria-checked')).toBe('true')
  })

  it('keeps the original revision and user edits when another operator changes a draft', async () => {
    const { writes } = setup((url, init) => url === detailUrl && init.method === 'PUT' ? Response.json({
      code: 'CONFLICT', details: { code: 'QUOTE_CHANGED' }, error: 'Quote changed.',
    }, { status: 409 }) : undefined)
    openDrafts()
    fireEvent.click(await screen.findByRole('button', { name: /Open quote/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit draft' }))
    change('Description', 'Replace lamps')
    fireEvent.click(button('Save draft'))
    await screen.findByRole('button', { name: 'Reopen quote' })
    expect(screen.getByDisplayValue('Replace lamps')).toBeTruthy()
    expect((button('Save draft') as HTMLButtonElement).disabled).toBe(true)
    expect(writes()[0][1].method).toBe('PUT')
    expect(JSON.parse(writes()[0][1].body as string)).toMatchObject({
      updatedAt: draft.updatedAt, draft: { customerId: customer.id, items: [{ description: 'Replace lamps' }] },
    })
    vi.stubGlobal('confirm', () => true)
    fireEvent.click(button('Reopen quote'))
    expect(await screen.findByText('Fit lights')).toBeTruthy()
  })

  it.each([draft, shared])('confirms link creation for $status and keeps the URL out of the page and cache', async current => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const { writes, qc } = setup(url => {
      if (url === detailUrl) return Response.json(current)
      if (url === detailUrl + '/share') return Response.json({ url: privateLink, validUntil: shared.validUntil })
    })
    if (current.status === 'draft') openDrafts()
    fireEvent.click(await screen.findByRole('button', { name: /Open quote/ }))
    fireEvent.click(await screen.findByRole('button', { name: current.status === 'draft' ? 'Create link' : 'Create another link' }))
    if (current.status === 'sent') expect(screen.getByText(/original expiry stays at 12 Jan 2027/)).toBeTruthy()
    expect(writes()).toHaveLength(0)
    fireEvent.click(button('Create private link'))
    const copy = await screen.findByRole('button', { name: 'Copy link' })
    expect(writes()).toHaveLength(1)
    expect(JSON.parse(writes()[0][1].body as string)).toEqual({ updatedAt: current.updatedAt })
    expect(document.body.textContent).not.toContain(privateLink)
    expect(writeText).not.toHaveBeenCalled()
    fireEvent.click(copy)
    await screen.findByText('Link copied.')
    expect(writeText).toHaveBeenCalledWith(privateLink)
    expect(JSON.stringify(qc.getQueryCache().getAll().map(query => query.state))).not.toContain(privateLink)
    expect(JSON.stringify(qc.getMutationCache().getAll().map(query => query.state))).not.toContain(privateLink)
    fireEvent.click(button('Done'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('requires a fresh review and explicit confirmation after losing a link response', async () => {
    const { writes } = setup(url => {
      if (url === detailUrl) return Response.json(shared)
      if (url === detailUrl + '/share') throw new Error('lost')
    })
    fireEvent.click(await screen.findByRole('button', { name: /Open quote/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Create another link' }))
    fireEvent.click(button('Create private link'))
    fireEvent.click(await screen.findByRole('button', { name: 'Reload' }))
    await screen.findByRole('button', { name: 'Create another link' })
    expect(writes()).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull()
  })

  it('does not claim customers opened a quote and shows the accepted job without sharing actions', async () => {
    setup(url => url === detailUrl ? Response.json({ ...shared, status: 'accepted' }) : undefined)
    const open = await screen.findByRole('button', { name: /Open quote/ })
    expect(screen.queryByText(/^(Not opened|Opened)$/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Awaiting response' })).toBeTruthy()
    fireEvent.click(open)
    await screen.findByText('Accepted')
    expect(screen.getByText('Linked job · Wall lights')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Create .*link|Edit draft/ })).toBeNull()
  })

  it('offers percentage or fixed deposits without trusting the package preview', async () => {
    const { writes } = setup((url, init) => {
      if (url === '/v1/quotes/summary') return Response.json({ ...summary, gstRegistered: true, depositsAvailable: true })
      if (url === '/v1/quotes' && init.method === 'POST') return Response.json({ id: quote.id, updatedAt: draft.updatedAt })
    })
    fireEvent.click(button('New quote'))
    fireEvent.click(await screen.findByRole('button', { name: /0412 345 678/ }))
    change('Description', 'Labour')
    change('Unit price (AUD)', '150')
    change('Deposit on acceptance', 'fixed')
    change('Deposit (AUD)', '0.10')
    fireEvent.click(button('Save draft'))
    await screen.findByText(/Enter at least/)
    expect(writes()).toHaveLength(0)
    change('Deposit on acceptance', 'percent')
    change('Deposit (%)', '12.25')
    fireEvent.click(button('Save draft'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    const body = JSON.parse(writes()[0][1].body as string)
    expect(body.depositPercentBps).toBe(1225)
    expect(body.depositCents).toBeUndefined()
  })

  it('keeps automatic SMS opt-in separate from the send confirmation and displays measured wins', async () => {
    const { writes } = setup((url) => {
      if (url === '/v1/quotes/summary') return Response.json({ ...summary, fastReplies: {
        underHour: { decided: 4, won: 3 }, sameDay: { decided: 2, won: 1 }, later: { decided: 0, won: 0 },
      } })
      if (url === detailUrl) return Response.json({ ...shared, autoNudgeAvailable: true })
      if (url === detailUrl + '/sent') return Response.json({ id: draft.id, sentAt: '2026-12-31T00:00:00Z' })
    })
    expect(await screen.findByText('3 of 4 won')).toBeTruthy()
    expect(screen.getByText('No decisions')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: /Open quote/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as sent' }))
    const toggle = screen.getByRole('switch', { name: 'Automatic SMS reminders' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    expect(writes()).toHaveLength(0)
    fireEvent.click(button('Mark as sent'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(JSON.parse(writes()[0][1].body as string)).toEqual({ updatedAt: draft.updatedAt, autoNudgeEnabled: true })
  })

  it('requires explicit confirmation after external sharing and shows the first send without sending another SMS', async () => {
    let marked = false
    const sentAt = '2026-12-31T00:00:00Z'
    const { writes } = setup((url) => {
      if (url === detailUrl) return Response.json({ ...shared, sentAt: marked ? sentAt : null })
      if (url === detailUrl + '/sent') {
        marked = true
        return Response.json({ id: draft.id, sentAt })
      }
    })
    fireEvent.click(await screen.findByRole('button', { name: /Open quote/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as sent' }))
    expect(writes()).toHaveLength(0)
    await screen.findByText(/Only confirm after sharing/)
    fireEvent.click(button('Mark as sent'))
    await screen.findByText(/0 of 2 reminders/)
    expect(writes()).toHaveLength(1)
    expect(JSON.parse(writes()[0][1].body as string)).toEqual({ updatedAt: draft.updatedAt })
    expect(screen.queryByRole('button', { name: 'Mark as sent' })).toBeNull()
  })

  it('keeps the quiet-hours reason distinct from a changed group', async () => {
    setup(url => {
      if (url === '/v1/quotes/nudge') return Response.json({
        error: 'Reminders are unavailable during quiet hours.', code: 'CONFLICT', details: { code: 'SMS_QUIET_HOURS' },
      }, { status: 409 })
    })
    await screen.findByText('Win rate')
    fireEvent.click(button('Nudge open quotes'))
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(button('Send nudges'))
    await screen.findByText('Reminders are unavailable during quiet hours.')
    expect(screen.queryByText(/reminder list changed/)).toBeNull()
  })

  it('refreshes changed reminder recipients and requires a second explicit review', async () => {
    let changed = false
    const { writes } = setup(url => {
      if (url === '/v1/quotes/nudge') {
        changed = true
        return Response.json({ error: 'Group changed', code: 'CONFLICT', details: { code: 'NUDGE_GROUP_CHANGED' } }, { status: 409 })
      }
      if (changed && url === '/v1/quotes/summary') return Response.json({
        ...summary, nudgeRevision: 'b'.repeat(64), nudgeEligibleCount: 1, nudgeRecipients: [{ ...summary.nudgeRecipients[2], customerName: 'Anne' }],
      })
    })
    await screen.findByText('Win rate')
    fireEvent.click(button('Nudge open quotes'))
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(button('Send nudges'))
    await screen.findByText(/reminder list changed/)
    expect((button('Send nudges') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button('Cancel'))
    fireEvent.click(button('Nudge open quotes'))
    expect(within(screen.getByRole('dialog')).getByText('Anne')).toBeTruthy()
    expect(writes()).toHaveLength(1)
  })
})
