import { describe, expect, it } from 'vitest'
import { workingWindow, matchHoursSchema, hasHour, type JobTime } from '../../src/services/match-hours'

const sunday = (range: string) => ({ timezone: 'Australia/Sydney', days: { sun: range } })
const base = new Date('2026-10-03T13:55:00Z')
const job = (minutes: number, duration: number | null, status = 'UPCOMING'): JobTime => ({
  scheduledAt: new Date(minutes * 60000),
  estimatedDurationMin: duration,
  status,
})

describe('personal schedule matching', () => {
  it('uses the local calendar across midnight and DST and intersects with preferred hours', () => {
    const hours = sunday('01:00-14:00')
    expect(workingWindow(hours, false, 'any', base, null)).toBeNull()
    expect(workingWindow(hours, true, 'morning', base, null)).toEqual({
      start: Date.parse('2026-10-03T15:00Z'),
      end: Date.parse('2026-10-04T01:00Z'),
    })
    expect(workingWindow(hours, true, 'afternoon', base, new Date('2026-10-04T02:01Z'))).toBeNull()
    expect(workingWindow(sunday('02:30-13:00'), true, 'any', base, null)).toBeNull()
    expect(workingWindow(sunday('02:30-13:00'), true, 'any', new Date('2026-04-04T10:00Z'), null)).toBeNull()
    expect(workingWindow(hours, false, 'any', new Date('2026-10-04T02:01Z'), null)).toBeNull()
  })
  it('requires a continuous hour, merges overlaps and accounts for previous-day work', () => {
    const fits = (...jobs: JobTime[]) => hasHour({ start: 0, end: 120 * 60000 }, jobs, new Date(0))
    expect(fits(job(-30, 90))).toBe(true)
    expect(fits(job(-30, 91))).toBe(false)
    expect(fits(job(59, 2))).toBe(false)
    expect(fits(job(40, 21), job(0, 50))).toBe(false)
    expect(fits(job(61, null))).toBe(false)
    expect(fits(job(-120, 60, 'IN_PROGRESS'))).toBe(false)
    expect(fits({ ...job(0, 30), scheduledAt: null })).toBe(false)
  })
  it('rejects empty, invalid and overnight hours', () => {
    for (const days of [{}, { mon: '00:00-24:00' }, { fri: '16:00-08:00' }, { day: '08:00-10:00' }])
      expect(matchHoursSchema.safeParse({ ...sunday(''), days }).success).toBe(false)
  })
})
