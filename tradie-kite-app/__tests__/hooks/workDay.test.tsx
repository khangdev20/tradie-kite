import React from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { isDashboardJob, useWorkDay } from '../../src/hooks/useWorkDay'

describe('ADR-0149 · the local work day', () => {
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it.each([[2026, 11, 30], [2026, 5, 30], [2027, 9, 3], [2027, 3, 4]])(
    'includes the entire local day across seasons and DST (%i-%i-%i)', (year, month, day) => {
      const now = new Date(year, month, day, 8)
      const included = (date: Date) => isDashboardJob({ status: 'UPCOMING', scheduledAt: date.toISOString() }, now)
      expect(included(new Date(year, month, day - 1, 23, 59))).toBe(false)
      expect(included(new Date(year, month, day, 0))).toBe(true)
      expect(included(new Date(year, month, day, 23, 30))).toBe(true)
      expect(included(new Date(year, month, day + 1, 0))).toBe(false)
    },
  )

  it('recomputes at midnight and on foreground without modifying the appointment', async () => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date(2026, 11, 30, 23, 59, 59))
    let onChange!: (state: AppStateStatus) => void
    const remove = jest.fn()
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, listener) => {
      if (event === 'change') onChange = listener
      return { remove }
    })
    let current!: ReturnType<typeof useWorkDay>
    function Probe() {
      current = useWorkDay()
      return null
    }
    let root!: ReactTestRenderer.ReactTestRenderer
    await act(async () => { root = ReactTestRenderer.create(<Probe />) })
    const instant = new Date(2026, 11, 30, 23, 30).toISOString()
    expect(current.day).toBe('2026-12-30')
    await act(async () => { jest.advanceTimersByTime(1100) })
    expect(current.day).toBe('2026-12-31')
    await act(async () => {
      onChange('background')
      jest.setSystemTime(new Date(2027, 0, 1, 9))
      onChange('active')
    })
    expect(current.day).toBe('2027-01-01')
    expect(current.dayKey(instant)).toBe('2026-12-30')
    await act(async () => root.unmount())
    expect(remove).toHaveBeenCalledTimes(1)
  })
})
