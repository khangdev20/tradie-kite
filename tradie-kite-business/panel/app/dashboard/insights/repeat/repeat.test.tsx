import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { RepeatRow } from '@tradiemate/contracts/panel'
import RepeatWork from './page'

vi.mock('../../../panel-session', () => ({
  usePanelSession: () => ({ orgId: 'o', profileId: 'p', role: 'manager' }),
}))

const ready: RepeatRow = {
  id: '00000000-0000-4000-8000-000000000001', revision: 'a'.repeat(64),
  title: 'Kitchen maintenance', customer: 'Sample Cafe', lastOn: '2026-10-01', dueOn: '2026-11-12',
  service: 'Grease trap', days: 42, canDraft: true, state: 'ready', phoneSuffix: '0157',
  sms: 'Sample reminder. Reply STOP to opt out.', segments: 1,
}

function setup(stale = false) {
  const rows: RepeatRow[] = [
    ready,
    { ...ready, id: ready.id.replace(/1$/, '2'), customer: 'No consent', state: 'no_consent', sms: null, segments: 0 },
    { ...ready, id: ready.id.replace(/1$/, '3'), customer: 'Stopped', state: 'stopped', sms: null, segments: 0, canDraft: false },
  ]
  const writes: RequestInit[] = []
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    if (init.method === 'POST') {
      writes.push(init)
      return stale
        ? Response.json({ error: 'Refresh this selection.', code: 'CONFLICT', details: { code: 'REPEAT_CHANGED' } }, { status: 409 })
        : Response.json({ changed: 1, skipped: 0, uncertain: 0 })
    }
    return Response.json({ rows, hasMore: false, today: '2026-11-10', timezone: 'Australia/Brisbane' })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RepeatWork /></QueryClientProvider>)
  return writes
}

afterEach(() => vi.unstubAllGlobals())

it('starts unselected, previews exact SMS and posts only approved references with profile and intent headers', async () => {
  const writes = setup()
  fireEvent.click(await screen.findByRole('button', { name: 'Review SMS' }))
  const dialog = within(screen.getByRole('dialog'))
  const send = dialog.getByRole('button', { name: 'Send SMS' }) as HTMLButtonElement
  expect(send.disabled).toBe(true)
  expect(dialog.getByText(ready.sms!)).toBeTruthy()
  expect(dialog.getAllByRole('checkbox').map(el => (el as HTMLInputElement).disabled)).toEqual([false, true, true])
  fireEvent.click(dialog.getByText('Select eligible'))
  expect(dialog.getByText('1 selected · 1 SMS segment')).toBeTruthy()
  expect(writes).toHaveLength(0)
  fireEvent.click(send)
  await screen.findByText('1 reminder submitted.')
  expect(writes).toHaveLength(1)
  const headers = new Headers(writes[0].headers)
  expect(headers.get('x-expected-profile-id')).toBe('p')
  expect(headers.get('idempotency-key')).toBeTruthy()
  expect(JSON.parse(String(writes[0].body))).toEqual({ action: 'sms', view: 'due', rows: [{ id: ready.id, revision: ready.revision }] })
})

it('excludes STOP from drafts and refreshes a stale preview without replaying the write', async () => {
  const writes = setup(true)
  fireEvent.click(await screen.findByRole('button', { name: 'Review drafts' }))
  expect(screen.getAllByRole('checkbox').map(el => (el as HTMLInputElement).disabled)).toEqual([false, false, true])
  fireEvent.click(screen.getByText('Select eligible'))
  expect(screen.getByText('2 selected')).toBeTruthy()
  fireEvent.click(screen.getByText('Create drafts'))
  fireEvent.click(await screen.findByText('Refresh list'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(writes).toHaveLength(1)
})
