import type { PropsWithChildren } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  useCreateCustomer, useCreateJob, useCustomers, useNudgeQuotes, useSaveQuote, useShareQuote,
  useCreateInvoice, useInvoice, useInvoiceJob, useInvoiceJobs, useIssueInvoice, usePreviewInvoice, useRemindInvoice, useShareInvoice,
  useCustomer, useCustomerJobs, useInvoices, useOverview, usePaymentsSummary, useReports,
} from './facade'
import { scopedKey } from './keys'

vi.mock('../../app/panel-session', () => ({
  usePanelSession: () => ({ orgId: 'org', profileId: 'active', role: 'owner' }),
}))

const customerId = '33333333-3333-4333-8333-333333333333'
const jobId = '44444444-4444-4444-8444-444444444444'
const customer = { name: 'Sam', phone: '0400000000' }

function fixture() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 2, retryDelay: 0 } },
  })
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const fetcher = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetcher)
  return { client, wrapper, fetcher }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('Panel operations', () => {
  it('preserves the search when loading another page and resets paging when the filter changes', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockResolvedValueOnce(Response.json({ items: [], nextCursor: customerId }))
      .mockImplementation(async () => Response.json({ items: [], nextCursor: null }))
    const { result, rerender } = renderHook((q: string) => useCustomers(false, q), { wrapper, initialProps: ' +61 400 ' })
    await waitFor(() => expect(result.current.hasNextPage).toBe(true))
    await act(async () => { await result.current.fetchNextPage() })
    rerender('Sam')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/v1/customers?q=%2B61+400', `/v1/customers?cursor=${customerId}&q=%2B61+400`, '/v1/customers?q=Sam',
    ])
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).get('X-Expected-Profile-Id')).toBe('active')
  })

  it('does not automatically replay a lost create, even with global retries enabled', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json({ id: customerId }))
    const { result } = renderHook(useCreateCustomer, { wrapper })
    const intent = { body: customer, idempotencyKey: 'intent' }
    await act(async () => {
      await expect(result.current.mutateAsync(intent)).rejects.toMatchObject({ status: 503 })
      expect(fetcher).toHaveBeenCalledTimes(1)
      await expect(result.current.mutateAsync(intent)).resolves.toEqual({ id: customerId })
    })
    for (const [url, init] of fetcher.mock.calls) {
      expect(url).toBe('/v1/customers')
      expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('intent')
      expect(new Headers(init?.headers).get('X-Expected-Profile-Id')).toBe('active')
    }
  })

  it('refreshes the affected customer and calendar only for the active organisation and profile', async () => {
    const { client, wrapper, fetcher } = fixture()
    const affected = [
      ['overview'], ['customers', 'all', 'Sam'], ['schedule', '2026-12-31', '2027-01-06'],
      ['customer', customerId], ['customer-jobs', customerId],
    ].map(([resource, ...parts]) => scopedKey('org', 'active', resource, ...parts))
    const unaffected = [
      scopedKey('org', 'active', 'customer', 'another'),
      scopedKey('org', 'another', 'schedule'), scopedKey('other', 'active', 'overview'),
    ]
    for (const key of [...affected, ...unaffected]) client.setQueryData(key, {})
    fetcher.mockResolvedValue(Response.json({ jobId, customerId, scheduledAt: '2026-12-30T23:00:00Z' }))
    const { result } = renderHook(useCreateJob, { wrapper })
    const body = { customerId, day: '2026-12-31', time: '09:00', timezone: 'Australia/Brisbane', title: 'Repair', address: '1 Main St' }
    await act(async () => { await result.current.mutateAsync({ body, idempotencyKey: 'new-job' }) })
    expect(fetcher).toHaveBeenCalledWith('/v1/jobs', expect.objectContaining({ method: 'POST', body: JSON.stringify(body) }))
    for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    for (const key of unaffected) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
  })
})

describe('Quote actions', () => {
  const id = '55555555-5555-4555-8555-555555555555'
  const updatedAt = '2026-12-31T00:00:00Z'
  const draft = { customerId, items: [{ description: 'Repair', quantity: 1.5, kind: 'labour' as const, unitPriceCents: 10000 }] }

  it('does not create a second quote if the edit is missing its revision', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockResolvedValueOnce(Response.json({ id, updatedAt }))
    const { result } = renderHook(useSaveQuote, { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({ id, draft, idempotencyKey: 'edit' })).rejects.toMatchObject({ status: 409 })
      await result.current.mutateAsync({ id, updatedAt, draft, idempotencyKey: 'edit' })
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith(`/v1/quotes/${id}`, expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ updatedAt, draft }),
    }))
  })

  it('returns a private link only to the dialog and refreshes the quote after a lost response', async () => {
    const { client, wrapper, fetcher } = fixture()
    const link = { url: 'https://example.test/quote#secret', validUntil: '2027-01-13' }
    const key = scopedKey('org', 'active', 'quote', id)
    client.setQueryData(key, { id })
    fetcher.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json(link))
    const { result } = renderHook(useShareQuote, { wrapper })
    await expect(result.current({ id, updatedAt, idempotencyKey: 'first' })).rejects.toMatchObject({ status: 503 })
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await expect(result.current({ id, updatedAt, idempotencyKey: 'explicit' })).resolves.toEqual(link)
    expect(client.getMutationCache().getAll()).toHaveLength(0)
    expect(JSON.stringify(client.getQueriesData({}))).not.toContain('secret')
    expect(fetcher).toHaveBeenLastCalledWith(`/v1/quotes/${id}/share`, expect.objectContaining({
      cache: 'no-store', redirect: 'error', body: JSON.stringify({ updatedAt }),
    }))
  })

  it('refreshes a changed reminder group without resubmitting', async () => {
    const { client, wrapper, fetcher } = fixture()
    const key = scopedKey('org', 'active', 'quotes-summary')
    client.setQueryData(key, { nudgeRevision: 'original' })
    fetcher.mockResolvedValueOnce(Response.json({ code: 'CONFLICT', details: { code: 'NUDGE_GROUP_CHANGED' } }, { status: 409 }))
    const { result } = renderHook(useNudgeQuotes, { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({ nudgeRevision: 'original', quoteIds: [jobId], idempotencyKey: 'reviewed' }))
        .rejects.toMatchObject({ status: 409, details: { code: 'NUDGE_GROUP_CHANGED' } })
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('/v1/quotes/nudge', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ nudgeRevision: 'original', quoteIds: [jobId] }),
    }))
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })
})

describe('Invoice actions', () => {
  const id = '66666666-6666-4666-8666-666666666666'
  const body = { customerId, jobId, expectedGstRegistered: false,
    items: [{ description: 'Repair', quantity: 1.5, unitPriceCents: 10000 }] }
  const totals = { subtotalCents: 15000, totalCents: 15000, gstCents: 0 }

  it('binds customer, overview and financial reads to the profile open in this tab', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockImplementation(async () => Response.json({ code: 'PROFILE_CHANGED' }, { status: 409 }))
    const { result } = renderHook(() => [
      useCustomers(), useCustomer(customerId), useCustomerJobs(customerId), useOverview(),
      useInvoices(), useInvoice(id), useInvoiceJob(jobId), usePaymentsSummary(), useReports('month'),
    ], { wrapper })
    await waitFor(() => expect(result.current.every(query => query.isError)).toBe(true))
    expect(fetcher).toHaveBeenCalledTimes(result.current.length)
    for (const [, init] of fetcher.mock.calls) {
      expect(new Headers(init?.headers).get('X-Expected-Profile-Id')).toBe('active')
      expect(init?.cache).toBe('no-store')
    }
  })

  it('keeps job search and paging on the active profile', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockResolvedValueOnce(Response.json({ items: [], nextCursor: jobId }))
      .mockResolvedValueOnce(Response.json({ items: [], nextCursor: null }))
    const { result } = renderHook(() => useInvoiceJobs(' Sam '), { wrapper })
    await waitFor(() => expect(result.current.hasNextPage).toBe(true))
    await act(async () => { await result.current.fetchNextPage() })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/v1/payments/invoice-jobs?q=Sam', '/v1/payments/invoice-jobs?cursor=' + jobId + '&q=Sam',
    ])
    for (const [, init] of fetcher.mock.calls) expect(new Headers(init?.headers).get('X-Expected-Profile-Id')).toBe('active')
  })

  it('previews before assigning a number and keeps issue separate from link creation', async () => {
    const { wrapper, fetcher } = fixture()
    fetcher.mockResolvedValueOnce(Response.json(totals))
      .mockResolvedValueOnce(Response.json({ id })).mockResolvedValueOnce(Response.json({ id }))
    const { result } = renderHook(() => ({
      preview: usePreviewInvoice(), create: useCreateInvoice(), issue: useIssueInvoice(),
    }), { wrapper })
    await act(async () => {
      const preview = await result.current.preview.mutateAsync(body)
      expect(preview).toEqual(totals)
      expect(fetcher).toHaveBeenCalledTimes(1)
      await result.current.create.mutateAsync({ body: { ...body, expectedTotalCents: preview.totalCents }, idempotencyKey: 'new' })
      await result.current.issue.mutateAsync({ id, expectedOutstandingCents: preview.totalCents, idempotencyKey: 'issue' })
    })
    expect(fetcher.mock.calls.map(([url, init]) => [
      url, new Headers(init?.headers).get('Idempotency-Key'), JSON.parse(String(init?.body)),
    ])).toEqual([
      ['/v1/payments/invoices/preview', null, body],
      ['/v1/payments/invoices', 'new', { ...body, expectedTotalCents: 15000 }],
      ['/v1/payments/invoices/' + id + '/issue', 'issue', { expectedOutstandingCents: 15000 }],
    ])
  })

  it('refreshes balances only under the active profile after a reminder conflict and never auto-retries', async () => {
    const { client, wrapper, fetcher } = fixture()
    const affected = [
      ['overview'], ['customers', 'owing'], ['customer', customerId], ['customer-jobs', customerId],
      ['payments-summary'], ['invoices'], ['invoice', id], ['invoice-job', jobId], ['invoice-jobs', 'Sam'], ['reports', 'month'],
    ].map(([resource, ...parts]) => scopedKey('org', 'active', resource, ...parts))
    const untouched = [scopedKey('other', 'active', 'invoice', id), scopedKey('org', 'other', 'payments-summary')]
    for (const key of [...affected, ...untouched]) client.setQueryData(key, {})
    fetcher.mockResolvedValueOnce(Response.json({ code: 'CONFLICT', details: { code: 'INVOICE_BALANCE_CHANGED' } }, { status: 409 }))
    const { result } = renderHook(useRemindInvoice, { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({ id, expectedOutstandingCents: 8000, idempotencyKey: 'reminder' }))
        .rejects.toMatchObject({ status: 409, details: { code: 'INVOICE_BALANCE_CHANGED' } })
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('/v1/payments/invoices/' + id + '/remind', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ expectedOutstandingCents: 8000 }),
    }))
    for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    for (const key of untouched) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
  })

  it('keeps a private receipt link out of query and mutation caches', async () => {
    const { client, wrapper, fetcher } = fixture()
    const link = { url: 'https://customer.example.test/invoice#private', expiresAt: '2027-01-01T00:00:00Z' }
    const key = scopedKey('org', 'active', 'invoice', id)
    client.setQueryData(key, { id })
    fetcher.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json(link))
    const { result } = renderHook(useShareInvoice, { wrapper })
    await expect(result.current({ id, expectedOutstandingCents: 0, idempotencyKey: 'initial' })).rejects.toMatchObject({ status: 503 })
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await expect(result.current({ id, expectedOutstandingCents: 0, idempotencyKey: 'again' })).resolves.toEqual(link)
    expect(client.getMutationCache().getAll()).toHaveLength(0)
    expect(JSON.stringify(client.getQueriesData({}))).not.toContain('private')
    expect(fetcher).toHaveBeenLastCalledWith('/v1/payments/invoices/' + id + '/link', expect.objectContaining({
      cache: 'no-store', redirect: 'error', body: JSON.stringify({ expectedOutstandingCents: 0 }),
    }))
  })
})
