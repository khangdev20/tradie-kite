import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expectRetryRecovery } from '../retry-test-helper'
import { ReviewBoard } from './ReviewBoard'

vi.mock('../../panel-session', () => ({
  usePanelSession: () => ({ accountId: 'a', profileId: 'p', orgId: 'o', role: 'owner', expiresAt: '2026-12-04T00:00:00Z' }),
}))

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`
const summary = {
  averageRating: 4.8, count: 12, needsReplyCount: 2,
  distribution: [9, 2, 1, 0, 0],
  byProfile: [{ profileId: uuid('2'), name: 'Dave P.', count: 7 }, { profileId: uuid('3'), name: 'Sam T.', count: 5 }],
}
const review = {
  id: uuid('6'), rating: 5, body: 'Great work.', customerName: 'Sarah K.', reply: null, createdAt: '2026-12-01T00:00:00Z',
  profileId: uuid('2'), profileName: 'Dave P.', suburb: 'Paddington', jobTitle: 'Hot water unit',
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
  return render(<QueryClientProvider client={qc}><ReviewBoard /></QueryClientProvider>)
}
afterEach(() => vi.unstubAllGlobals())

describe('Reviews', () => {
  it('filled: row detail, tradie filter, all-reviews distribution, no auto-ask switch', async () => {
    mockFetch((url) => {
      if (url.includes('/reviews/summary')) return ok(summary)
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Great work.')).toBeTruthy())
    // Row detail: job, suburb, tradie (ADR-0042 B1).
    expect(screen.getByText(/Hot water unit · Paddington · Tradie: Dave P\./)).toBeTruthy()
    // Tradie filter chips from byProfile (ADR-0042 B1).
    expect(screen.getByRole('group', { name: 'Filter reviews by tradie' })).toBeTruthy()
    expect(screen.getByText('Sam T.')).toBeTruthy()
    // Distribution labelled over all reviews (ADR-0042 B1).
    expect(screen.getByRole('list', { name: 'Review ratings (all reviews)' })).toBeTruthy()
    // Auto-ask switch stays removed (ADR-0042 §6).
    expect(screen.queryByText(/Auto-ask/i)).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('tradie filter asks the server for that profile only', async () => {
    const samReview = { ...review, id: uuid('7'), profileId: uuid('3'), profileName: 'Sam T.', body: 'Quick repair.' }
    const fn = mockFetch((url) => {
      const { pathname, searchParams } = new URL(url, window.location.origin)
      if (pathname === '/v1/reviews/summary') return ok(summary)
      const selected = searchParams.get('profileId')
      const items = [review, samReview].filter(item => !selected || item.profileId === selected)
      return ok({ items, nextCursor: null })
    })
    renderPage()
    await screen.findByText('Great work.')
    fireEvent.click(await screen.findByText('Sam T.'))
    await waitFor(() => {
      const calls = fn.mock.calls.map(([url]) => new URL(url, window.location.origin))
        .filter(url => url.pathname === '/v1/reviews')
      expect(calls.map(url => url.searchParams.getAll('profileId'))).toEqual([[], [samReview.profileId]])
    })
    await screen.findByText('Quick repair.')
    expect(screen.queryByText('Great work.')).toBeNull()
  })

  it('reply confirm sends a key', async () => {
    const fn = mockFetch((url) => {
      if (url.includes('/reviews/summary')) return ok(summary)
      if (url.includes('/reply')) return ok({ ok: true })
      if (url.includes('/reviews')) return ok({ items: [review], nextCursor: null })
      return ok({})
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('Great work.')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Reply to Sarah K.' }))
    const dialog = screen.getByRole('alertdialog')
    const field = within(dialog).getByLabelText('Reply to Sarah K.')
    expect(document.activeElement).toBe(field)
    expect((within(dialog).getByRole('button', { name: 'Post reply' }) as HTMLButtonElement).disabled).toBe(true)
    for (const value of ['Tha', 'Thanks!']) {
      fireEvent.change(field, { target: { value } })
      expect(document.activeElement).toBe(field)
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Post reply' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u, i]) => String(u).includes('/reply') && (i as RequestInit)?.method === 'PUT')
      expect(call).toBeTruthy()
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('empty', async () => {
    mockFetch((url) => (url.includes('/reviews/summary') ? ok({ averageRating: null, count: 0, needsReplyCount: 0 }) : ok({ items: [], nextCursor: null })))
    renderPage()
    await screen.findByText('No reviews yet')
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull()
  })

  it('checks loaded pages for replies and resets the filter without implying a business-wide count', async () => {
    mockFetch(url => {
      if (url.includes('/summary')) return ok(summary)
      if (url.includes('cursor=')) return ok({ items: [], nextCursor: null })
      return ok({ items: [{ ...review, reply: 'Thanks!' }], nextCursor: uuid('9') })
    })
    renderPage()
    await screen.findByText('Great work.')
    fireEvent.click(screen.getByRole('button', { name: 'Needs a reply' }))
    expect(screen.getByText(/No matches in the reviews loaded/)).toBeTruthy()
    expect(screen.queryByText('No reviews yet')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Load more reviews' }))
    await screen.findByText('No reviews match these filters')
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Great work.')).toBeTruthy()
  })

  it('error with retry', async () => {
    await expectRetryRecovery(renderPage, {
      '/v1/reviews/summary': [summary, 'By tradie'],
      '/v1/reviews': [{ items: [review], nextCursor: null }, 'Great work.'],
    })
  })
})
