import type { PropsWithChildren } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCreateCustomer, useCreateJob, useCustomers, useNudgeQuotes, useSaveQuote, useShareQuote } from './facade'
import { scopedKey } from './keys'

vi.mock('../../app/panel-session', () => ({
  usePanelSession: () => ({ orgId: 'org', profileId: 'active' }),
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
      await expect(result.current.mutateAsync({ nudgeRevision: 'original', idempotencyKey: 'reviewed' }))
        .rejects.toMatchObject({ status: 409, details: { code: 'NUDGE_GROUP_CHANGED' } })
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('/v1/quotes/nudge', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ nudgeRevision: 'original' }),
    }))
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })
})
