import { z } from 'zod'
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'

const day = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/)
  .refine((value) => value.slice(0, 5) < value.slice(6))
  .optional()
export const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export const matchHoursSchema = z
  .object({
    timezone: z.string().max(64).refine(validZone),
    days: z
      .object({ mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day })
      .strict()
      .refine((days) => Object.values(days).some(Boolean)),
  })
  .strict()
export type MatchHours = z.infer<typeof matchHoursSchema>
export type WindowChoice = 'morning' | 'afternoon' | 'any'
export type Interval = { start: number; end: number }
export type JobTime = { scheduledAt: Date | null; estimatedDurationMin: number | null; status: string }

export function validZone(zone: string) {
  if (!zone.startsWith('Australia/')) return false
  try {
    new Intl.DateTimeFormat('en-AU', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/** Reject missing or ambiguous wall times at Australian DST transitions. */
export function localInstant(date: string, time: string, zone: string): number {
  const local = date + 'T' + time
  const utc = fromZonedTime(local, zone)
  if (!Number.isFinite(utc.getTime())) return NaN
  for (const offset of [-60, -30, 0, 30, 60]) {
    const same =
      formatInTimeZone(new Date(utc.getTime() + offset * 60000), zone, "yyyy-MM-dd'T'HH:mm") === local
    if (same !== (offset === 0)) return NaN
  }
  return utc.getTime()
}

// Advance the calendar date in the confirmed local zone, not the UTC instant by 24 hours.
export function workingWindow(
  hours: MatchHours,
  tomorrow: boolean,
  window: WindowChoice,
  now: Date,
  busyUntil: Date | null,
): Interval | null {
  const zone = hours.timezone
  const calendar = new Date(formatInTimeZone(now, zone, 'yyyy-MM-dd') + 'T00:00:00Z')
  if (tomorrow) calendar.setUTCDate(calendar.getUTCDate() + 1)
  const range = hours.days[weekdays[calendar.getUTCDay()]]
  if (!range) return null
  const date = calendar.toISOString().slice(0, 10)
  const instant = (time: string) => localInstant(date, time, zone)
  const [open, close] = range.split('-')
  const start = Math.max(
    now.getTime(),
    busyUntil?.getTime() ?? 0,
    instant(window === 'afternoon' && open < '12:00' ? '12:00' : open),
  )
  const end = instant(window === 'morning' && close > '12:00' ? '12:00' : close)
  return end - start >= 3600000 ? { start, end } : null
}

export function hasHour(slot: Interval, jobs: JobTime[], now: Date) {
  const busy: Interval[] = []
  for (const job of jobs) {
    const start = job.scheduledAt?.getTime()
    const active = job.status !== 'UPCOMING'
    if (start == null) return false
    if (start >= slot.end && !active) continue
    if (!job.estimatedDurationMin || job.estimatedDurationMin < 0) return false
    const end = start + job.estimatedDurationMin * 60000
    if (active && end <= now.getTime()) return false
    busy.push({ start: active ? Math.min(start, now.getTime()) : start, end })
  }
  let cursor = slot.start
  for (const interval of busy.sort((a, b) => a.start - b.start)) {
    if (interval.start - cursor >= 3600000) return true
    cursor = Math.max(cursor, interval.end)
  }
  return slot.end - cursor >= 3600000
}
