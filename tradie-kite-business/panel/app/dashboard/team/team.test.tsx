import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import TeamPage from './page'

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
}))

vi.mock('../../panel-session', () => ({
  usePanelSession: () => session.current,
  usePanelSessionActions: () => ({ signOut: async () => {}, signingOut: false, notice: '' }),
}))

const ORG_ID = '99999999-9999-4999-8999-999999999999'
const OWNER_ID = '11111111-1111-4111-8111-111111111111'
const TRADIE_ID = '22222222-2222-4222-8222-222222222222'
const INVITE_ID = '33333333-3333-4333-8333-333333333333'

const baseDirectory = {
  orgId: ORG_ID,
  orgName: 'Mitchell Trade Services',
  timezone: 'Australia/Brisbane',
  seatLimit: 5,
  activeCount: 2,
  members: [
    {
      profileId: OWNER_ID,
      displayName: 'Dave Mitchell',
      role: 'owner' as const,
      tradeType: 'PLUMBER',
      licenceStatus: 'ok' as const,
      licenceExpiresAt: '2028-06-30T00:00:00.000Z',
      sharedDocCount: 3,
      expiringSoonCount: 0,
      expiredCount: 0,
      jobsThisWeek: 5,
      openJobsCount: 5,
      inProgressJobsCount: 0,
      joinedAt: '2026-01-01T00:00:00.000Z',
      isSelf: true,
    },
    {
      profileId: TRADIE_ID,
      displayName: 'Minh Tran',
      role: 'tradie' as const,
      tradeType: 'ELECTRICIAN',
      licenceStatus: 'blocked' as const,
      licenceExpiresAt: '2026-12-15T00:00:00.000Z',
      sharedDocCount: 2,
      expiringSoonCount: 0,
      expiredCount: 1,
      jobsThisWeek: 4,
      openJobsCount: 3,
      inProgressJobsCount: 1,
      joinedAt: '2026-03-01T00:00:00.000Z',
      isSelf: false,
    },
  ],
  invites: [{
    id: INVITE_ID,
    displayName: 'Luke Kelly',
    phoneEnding: '5678',
    role: 'tradie' as const,
    expiresAt: '2027-01-08T00:00:00.000Z',
    createdAt: '2027-01-01T00:00:00.000Z',
  }],
  joinCode: { active: false, expiresAt: null, version: 0 },
}

function renderWithQuery(node: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}

afterEach(() => {
  vi.unstubAllGlobals()
  session.current = { ...session.current, role: 'owner' }
})

describe('ADR-0175 + ADR-0183 · Team & Licences Airy SaaS UI', () => {
  it('renders flat crew table, opens Join Code & Invite dialogs, and submits with Idempotency-Key', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/v1/team/join-code') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ active: true, code: 'K7M4XP', expiresAt: '2027-01-02T00:00:00.000Z', version: 1 }),
        }
      }
      if (url.includes('/v1/team/invites') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: INVITE_ID, displayName: 'Sam Patel', phoneEnding: '9012', role: 'manager',
            expiresAt: '2027-01-08T00:00:00.000Z', createdAt: '2027-01-01T00:00:00.000Z',
          }),
        }
      }
      return { ok: true, status: 200, json: async () => baseDirectory }
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithQuery(<TeamPage />)

    await waitFor(() => expect(screen.getByText('Dave Mitchell')).toBeTruthy())
    expect(screen.getByText('1 expired licence blocks dispatch')).toBeTruthy()
    expect(screen.queryByText('Sample data')).toBeNull()

    // Open Join Code dialog from compact header trigger
    fireEvent.click(screen.getByRole('button', { name: /Join code/i }))
    const joinDialog = await screen.findByRole('dialog')
    fireEvent.click(within(joinDialog).getByRole('button', { name: /Generate 24-hour code/ }))
    await waitFor(() => expect(screen.getAllByText('K7M4XP').length).toBeGreaterThan(0))
    fireEvent.keyDown(joinDialog, { key: 'Escape' })

    // Open Invite dialog from primary CTA
    fireEvent.click(screen.getByRole('button', { name: 'Invite member' }))
    const inviteDialog = await screen.findByRole('dialog')
    fireEvent.change(within(inviteDialog).getByLabelText('Australian mobile number'), { target: { value: '0412 349 012' } })
    fireEvent.change(within(inviteDialog).getByLabelText('Name (optional)'), { target: { value: 'Sam Patel' } })
    fireEvent.click(within(inviteDialog).getByRole('radio', { name: 'Manager' }))
    fireEvent.click(within(inviteDialog).getByRole('button', { name: 'Send invite' }))

    await waitFor(() => expect(screen.getByText(/Invite created for Sam Patel as Manager/)).toBeTruthy())

    const inviteCall = fetchMock.mock.calls.find(([u, i]) => String(u).includes('/v1/team/invites') && (i as RequestInit)?.method === 'POST')
    expect(inviteCall).toBeTruthy()
    const headers = new Headers((inviteCall![1] as RequestInit).headers)
    expect(headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('shows open & in-progress handover warning before removing a team member', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes(`/v1/team/members/${TRADIE_ID}/remove`) && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, unassignedCount: 3, handoverInProgressCount: 1, revokedSessionsCount: 2 }),
        }
      }
      return { ok: true, status: 200, json: async () => baseDirectory }
    })
    vi.stubGlobal('fetch', fetchMock)

    renderWithQuery(<TeamPage />)
    await waitFor(() => expect(screen.getByText('Minh Tran')).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Remove Minh Tran from team' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/3 open jobs/)).toBeTruthy()
    expect(within(dialog).getByText(/1 job is currently in progress and will need urgent handover/)).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove from team' }))
    await waitFor(() =>
      expect(screen.getByText(/Removed Minh Tran and revoked their access\. 3 open jobs moved to Unassigned\./)).toBeTruthy(),
    )
  })

  it('renders read-only crew & licence directory for managers without owner controls', async () => {
    session.current = { ...session.current, role: 'manager' }
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ...baseDirectory, invites: [], joinCode: null }),
    })))

    renderWithQuery(<TeamPage />)
    await waitFor(() => expect(screen.getByText('Minh Tran')).toBeTruthy())
    expect(screen.getByText('Manager view · Read only')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Invite member' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Join code/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Remove Minh Tran/ })).toBeNull()
  })
})
