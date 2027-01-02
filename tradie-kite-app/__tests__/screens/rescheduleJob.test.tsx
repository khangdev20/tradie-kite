import React from 'react'
import { Alert, useWindowDimensions } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { RescheduleJob } from '../../src/components/jobs/RescheduleJob'
import { JobSchedule, useJobFormScroll } from '../../src/components/jobs/JobForm'
import api from '../../src/services/apiService'

const mockSession = {
  profileContextCurrent: true,
  profileContext: { activeProfile: { id: 'p', role: 'tradie' } },
}
let mockToken = 'session-token'
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))
jest.mock('../../src/services/tokenStorage', () => ({
  TokenStorage: { getAccessToken: () => mockToken },
}))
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
const appointmentTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const updated = { ...job, version: 3, scheduledAt: moved.toISOString(), appointmentTimeZone }
const checkBooking = (input: any, expectedVersion: number) => {
  expect(input).toEqual({ appointmentTimeZone, expectedVersion, scheduledAt: expect.stringMatching(/[+-]\d\d:\d\d$/) })
  expect(Date.parse(input.scheduledAt)).toBe(moved.getTime())
}
const onUpdated = jest.fn()
const transitioning = { current: false }
const onEditing = jest.fn()
const onRefresh = jest.fn()
const mockApi = api as unknown as { get: jest.Mock; patch: jest.Mock }
const response = (data: object) => ({ success: true, data })

function TestJob({ online, status }: { online: boolean; status: string }) {
  const form = useJobFormScroll()
  const [appointment, setAppointment] = React.useState<React.ComponentProps<typeof RescheduleJob>['job']>({ ...job, status })
  return (
    <ThemeProvider scheme="light">
      <RescheduleJob form={form} job={appointment} online={online}
        transitioning={transitioning} onEditing={onEditing} onRefresh={onRefresh}
        onUpdated={latest => { onUpdated(latest); setAppointment(latest) }} />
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
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 428, height: 926, scale: 3, fontScale: 1 })
  mockSession.profileContextCurrent = true
  mockToken = 'session-token'
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})
afterEach(async () => {
  await act(async () => { renderer.unmount() })
  jest.restoreAllMocks()
})

describe('ADR-0159 · Reschedule a confirmed job', () => {
  it('keeps the chosen time while controls reflow at 200% text on a narrow screen', async () => {
    await choose()
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 })
    await act(async () => renderer.update(<TestJob online status="UPCOMING" />))
    expect(renderer.root.findByType(JobSchedule).props.value).toEqual(moved)
    expect(button('Confirm new time').props.disabled).toBe(false)
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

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

  it.each([false, true])('verifies one versioned PATCH, including lost response = %s', async lost => {
    mockApi.get.mockResolvedValueOnce(response(job))
    if (lost) {
      mockApi.patch.mockRejectedValueOnce(new Error('timeout'))
      mockApi.get.mockResolvedValueOnce(response(updated))
    } else {
      mockApi.patch.mockResolvedValueOnce(response({ id: job.id, version: 3, scheduledAt: moved.toISOString(), appointmentTimeZone }))
    }
    await choose()
    await press('Confirm new time')
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    checkBooking(mockApi.patch.mock.calls[0][1], 2)
    expect(mockApi.patch).toHaveBeenCalledWith('/jobs/job-123/reschedule',
      expect.any(Object),
      { headers: { Authorization: 'Bearer session-token', 'X-Expected-Profile-Id': 'p' } })
    expect(mockApi.get).toHaveBeenCalledTimes(lost ? 2 : 1)
    expect(onUpdated).toHaveBeenCalledWith(updated)
    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(onEditing.mock.calls).toEqual([[true], [false]])
    expect(transitioning.current).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
  })

  it.each([{ status: 'IN_PROGRESS' }, { status: 'CANCELLED' }, { scheduledAt: null }, { version: undefined }])(
    'requires reload if the appointment can no longer be moved (%j)', async change => {
      mockApi.get.mockResolvedValueOnce(response({ ...job, ...change }))
      await choose()
      await press('Confirm new time')
      expect(mockApi.patch).not.toHaveBeenCalled()
      await press('Reload appointment')
      expect(onRefresh).toHaveBeenCalledTimes(1)
    },
  )

  it.each([{ scheduledAt: new Date(2040, 0, 12, 10).toISOString() }, { version: 3 }])(
    'stops before PATCH and shows the new appointment if it changed during editing (%j)', async change => {
      const current = { ...job, ...change }
      mockApi.get.mockResolvedValueOnce(response(current))
      await choose()
      await press('Confirm new time')
      expect(mockApi.patch).not.toHaveBeenCalled()
      expect(onUpdated).toHaveBeenCalledWith(current)
      expect(renderer.root.findByType(JobSchedule).props.value).toEqual(moved)
      expect(Alert.alert).not.toHaveBeenCalled()
    },
  )

  it('keeps the selected time after 409 and waits for confirmation of the latest appointment', async () => {
    const other = { ...job, version: 3, scheduledAt: new Date(2040, 0, 12, 11).toISOString(), estimatedDurationMin: 90 }
    mockApi.get.mockResolvedValueOnce(response(job)).mockResolvedValueOnce(response(other))
    mockApi.patch.mockRejectedValueOnce({ status: 409 })
    await choose()
    const staleConfirm = button('Confirm new time').props.onPress
    await press('Confirm new time')
    expect(mockApi.get).toHaveBeenCalledTimes(2)
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    expect(onUpdated).toHaveBeenCalledWith(other)
    expect(onRefresh).not.toHaveBeenCalled()
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(renderer.root.findByType(JobSchedule).props).toMatchObject({ value: moved, duration: 90 })
    expect(renderer.root.findAll(n => n.props.accessibilityRole === 'alert' &&
      String(n.props.children).includes('The appointment changed.')).length).toBeGreaterThan(0)

    await act(async () => { await staleConfirm() })
    expect(mockApi.get).toHaveBeenCalledTimes(2)
    mockApi.get.mockResolvedValueOnce(response(other))
    mockApi.patch.mockResolvedValueOnce(response({ id: job.id, version: 4, scheduledAt: moved.toISOString(), appointmentTimeZone }))
    await press('Confirm new time')
    expect(mockApi.patch).toHaveBeenCalledTimes(2)
    checkBooking(mockApi.patch.mock.calls[1][1], 3)
    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(onEditing.mock.calls).toEqual([[true], [false]])
  })

  it('does not report success if a 409 reveals somebody else chose the same time', async () => {
    mockApi.get.mockResolvedValueOnce(response(job)).mockResolvedValueOnce(response(updated))
    mockApi.patch.mockRejectedValueOnce({ status: 409 })
    await choose()
    await press('Confirm new time')
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(button('Confirm new time').props.disabled).toBe(true)
    expect(renderer.root.findByType(JobSchedule).props.value).toEqual(moved)
  })

  it('blocks further moves if a 409 reveals the job already started', async () => {
    mockApi.get.mockResolvedValueOnce(response(job)).mockResolvedValueOnce(response({ ...job, status: 'IN_PROGRESS' }))
    mockApi.patch.mockRejectedValueOnce({ status: 409 })
    await choose()
    await press('Confirm new time')
    expect(button('Confirm new time')).toBeUndefined()
    expect(Alert.alert).not.toHaveBeenCalled()
    expect(onUpdated).not.toHaveBeenCalled()
    await press('Reload appointment')
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('ignores confirmation from a previously selected time', async () => {
    await choose()
    const staleConfirm = button('Confirm new time').props.onPress
    await act(async () => renderer.root.findByType(JobSchedule).props.onChange(new Date(2040, 0, 12, 15)))
    await act(async () => { await staleConfirm() })
    expect(mockApi.get).not.toHaveBeenCalled()
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

  it('blocks a blind retry when the final state is unknown', async () => {
    mockApi.get.mockResolvedValueOnce(response(job)).mockRejectedValueOnce(new Error('offline'))
    mockApi.patch.mockRejectedValueOnce(new Error('timeout'))
    await choose()
    await press('Confirm new time')
    expect(button('Confirm new time')).toBeUndefined()
    expect(onUpdated).not.toHaveBeenCalled()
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

  it('does not send a move from an expired session even for the same profile', async () => {
    mockApi.get.mockImplementationOnce(async () => {
      mockToken = 'replacement'
      return response(job)
    })
    await choose()
    await press('Confirm new time')
    expect(mockApi.patch).not.toHaveBeenCalled()
  })

  it('does not publish the previous session’s response', async () => {
    mockApi.get.mockResolvedValueOnce(response(job))
    mockApi.patch.mockImplementationOnce(async () => {
      mockToken = 'replacement'
      return response(updated)
    })
    await choose()
    await press('Confirm new time')
    expect(onUpdated).not.toHaveBeenCalled()
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it.each([[false, 'UPCOMING'], [true, 'COMPLETED'], [true, 'COMMUTING']] as const)(
    'does not offer a move when online=%s and status=%s', async (online, status) => {
      await show(online, status)
      expect(button('Reschedule')).toBeUndefined()
      expect(mockApi.patch).not.toHaveBeenCalled()
    },
  )
})
