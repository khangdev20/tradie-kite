import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import { Alert, ScrollView, TextInput } from 'react-native'
import { AppText, Button, NavHeader, SlideAction, ThemeProvider } from '@tradiemate/ui-native'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'
import { TradieMapView } from '../../src/components/maps/TradieMapView'
import api, { ApiError } from '../../src/services/apiService'

jest.mock('../../src/services/apiService', () => ({
  __esModule: true, default: { get: jest.fn(), patch: jest.fn() }, ApiError: class extends Error {},
}))
jest.mock('../../src/components/maps/TradieMapView', () => ({ TradieMapView: jest.fn(() => null) }))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))
jest.mock('../../src/services/location', () => ({}))
jest.mock('../../src/hooks/useNetworkState', () => ({ useNetworkState: () => ({ isConnected: true }) }))
const mockQueue: unknown[] = []
const mockRemove = jest.fn()
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: mockQueue }),
  useOfflineQueueStore: { getState: () => ({ queue: mockQueue, removeFromQueue: mockRemove }) },
}))
const mockRead = jest.fn()
let mockOwner = 'owner'
jest.mock('../../src/offline/snapshots', () => ({
  snapshotOwner: () => mockOwner,
  snapshot: (key: string) => mockRead(key),
  saveSnapshot: jest.fn(),
}))
let mockRole = 'owner'
let mockCurrent = true
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (value: unknown) => unknown) => select({
    profileContextCurrent: mockCurrent,
    profileContext: { activeProfile: { id: 'p1', role: mockRole } },
  }),
}))

const quote = {
  id: 'q1', gstCents: 1000, totalCents: 11000,
  items: [{ description: 'Mixer', quantity: 1, unitPriceCents: 10000, lineTotalCents: 10000 }],
}
let view: Renderer.ReactTestRenderer
const goBack = jest.fn()

async function open(cached: unknown, status = 'IN_PROGRESS', invoice?: object, notes?: string | null) {
  mockRead.mockImplementation(key => key === 'invoice-quotes:owner:j1' ? cached : undefined)
  const job = { id: 'j1', status, title: 'Tap replacement', customerName: 'Sarah', address: 'Bardon', invoice, notes,
    ...(status === 'UPCOMING' && { scheduledAt: '2030-01-10T09:00:00Z', version: 1 }) }
  ;(api.get as jest.Mock).mockResolvedValue({ success: true, data: job })
  await act(async () => {
    view = Renderer.create(
      <ThemeProvider scheme="dark">
        <JobDetailScreen navigation={{ goBack }} route={{ params: { jobId: 'j1' } }} />
      </ThemeProvider>,
    )
  })
  expect(api.get).toHaveBeenCalledTimes(1)
  expect(api.get).toHaveBeenCalledWith('/jobs/j1')
  return view.root.findAllByType(AppText).map(node => node.props.children)
}
afterEach(async () => {
  await act(async () => view.unmount())
  jest.restoreAllMocks()
  jest.clearAllMocks()
  mockQueue.length = 0
  mockOwner = 'owner'
  mockCurrent = true
  mockRole = 'owner'
})

const paused = { id: 'paused', profileId: 'p1', action: 'UPDATE_NOTES', noteConflict: true,
  payload: { jobId: 'j1', notes: 'On site', baseNotes: 'Yesterday' } }
function choose(label: string) {
  const prompt = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  view.root.findAllByType(Button).find(node => node.props.label === label)!.props.onPress()
  return prompt.mock.calls.at(-1)![2]![1].onPress!
}

it('keeps a scheduled job movable while its notes need review', async () => {
  mockQueue.push(paused)
  const labels = await open(undefined, 'UPCOMING', undefined, 'Saved')
  expect(labels).toContain('Choose which notes to keep')
  expect(labels).not.toContain('Waiting to sync')
  expect(view.root.findAllByType(Button).some(button => button.props.label === 'Reschedule')).toBe(true)
})

it('reopens a paused note, shows both copies and confirms even an empty saved copy before discarding', async () => {
  mockQueue.push(paused)
  const labels = await open(undefined, 'IN_PROGRESS', undefined, null)
  expect(labels).toEqual(expect.arrayContaining(['On this device', 'On site', 'Saved on the job', 'No notes']))
  expect(view.root.findAllByType(TextInput)).toHaveLength(0)
  const confirm = choose('Keep saved notes')
  expect(api.patch).not.toHaveBeenCalled()
  expect(mockRemove).not.toHaveBeenCalled()
  ;(api.patch as jest.Mock).mockResolvedValueOnce({ data: { id: 'j1', notes: null } })
  await act(async () => { await confirm() })
  expect(api.patch).toHaveBeenCalledWith('/jobs/j1/notes', { notes: '', baseNotes: '' },
    { headers: { 'X-Expected-Profile-Id': 'p1' } })
  expect(mockRemove).toHaveBeenCalledWith('paused')
})

it('refreshes both copies after another conflict and requires a new decision against the latest text', async () => {
  mockQueue.push(paused)
  await open(undefined, 'IN_PROGRESS', undefined, 'Yesterday afternoon')
  ;(api.patch as jest.Mock).mockRejectedValueOnce(Object.assign(new ApiError('Changed'), {
    status: 409, code: 'NOTES_CONFLICT',
  }))
  ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: {
    id: 'j1', status: 'IN_PROGRESS', title: 'Tap replacement', notes: 'This morning',
  } })
  await act(async () => { await choose('Use my notes')() })
  expect(mockRemove).not.toHaveBeenCalled()
  expect(api.patch).toHaveBeenCalledTimes(1)
  expect(view.root.findAllByType(AppText).map(node => node.props.children)).toEqual(
    expect.arrayContaining(['On site', 'This morning', 'The saved notes changed again. Review both versions.']))
  ;(api.patch as jest.Mock).mockResolvedValueOnce({ data: { id: 'j1', notes: 'On site' } })
  await act(async () => { await choose('Use my notes')() })
  expect((api.patch as jest.Mock).mock.calls[1][1]).toEqual({ notes: 'On site', baseNotes: 'This morning' })
  expect(mockRemove).toHaveBeenCalledWith('paused')
})

it('does not offer to overwrite or discard when the saved field is unknown', async () => {
  mockQueue.push(paused)
  const labels = await open(undefined)
  expect(labels).toContain('Check the latest saved notes before choosing.')
  expect(view.root.findAllByType(Button).some(node => node.props.label === 'Use my notes')).toBe(false)
})

it('acknowledges an identical fresh copy on reopening after a lost response, without writing again', async () => {
  mockQueue.push(paused)
  await open(undefined, 'IN_PROGRESS', undefined, 'On site')
  expect(mockRemove).toHaveBeenCalledWith('paused')
  expect(api.patch).not.toHaveBeenCalled()
})

it.each([{ id: 'j1' }, { id: 'other', notes: '' }])('does not discard on an invalid confirmation %#', async data => {
  mockQueue.push(paused)
  await open(undefined, 'IN_PROGRESS', undefined, null)
  ;(api.patch as jest.Mock).mockResolvedValueOnce({ data })
  await act(async () => { await choose('Keep saved notes')() })
  expect(mockRemove).not.toHaveBeenCalled()
})

it('ignores an old confirmation after switching profiles and a response for a superseded note', async () => {
  mockQueue.push(paused)
  await open(undefined, 'IN_PROGRESS', undefined, 'Original')
  const confirm = choose('Use my notes')
  mockOwner = 'other'
  await act(async () => { await confirm() })
  expect(api.patch).not.toHaveBeenCalled()
  mockOwner = 'owner'
  ;(api.patch as jest.Mock).mockImplementationOnce(async () => {
    mockQueue[0] = { ...paused, id: 'newer' }
    return { data: { id: 'j1', notes: 'On site' } }
  })
  await act(async () => { await choose('Use my notes')() })
  expect(api.patch).toHaveBeenCalledTimes(1)
  expect(mockRemove).not.toHaveBeenCalled()
})

it('shows a single validated saved quote with the active job and keeps the finish slider', async () => {
  const labels = await open([quote])
  expect(labels).toEqual(expect.arrayContaining(['Mixer', '$110.00', 'Saved copy', 'Accepted quote']))
  expect(view.root.findByType(SlideAction).props.label).toMatch(/Slide to (complete|finish)/)
  expect(view.root.findByType(TradieMapView)).toBeDefined()
})

it('keeps the map and slider stable as the job title enters and leaves the header', async () => {
  await open([quote])
  const scroll = () => view.root.findByType(ScrollView)
  const slider = view.root.findByType(SlideAction).props
  const map = jest.mocked(TradieMapView)
  map.mockClear()
  const offsets = [[5, false], [64, false], [65, true], [120, true], [61, true], [58, false], [0, false]] as const
  for (const [y, visible] of offsets) {
    act(() => { scroll().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } }) })
    const header = view.root.findByType(NavHeader)
    expect(header.props.scrolled).toBe(y > 4)
    expect(header.props.compactTitle).toMatchObject({ title: 'Tap replacement', visible })
  }
  expect(map).not.toHaveBeenCalled()
  expect(view.root.findByType(SlideAction).props).toBe(slider)
  expect(view.root.findByType(NavHeader).props.title).toBe('Job')
  expect(api.get).toHaveBeenCalledTimes(1)
})

it('follows a wrapped heading and updates the accessible title if the font changes while stationary', async () => {
  await open(undefined)
  const heading = () => view.root.findByType(ScrollView).findByProps({ variant: 'heading' })
  const layout = (height: number) => act(() => {
    heading().props.onLayout({ nativeEvent: { layout: { y: 28, height } } })
  })
  const pinned = (visible: boolean) => {
    expect(view.root.findByType(NavHeader).props.compactTitle.visible).toBe(visible)
    expect(heading().props.accessibilityElementsHidden).toBe(visible)
    expect(heading().props.importantForAccessibility).toBe(visible ? 'no-hide-descendants' : 'auto')
  }
  layout(90)
  act(() => { view.root.findByType(ScrollView).props.onScroll({ nativeEvent: { contentOffset: { y: 88 } } }) })
  pinned(false)
  layout(30)
  pinned(true)
  layout(90)
  pinned(false)
})

it('keeps Back and the pending change indicator available in both header states', async () => {
  mockQueue.push({ action: 'UPDATE_NOTES', payload: { jobId: 'j1', notes: 'Check pressure' } })
  await open(undefined)
  for (const y of [0, 120]) {
    act(() => { view.root.findByType(ScrollView).props.onScroll({ nativeEvent: { contentOffset: { y } } }) })
    const header = view.root.findByType(NavHeader)
    expect(header.findByProps({ accessibilityLabel: 'Status change waiting to sync' })).toBeDefined()
    expect(header.findByProps({ accessibilityLabel: 'Back' })).toBeDefined()
  }
  view.root.findByType(NavHeader).props.onLeadingPress()
  expect(goBack).toHaveBeenCalledTimes(1)
})

it.each([
  { role: 'owner', current: true, cache: [quote, { ...quote, id: 'q2' }] },
  { role: 'owner', current: true, cache: [{ ...quote, totalCents: 5 }] },
  { role: 'owner', current: false, cache: [quote] },
  { role: 'tradie', current: true, cache: [quote] },
])('omits ambiguous, invalid or inaccessible quotes (case $#)', async ({ role, current, cache }) => {
  mockCurrent = current
  mockRole = role
  expect(await open(cache)).not.toContain('Accepted quote')
  if (!current || role === 'tradie') expect(mockRead).not.toHaveBeenCalledWith(expect.stringContaining('invoice-quotes:'))
})

it('prioritises the issued invoice and removes the travel map after completion', async () => {
  const labels = await open([quote], 'INVOICED', { invoiceNumber: 'INV-43', totalCents: 13000 })
  expect(labels).toEqual(expect.arrayContaining(['INV-43', '$130.00']))
  expect(labels).not.toContain('Accepted quote')
  expect(view.root.findAllByType(TradieMapView)).toHaveLength(0)
})
