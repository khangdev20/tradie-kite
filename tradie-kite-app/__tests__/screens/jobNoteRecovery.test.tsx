import React from 'react'
import { Alert } from 'react-native'
import { usePreventRemove } from '@react-navigation/native'
import Renderer, { act } from 'react-test-renderer'
import api from '../../src/services/apiService'
import { hasUnsavedNotes, useJobNotes, useJobNotesExit } from '../../src/screens/jobs/useJobNotes'

let mockOwner = 'org-one'
const mockAliases: Record<string, string> = {}
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueueStore: { getState: () => ({ aliases: mockAliases }) },
}))
let mockOnAuthChange: (state: object, previous: object) => void
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: Object.assign(() => 'profile', {
    subscribe: (cb: typeof mockOnAuthChange) => { mockOnAuthChange = cb },
  }),
}))
jest.mock('../../src/offline/snapshots', () => ({ snapshotOwner: () => mockOwner }))
jest.mock('../../src/services/apiService', () => ({ __esModule: true, default: { patch: jest.fn() } }))

const navigation = { dispatch: jest.fn() }
const enqueue = jest.fn()
const patch = api.patch as jest.Mock
const action = { type: 'POP', target: 'jobs' }
const guard = () => (usePreventRemove as jest.Mock).mock.calls.at(-1)
const leave = () => act(async () => { await guard()[1]({ data: { action } }) })
const respond = (index: number) => act(async () => { (Alert.alert as jest.Mock).mock.calls.at(-1)[2][index].onPress() })
let notes: ReturnType<typeof useJobNotes>
let view: Renderer.ReactTestRenderer
function Form({ online, jobId = 'job' }: { online: boolean; jobId?: string }) {
  notes = useJobNotes(jobId, online, enqueue)
  useJobNotesExit(navigation, notes)
  return null
}

async function open(online = true) {
  await act(async () => { view = Renderer.create(<Form online={online} />) })
  await act(async () => { notes.loadNotes('Older') })
}

beforeEach(() => {
  mockOwner = 'org-one'
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})

afterEach(async () => {
  await act(async () => { view.unmount() })
  mockOnAuthChange({ isAuthenticated: false }, {})
  jest.restoreAllMocks()
  jest.resetAllMocks()
})

it('flushes an outstanding edit on Back, keeping the latest revision if the save fails', async () => {
  await open()
  expect(guard()[0]).toBe(false)
  act(() => { notes.handleNotesChange('Extra material') })
  expect(guard()[0]).toBe(true)
  patch.mockRejectedValueOnce(new Error('timeout'))
  await leave()
  expect(navigation.dispatch).not.toHaveBeenCalled()
  expect(notes.saveFailed).toBe(true)
  await respond(0)
  act(() => { notes.handleNotesChange('Latest note') })
  patch.mockRejectedValueOnce(new Error('timeout'))
  await leave()
  await respond(1)
  expect(navigation.dispatch).toHaveBeenCalledWith(action)
  await act(async () => { view.unmount() })
  expect(hasUnsavedNotes('job')).toBe(true)
  mockOwner = 'org-two'
  await open()
  expect(notes.notes).toBe('Older')
  expect(hasUnsavedNotes('job')).toBe(false)
  await act(async () => { view.unmount() })
  mockOwner = 'org-one'
  await open()
  expect(notes.notes).toBe('Latest note')
  patch.mockResolvedValueOnce({ data: { notes: 'Latest note' } })
  await act(async () => { expect(await notes.saveNotes()).toBe(true) })
  await leave()
  expect(navigation.dispatch).toHaveBeenCalledTimes(2)
  expect(hasUnsavedNotes('job')).toBe(false)
  expect(guard()[0]).toBe(false)
})

it('keeps an empty edit across re-opening and clears it on sign-out', async () => {
  await open()
  act(() => { notes.handleNotesChange('') })
  await act(async () => { view.unmount() })
  await open()
  expect(notes.notes).toBe('')
  await act(async () => { view.unmount() })
  mockOnAuthChange({ isAuthenticated: false }, { isAuthenticated: true })
  await open()
  expect(notes.notes).toBe('Older')
})

it('keeps a failed local write until the user confirms discarding', async () => {
  await open(false)
  enqueue.mockImplementation(() => { throw new Error('full') })
  act(() => { notes.handleNotesChange('Copper pipe') })
  expect(notes.saveFailed).toBe(true)
  await leave()
  await respond(2)
  expect(navigation.dispatch).not.toHaveBeenCalled()
  expect(hasUnsavedNotes('job')).toBe(true)
  await respond(1)
  expect(hasUnsavedNotes('job')).toBe(false)
  expect(navigation.dispatch).toHaveBeenCalledWith(action)
  expect(patch).not.toHaveBeenCalled()
})

it('restores a failed local draft under the resolved job ID in that profile only', async () => {
  mockOwner = 'snapshot:account:org:one:'
  enqueue.mockReturnValue(false)
  await act(async () => { view = Renderer.create(<Form online={false} jobId="local-job-1" />) })
  act(() => { notes.handleNotesChange('Unqueued material') })
  mockAliases['account:org:two:local-job-1'] = 'other-job'
  expect(hasUnsavedNotes('other-job')).toBe(false)
  mockAliases['account:org:one:local-job-1'] = 'server-job'
  expect(hasUnsavedNotes('server-job')).toBe(true)
  mockOwner = 'snapshot:account:org:two:'
  expect(hasUnsavedNotes('other-job')).toBe(false)
  mockOwner = 'snapshot:account:org:one:'
  await act(async () => { view.update(<Form online jobId="server-job" />) })
  act(() => { notes.loadNotes('Older') })
  expect(notes.notes).toBe('Unqueued material')
  patch.mockResolvedValueOnce({ data: { notes: 'Unqueued material' } })
  await act(async () => { await notes.saveNotes() })
  expect(patch.mock.calls[0][0]).toBe('/jobs/server-job/notes')
  expect(hasUnsavedNotes('local-job-1')).toBe(false)
  expect(hasUnsavedNotes('server-job')).toBe(false)
})

it('does not turn a refused online write into an offline replay', async () => {
  await open()
  act(() => { notes.handleNotesChange('Blocked') })
  patch.mockRejectedValueOnce({ status: 403 })
  await leave()
  await respond(0)
  await act(async () => { view.update(<Form online={false} />) })
  await leave()
  expect(enqueue).not.toHaveBeenCalled()
  expect(navigation.dispatch).not.toHaveBeenCalled()
})
