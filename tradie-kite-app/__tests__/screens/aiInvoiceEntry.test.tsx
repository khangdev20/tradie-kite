import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { InvoiceListScreen } from '../../src/screens/invoices/InvoiceListScreen'
import { InvoiceScreen } from '../../src/screens/invoices/InvoiceScreen'
import { AIInvoiceScreen } from '../../src/screens/invoices/debug/AIInvoiceScreen'
import { InvoiceSampleScreen } from '../../src/screens/invoices/debug/InvoiceSampleScreen'

const mockProfile = { id: 'profile', orgId: 'org', role: 'owner' }
const mockAccount = { tradieId: 'owner', profileContext: { activeProfile: mockProfile } }
const mockQueue: { action: string; payload: { jobId: string } }[] = []
const mockEnqueue = jest.fn()
let mockOnline = true
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select?: (s: typeof mockAccount) => unknown) => select ? select(mockAccount) : mockAccount,
}))
jest.mock('../../src/hooks/useNetworkState', () => ({ useNetworkState: () => ({ isConnected: mockOnline }) }))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue, resolveId: (id: string) => id, addToQueue: mockEnqueue }),
}))
jest.mock('../../src/offline/snapshots', () => ({
  snapshotOwner: () => mockProfile.id, snapshot: jest.fn(), saveSnapshot: jest.fn(),
}))
jest.mock('../../src/services/apiService', () => ({
  __esModule: true, default: { get: jest.fn(), post: jest.fn() }, ApiError: class extends Error {},
}))

const job = { id: 'new', status: 'COMPLETED', title: 'Replace tap', notes: '3 hr at $95/hr', invoice: null, updatedAt: 'today' }
const settings = { hasAbn: true, gstRegistered: true, canSuggestInvoiceLines: true, acceptedQuotes: [] }
const draft = { profileId: 'profile', hasNotes: true }
const get = api.get as jest.Mock
const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) }
const picker = <AIInvoiceScreen navigation={navigation as never} route={{ key: 'picker', name: 'AIInvoice' }} />
const builder = <InvoiceScreen navigation={navigation} route={{
  name: 'InvoiceBuilder', params: { jobId: job.id, draftFromNotes: draft },
}} />
let r: TestRenderer.ReactTestRenderer
async function render(screen: React.ReactElement) {
  await act(async () => { r = TestRenderer.create(<ThemeProvider scheme="light">{screen}</ThemeProvider>) })
}
function button(label: string) {
  return r.root.findAll(n => (n.props.accessibilityLabel === label || n.props.label === label)
    && typeof n.props.onPress === 'function')[0]?.props
}
async function press(label: string) {
  await act(async () => { await button(label).onPress() })
}
const visible = (text: string) => r.root.findAll(n => n.props.children === text).length > 0
const ok = (data: unknown) => ({ success: true, data })
beforeEach(() => {
  mockProfile.id = 'profile'
  mockOnline = true
  mockQueue.length = 0
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/invoices?')) return ok({ invoices: [] })
    if (url === '/jobs') return ok({ jobs: [job] })
    if (url === '/jobs/new') return ok(job)
    if (url === '/invoices/settings') return ok(settings)
    throw new Error(url)
  })
})
afterEach(async () => {
  await act(async () => { r?.unmount() })
  expect(api.post).not.toHaveBeenCalled()
  expect(mockEnqueue).not.toHaveBeenCalled()
  jest.clearAllMocks()
})

it.each(['empty', 'error'])('keeps the entry reachable on an %s list without preloading jobs', async state => {
  if (state === 'error') get.mockRejectedValueOnce(new Error('offline'))
  await render(<InvoiceListScreen navigation={navigation} />)
  await press('AI Invoice, draft from notes')
  expect(navigation.navigate).toHaveBeenCalledWith('AIInvoice')
  expect(get.mock.calls.map(([url]) => url)).toEqual(['/invoices?limit=100'])
})

it('keeps the sample available while jobs are loading and after an error', async () => {
  let fail!: (error: Error) => void
  get.mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
  await render(picker)
  expect(button('Try a sample')).toBeDefined()
  await act(async () => { fail(new Error('timeout')) })
  expect(button('Try again')).toBeDefined()
  await press('Try a sample')
  expect(navigation.navigate).toHaveBeenCalledWith('AIInvoiceSample')
})

it('opens the sample offline without loading any jobs', async () => {
  mockOnline = false
  await render(picker)
  await press('Try a sample')
  expect(navigation.navigate).toHaveBeenCalledWith('AIInvoiceSample')
  expect(get).not.toHaveBeenCalled()
})

it('previews locally, lets the reader edit the subtotal, and closes without creating an invoice', async () => {
  await render(<InvoiceSampleScreen navigation={navigation as never} route={{ key: 'sample', name: 'AIInvoiceSample' }} />)
  const preview = 'Preview suggested line'
  expect(button(preview).disabled).toBe(true)
  await press('Replaced a kitchen tap. Labour 3 hrs at $95/hr ex GST.')
  await press(preview)
  expect(visible('$285.00')).toBe(true)
  const quantity = r.root.findByProps({ accessibilityLabel: 'Item 1 Quantity' })
  await act(async () => { quantity.props.onChangeText('2') })
  expect(visible('$190.00')).toBe(true)
  expect(button('Create invoice')).toBeUndefined()
  await press('Close sample')
  expect(navigation.goBack).toHaveBeenCalledTimes(1)
  expect(get).not.toHaveBeenCalled()
})

it('offers only completed, unbilled work and rechecks the chosen job under the same profile', async () => {
  const invoice = { id: 'i', invoiceNumber: 'INV', totalCents: 300, createdAt: '2026-12-29' }
  mockQueue.push({ action: 'CREATE_INVOICE', payload: { jobId: 'queued' } })
  get.mockResolvedValueOnce(ok({ jobs: [job, { ...job, id: 'paid', title: 'Paid' },
    { ...job, id: 'next', title: 'Upcoming', status: 'UPCOMING' }, { ...job, id: 'queued', title: 'Queued' }] }))
    .mockResolvedValueOnce(ok({ invoices: [{ ...invoice, jobId: 'paid', status: 'PAID' },
      { ...invoice, id: 'void', jobId: 'new', status: 'VOID' }] }))
  await render(picker)
  for (const title of ['Paid', 'Upcoming', 'Queued']) expect(button(title)).toBeUndefined()
  await press(job.title)
  expect(get).toHaveBeenCalledWith('/jobs/new', expect.objectContaining({ headers: { 'X-Expected-Profile-Id': 'profile' } }))
  expect(navigation.navigate).toHaveBeenCalledWith('InvoiceBuilder', { jobId: job.id, jobTitle: job.title, draftFromNotes: draft })
})

it.each(['invoiced', 'switched', 'queued'])('does not open a stale job if %s during the check', async change => {
  await render(picker)
  let finish!: (data: unknown) => void
  get.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await press(job.title)
  if (change === 'switched') mockProfile.id = 'another'
  if (change === 'queued') {
    mockQueue.push({ action: 'CREATE_INVOICE', payload: { jobId: job.id } })
    await act(async () => { r.update(<ThemeProvider scheme="light"><AIInvoiceScreen {...picker.props} /></ThemeProvider>) })
  }
  await act(async () => { finish(ok({ ...job, invoice: change === 'invoiced' ? { id: 'invoice' } : null })) })
  expect(navigation.navigate).not.toHaveBeenCalled()
})

it('opens the selector for an eligible job and waits for an explicit send', async () => {
  await render(builder)
  const send = 'Send selected notes to OpenAI'
  expect(button(send).disabled).toBe(true)
  await press(job.notes)
  expect(button(send).disabled).toBe(false)
})

it('explains unavailable AI and leaves manual entry accessible', async () => {
  get.mockResolvedValueOnce(ok({ ...settings, canSuggestInvoiceLines: false }))
  await render(builder)
  expect(visible('AI drafting is unavailable for this job. You can add items manually.')).toBe(true)
  expect(button('Send selected notes to OpenAI')).toBeUndefined()
  expect(button('Add item')).toBeDefined()
})

it('keeps unsynced notes out of the selector even when the server would permit it', async () => {
  mockQueue.push({ action: 'UPDATE_NOTES', payload: { jobId: job.id } })
  await render(builder)
  expect(button('Send selected notes to OpenAI')).toBeUndefined()
  expect(visible('Sync your edits before drafting from notes. You can still add items manually.')).toBe(true)
})

it('exits the builder on a profile switch before looking up the previous job', async () => {
  mockProfile.id = 'another'
  await render(builder)
  expect(navigation.goBack).toHaveBeenCalled()
  expect(get).not.toHaveBeenCalled()
})
