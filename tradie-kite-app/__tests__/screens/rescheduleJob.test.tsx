import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { RescheduleJob } from '../../src/components/jobs/RescheduleJob'
import { JobSchedule, useJobFormScroll } from '../../src/components/jobs/JobForm'
import api from '../../src/services/apiService'

const mockSession = {
  profileContextCurrent: true,
  profileContext: { activeProfile: { id: 'p', role: 'tradie' } },
}
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: Object.assign((selector: (state: typeof mockSession) => unknown) => selector(mockSession), {
    getState: () => mockSession,
  }),
}))
jest.mock('../../src/offline/snapshots', () => ({ snapshotOwner: () => 'scope:p' }))
jest.mock('../../src/services/apiService', () => ({
  __esModule: true, default: { get: jest.fn(), patch: jest.fn(), post: jest.fn() },
}))

const job = {
  id: 'job-123', status: 'UPCOMING', source: 'MANUAL', address: '1 Pipe St', notes: 'Gate open',
  version: 2, estimatedDurationMin: 45, scheduledAt: new Date(2040, 0, 12, 9).toISOString(),
}
const moved = new Date(2040, 0, 12, 13)
const onConfirmed = jest.fn()
const transitioning = { current: false }
const onEditing = jest.fn()
const onRefresh = jest.fn()
const mockApi = api as unknown as { get: jest.Mock; patch: jest.Mock }
const response = (data: object) => ({ success: true, data })

function TestJob({ online, status }: { online: boolean; status: string }) {
  const form = useJobFormScroll()
  return (
    <ThemeProvider scheme="light">
      <RescheduleJob form={form} job={{ ...job, status }} online={online}
        transitioning={transitioning} onEditing={onEditing} onRefresh={onRefresh} onConfirmed={onConfirmed} />
    </ThemeProvider>
  )
}

let renderer: ReactTestRenderer.ReactTestRenderer
const show = async (online = true, status = 'UPCOMING') => {
  await act(async () => { renderer = ReactTestRenderer.create(<TestJob online={online} status={status} />) })
}
const button = (label: string) => renderer.root.findAll(n => n.props.label === label && n.props.onPress)[0]
const press = async (label: string) => {
  await act(async () => { await button(label).props.onPress() })
}
const choose = async () => {
  await show()
  await press('Reschedule')
  expect(button('Confirm new time').props.disabled).toBe(true)
  await act(async () => renderer.root.findByType(JobSchedule).props.onChange(moved))
}
beforeEach(() => {
  mockSession.profileContextCurrent = true
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(async () => {
  await act(async () => { renderer.unmount() })
  jest.restoreAllMocks()
})

describe('ADR-0149 · Reschedule a confirmed job', () => {
  it('does not change the time while another job status change is in flight', async () => {
    await choose()
    transitioning.current = true
    try {
      await press('Confirm new time')
      expect(mockApi.patch).not.toHaveBeenCalled()
      expect(onEditing).toHaveBeenLastCalledWith(true)
    } finally {
      transitioning.current = false
    }
  })

  it.each([false, true])('checks before and after one PATCH, including lost response = %s', async lost => {
    const updated = { ...job, scheduledAt: moved.toISOString() }
    mockApi.get.mockResolvedValueOnce(response(job)).mockResolvedValueOnce(response(updated))
    if (lost) mockApi.patch.mockRejectedValueOnce(new Error('timeout'))
    else mockApi.patch.mockResolvedValueOnce(response(updated))
    await choose()
    await press('Confirm new time')
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/job-123/reschedule',
      { scheduledAt: moved.toISOString() }, { headers: { 'X-Expected-Profile-Id': 'p' } })
    expect(mockApi.get).toHaveBeenCalledTimes(2)
    expect(onConfirmed).toHaveBeenCalledWith(updated)
    expect(onEditing.mock.calls).toEqual([[true], [false]])
    expect(transitioning.current).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
  })

  it.each([{ status: 'IN_PROGRESS' }, { scheduledAt: moved.toISOString() }, { version: 3 }])(
    'requires reload if another device has already changed the job (%j)', async change => {
      mockApi.get.mockResolvedValueOnce(response({ ...job, ...change }))
      await choose()
      await press('Confirm new time')
      expect(mockApi.patch).not.toHaveBeenCalled()
      await press('Reload appointment')
      expect(onRefresh).toHaveBeenCalledTimes(1)
    },
  )

  it('blocks a blind retry when the final state is unknown', async () => {
    mockApi.get.mockResolvedValueOnce(response(job)).mockRejectedValueOnce(new Error('offline'))
    mockApi.patch.mockRejectedValueOnce(new Error('timeout'))
    await choose()
    await press('Confirm new time')
    expect(button('Confirm new time')).toBeUndefined()
    expect(onConfirmed).not.toHaveBeenCalled()
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    await press('Reload appointment')
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('never submits after losing profile access during the check', async () => {
    mockApi.get.mockImplementationOnce(async () => {
      mockSession.profileContextCurrent = false
      return response(job)
    })
    await choose()
    await press('Confirm new time')
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

  it.each([[false, 'UPCOMING'], [true, 'COMPLETED'], [true, 'COMMUTING']] as const)(
    'does not offer a move when online=%s and status=%s', async (online, status) => {
      await show(online, status)
      expect(button('Reschedule')).toBeUndefined()
      expect(mockApi.patch).not.toHaveBeenCalled()
    },
  )
})
