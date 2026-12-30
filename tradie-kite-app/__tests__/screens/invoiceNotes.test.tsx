import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import type { InvoiceQuote } from '../../src/screens/invoices/AcceptedQuote'
import { InvoiceNoteDraft } from '../../src/screens/invoices/InvoiceNoteDraft'
import { manualItem, readSuggestions } from '../../src/screens/invoices/draftLines'
import { hasUnsavedNotes, useJobNotes } from '../../src/screens/jobs/useJobNotes'

const mockAuth = { profileContext: { activeProfile: { id: 'profile' } } }
jest.mock('../../src/store/auth.store', () => ({ useAuthStore: (fn: (s: typeof mockAuth) => unknown) => fn(mockAuth) }))
jest.mock('../../src/offline/snapshots', () => ({ snapshotOwner: () => 'org-profile' }))
jest.mock('../../src/services/apiService', () => ({
  __esModule: true, default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() }, ApiError: class extends Error {},
}))
const note = '3 hours labour at $95/hr ex GST.'
const line = { sourceIndex: 0, description: 'Labour', quantity: 3, unit: 'h', unitPriceCents: 9500, reviewReasons: [] }
const response = { data: { lines: [line] } }
const settings = { hasAbn: true, canSuggestInvoiceLines: true, gstRegistered: true }
const job = { id: 'job', status: 'COMPLETED', notes: note + '\nPrivate note', updatedAt: 'today' }
const get = api.get as jest.Mock
const post = api.post as jest.Mock
let r: TestRenderer.ReactTestRenderer
const apply = jest.fn()
const control = (label: string) => r.root.findAll(n => (n.props.accessibilityLabel === label ||
  n.props.label === label) && typeof n.props.onPress === 'function')[0]?.props
async function press(label: string) { await act(async () => { await control(label).onPress() }) }
afterEach(async () => {
  await act(async () => { r?.unmount() })
  jest.resetAllMocks()
})
async function open(quote?: InvoiceQuote) {
  const current = { ...settings, acceptedQuotes: quote ? [quote] : [] }
  get.mockImplementation(async (url: string) => ({ data: url.includes('settings') ? current : job }))
  await act(async () => {
    r = TestRenderer.create(<ThemeProvider scheme="dark">
      <InvoiceNoteDraft jobId="job" profileId="profile" quote={quote} quotes={current.acceptedQuotes} items={[{ description: 'Labour', qty: '2', priceCents: 8500 }]}
        navigation={{}} gstRegistered onApply={apply} onRefresh={jest.fn()} />
    </ThemeProvider>)
  })
  await press('Draft from notes')
  expect(control('Send selected notes to OpenAI').disabled).toBe(true)
  await press(note)
  expect(post).not.toHaveBeenCalled()
}

it('confirms duplicates separately, then adds reviewed lines once without their source', async () => {
  await open()
  post.mockResolvedValue(response)
  await press('Send selected notes to OpenAI')
  expect(post.mock.calls[0][1].excerpts).toEqual([note])
  expect(control('Include item 1').disabled).toBe(true)
  await press('Possible duplicate · Confirm this is additional work')
  expect(control('Add selected lines').disabled).toBe(true)
  await press('Include item 1')
  const add = control('Add selected lines')
  await act(async () => { await Promise.all([add.onPress(), add.onPress()]) })
  expect(apply).toHaveBeenCalledTimes(1)
  expect(apply).toHaveBeenCalledWith([{ description: 'Labour', qty: '3', unit: 'h', priceCents: 9500 }])
  expect(post).toHaveBeenCalledTimes(1)
  const settingsReads = get.mock.calls.filter(([url]) => url === '/invoices/settings')
  expect(settingsReads[0][1].headers['Idempotency-Key']).toBeUndefined()
  expect(settingsReads[1][1].headers['Idempotency-Key']).toEqual(post.mock.calls[0][2].headers['Idempotency-Key'])
})
it('keeps a matching accepted quote and a manual row out of additional work by default', async () => {
  const quote: InvoiceQuote = { id: 'quote', createdAt: 'today', gstCents: 1000, totalCents: 11000,
    items: [{ description: 'Valve', quantity: 2, unitPriceCents: 5000, lineTotalCents: 10000, kind: 'material' }] }
  await open(quote)
  post.mockResolvedValue({ data: { lines: [line, { ...line, description: 'Valve', unit: 'each', quantity: 2, unitPriceCents: 5000 }] } })
  await press('Send selected notes to OpenAI')
  expect(post.mock.calls[0][1].quoteId).toBe('quote')
  expect(control('Include item 1').disabled).toBe(true)
  expect(control('Include item 2').disabled).toBe(true)
  await press('Possible duplicate · Confirm this is additional work')
  await press('Include item 1')
  await press('Add selected lines')
  expect(apply).toHaveBeenCalledWith([{ description: 'Labour', qty: '3', unit: 'h', priceCents: 9500 }])
  expect(quote.items[0].lineTotalCents).toBe(10000)
})
it.each(['notes', 'settings', 'disabled'])('discards a draft if %s changes before applying', async change => {
  await open()
  post.mockResolvedValue(response)
  await press('Send selected notes to OpenAI')
  await press('Possible duplicate · Confirm this is additional work')
  await press('Include item 1')
  get.mockImplementation(async (url: string) => ({ data: url.includes('settings')
    ? { ...settings, gstRegistered: change !== 'settings', canSuggestInvoiceLines: change !== 'disabled' }
    : { ...job, notes: change === 'notes' ? 'A new note' : job.notes } }))
  await press('Add selected lines')
  expect(apply).not.toHaveBeenCalled()
  expect(control('Draft from notes')).toBeDefined()
})
it('ignores responses received after cancelling', async () => {
  await open()
  let finish!: (value: typeof response) => void
  post.mockReturnValue(new Promise(resolve => { finish = resolve }))
  await act(async () => { control('Send selected notes to OpenAI').onPress() })
  await press('Cancel')
  await act(async () => { finish(response) })
  expect(control('Draft from notes')).toBeDefined()
  expect(apply).not.toHaveBeenCalled()
})
it('never preselects or applies an unresolved price or a rounded quantity', () => {
  const [item] = readSuggestions([{ ...line, unitPriceCents: null }], [note])
  expect(item.selected).toBe(false)
  expect(manualItem(item)).toBeNull()
  expect(manualItem({ ...item, price: '100', qty: '1.2345' })).toBeNull()
})
it('serialises saves, flushes the latest edit, and blocks a stale note while saving', async () => {
  let editor!: ReturnType<typeof useJobNotes>
  function Form() { editor = useJobNotes('job', true, () => false); return null }
  let finish!: (value: unknown) => void
  const patch = api.patch as jest.Mock
  patch.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce({ data: { id: 'job', notes: '3 hours' } })
  await act(async () => { r = TestRenderer.create(<Form />) })
  let saved!: Promise<boolean>
  act(() => {
    editor.handleNotesChange('2 hours')
    saved = editor.saveNotes()
    editor.handleNotesChange('3 hours')
    expect(editor.saveNotes()).toBe(saved)
  })
  expect(hasUnsavedNotes('job')).toBe(true)
  await act(async () => { finish({ data: { id: 'job', notes: '2 hours' } }); expect(await saved).toBe(true) })
  expect(patch.mock.calls[1][1]).toEqual({ notes: '3 hours', baseNotes: '2 hours' })
  expect(hasUnsavedNotes('job')).toBe(false)
})
