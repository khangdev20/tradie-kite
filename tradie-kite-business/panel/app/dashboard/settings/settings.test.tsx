import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import SettingsPage from './page'

const session = vi.hoisted(() => ({
  current: {
    accountId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    profileId: '11111111-1111-4111-8111-111111111111',
    orgId: '99999999-9999-4999-8999-999999999999',
    role: 'owner' as 'owner' | 'manager',
    expiresAt: '2027-01-02T00:00:00.000Z',
    orgName: 'Mitchell Trade Services',
    timezone: 'Australia/Brisbane',
  },
  signOut: vi.fn(async () => {}),
}))

vi.mock('../../panel-session', () => ({
  usePanelSession: () => session.current,
  usePanelSessionActions: () => ({ signOut: session.signOut, signingOut: false, notice: '' }),
}))

const ORG_ID = '99999999-9999-4999-8999-999999999999'
const ACT_1 = '11111111-1111-4111-8111-111111111101'
const ACT_2 = '11111111-1111-4111-8111-111111111102'

const baseSettings = {
  orgId: ORG_ID,
  name: 'Mitchell Trade Services',
  abn: '51824753556',
  abnVerified: true,
  gstRegistered: true,
  timezone: 'Australia/Brisbane',
  publicPhone: '0412 345 678',
  publicAddress: '12 Latrobe Tce, Paddington QLD 4064',
  defaultInvoiceDueDays: 7 as const,
  settingsRevision: 1,
}

const activityPage1 = {
  items: [{
    id: ACT_1,
    at: '2027-01-01T02:00:00.000Z',
    actorName: 'Dave Mitchell',
    actorRole: 'owner' as const,
    action: 'settings.invoice_terms_updated',
    entity: 'organisation',
    entityId: ORG_ID,
    summary: 'Changed default invoice payment terms from 7 days to 14 days',
    source: 'panel' as const,
    outcome: 'recorded' as const,
  }],
  nextCursor: `2027-01-01T02:00:00.000Z|${ACT_1}`,
  retentionMonths: 12 as const,
  windowFrom: '2026-01-01T02:00:00.000Z',
  timezone: 'Australia/Brisbane',
}

const activityPage2 = {
  items: [{
    id: ACT_2,
    at: '2026-12-20T05:00:00.000Z',
    actorName: 'Minh Tran',
    actorRole: 'manager' as const,
    action: 'quote.sent',
    entity: 'quote',
    entityId: ACT_2,
    summary: 'Sent quote',
    source: 'panel' as const,
    outcome: 'recorded' as const,
  }],
  nextCursor: null,
  retentionMonths: 12 as const,
  windowFrom: '2026-01-01T02:00:00.000Z',
  timezone: 'Australia/Brisbane',
}

function renderWithQuery(node: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}

afterEach(() => {
  vi.unstubAllGlobals()
  session.current = { ...session.current, role: 'owner' }
  session.signOut.mockClear()
})

describe('ADR-0176 Stage 2 · Settings & Activity Log UI', () => {
  it('loads real org settings and updates default invoice payment terms with confirmation & Idempotency-Key', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/v1/settings/activity')) {
        return { ok: true, status: 200, json: async () => activityPage1 }
      }
      if (url.includes('/v1/settings') && init?.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ...baseSettings, defaultInvoiceDueDays: 14, settingsRevision: 2 }),
        }
      }
      return { ok: true, status: 200, json: async () => baseSettings }
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithQuery(<SettingsPage />)

    await waitFor(() => expect(screen.getByText('Mitchell Trade Services')).toBeTruthy())
    expect(screen.getByText('51 824 753 556')).toBeTruthy()
    expect(screen.getByText('ABN verified')).toBeTruthy()
    expect(screen.queryByText('Sample data')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: '14 days' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Change default payment terms to 14 days/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save payment terms' }))

    await waitFor(() =>
      expect(screen.getByText(/Default invoice payment terms updated to 14 days/)).toBeTruthy(),
    )

    const patchCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')
    expect(patchCall).toBeTruthy()
    const headers = new Headers((patchCall![1] as RequestInit).headers)
    expect(headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    expect(headers.get('X-Expected-Profile-Id')).toBe(session.current.profileId)
    expect(JSON.parse(String((patchCall![1] as RequestInit).body))).toEqual({
      defaultInvoiceDueDays: 14,
      revision: 1,
    })
  })

  it('displays the 12-month immutable activity log and paginates via Load more', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/v1/settings/activity') && url.includes('cursor=')) {
        return { ok: true, status: 200, json: async () => activityPage2 }
      }
      if (url.includes('/v1/settings/activity')) {
        return { ok: true, status: 200, json: async () => activityPage1 }
      }
      return { ok: true, status: 200, json: async () => baseSettings }
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithQuery(<SettingsPage />)
    await waitFor(() => expect(screen.getByText('Mitchell Trade Services')).toBeTruthy())

    fireEvent.click(screen.getByRole('radio', { name: 'Security & Activity' }))
    await waitFor(() =>
      expect(screen.getByText('Changed default invoice payment terms from 7 days to 14 days')).toBeTruthy(),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(screen.getByText('Sent quote')).toBeTruthy())
    expect(screen.getByText('Showing 2 recorded events.')).toBeTruthy()
  })

  it('blocks managers without firing any /v1/settings requests', () => {
    session.current = { ...session.current, role: 'manager' }
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderWithQuery(<SettingsPage />)
    expect(screen.getByText(/Only the business owner can view organisation settings/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
