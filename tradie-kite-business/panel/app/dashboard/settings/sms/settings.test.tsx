import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SmsSettingsPage from './page'
import UnsubscribePage from '../../../sms/unsubscribe/page'

const session = vi.hoisted(() => ({ role: 'owner', orgId: 'business', profileId: 'profile', orgName: 'Clearwater' }))
vi.mock('../../../panel-session', () => ({ usePanelSession: () => session }))
const response = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

function settings(reason: string | null = null) {
  const data = { enabled: false, active: false, reason, revision: 2, timezone: 'Australia/Sydney', oneWay: false }
  const fetcher = vi.fn(async (_path: string, init: RequestInit) => response(init?.method === 'POST'
    ? { ...data, active: true, enabled: true, revision: 3 } : data))
  vi.stubGlobal('fetch', fetcher)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <SmsSettingsPage />
  </QueryClientProvider>)
  return fetcher
}
afterEach(() => {
  session.role = 'owner'
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})
describe('ADR-0180 text-back preferences', () => {
  it('confirms before enabling and scopes the versioned write to the current profile', async () => {
    const fetcher = settings()
    const toggle = await screen.findByRole('switch', { name: 'Missed-call text-back' })
    fireEvent.click(toggle)
    fireEvent.click(screen.getByText('Cancel'))
    expect(fetcher).toHaveBeenCalledTimes(1)
    fireEvent.click(toggle)
    fireEvent.click(screen.getByText('Turn on replies'))
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'))
    const init = fetcher.mock.calls[1][1]
    expect(JSON.parse(String(init.body))).toEqual({ enabled: true, revision: 2 })
    expect(new Headers(init.headers).get('x-expected-profile-id')).toBe(session.profileId)
    expect(new Headers(init.headers).get('idempotency-key')).toBeTruthy()
  })
  it('shows a read-only setting to a manager', async () => {
    session.role = 'manager'
    settings()
    expect((await screen.findByRole('switch')).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/Only the business owner/)).toBeTruthy()
  })
  it('blocks activation without the request link', async () => {
    settings('request_link')
    expect((await screen.findByRole('switch')).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/Enable your request link/)).toBeTruthy()
  })
  it('does not submit a bare link', async () => {
    vi.stubGlobal('fetch', vi.fn())
    render(<UnsubscribePage />)
    await screen.findByRole('alert')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('sends the fragment in the body without cookies, removes it from history and offers retry', async () => {
    window.location.hash = 'fixture-only'
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(response({ stopped: true }))
    vi.stubGlobal('fetch', fetcher)
    render(<UnsubscribePage />)
    fireEvent.click(await screen.findByText('Try again'))
    expect(window.location.hash).toBe('')
    await screen.findByText(/You’ve unsubscribed/)
    expect(fetcher).toHaveBeenLastCalledWith('/public/panel/sms/unsubscribe', expect.objectContaining({
      method: 'POST', credentials: 'omit', body: JSON.stringify({ token: 'fixture-only' }),
    }))
  })
})
