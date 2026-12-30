import { zhCN } from 'date-fns/locale/zh-CN'
import { addDays, addMinutes, format, isSameDay, setHours, setMilliseconds, setMinutes, setSeconds, startOfMinute } from 'date-fns'

/** The first :00 or :30 after `now` — a sensible default for a new job. */
export function nextHalfHour(now: Date = new Date()): Date {
  return startOfMinute(addMinutes(now, 30 - (now.getMinutes() % 30)))
}

/** "Today, 8:00 AM", "Tomorrow, 2:30 PM", "Thu 17 Dec, 9:00 AM". */
export function formatWhen(date: Date, now: Date = new Date(), language = 'en-AU'): string {
  if (language === 'zh-Hans') {
    const day = isSameDay(date, now) ? '今天' : isSameDay(date, addDays(now, 1)) ? '明天'
      : format(date, 'M月d日 EEE', { locale: zhCN })
    return `${day} ${formatClock(date, language)}`
  }
  const day = isSameDay(date, now)
    ? 'Today'
    : isSameDay(date, addDays(now, 1))
      ? 'Tomorrow'
      : format(date, 'EEE d MMM')
  return `${day}, ${format(date, 'h:mm a')}`
}

/** "45 min", "1 hr", "1 hr 30 min". */
export function formatDuration(minutes: number, language = 'en-AU'): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (language === 'zh-Hans') {
    return [hours ? `${hours}小时` : '', rest ? `${rest}分钟` : ''].join('')
  }
  return [hours ? `${hours} hr` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ')
}

/** Use the local clock format without changing the scheduled instant. */
export function formatClock(date: Date, language = 'en-AU'): string {
  return format(date, language === 'zh-Hans' ? 'HH:mm' : 'h:mm a')
}

/** Next Up card: "4:30 PM" today, "Tomorrow 9:00 AM", "Fri 18 Dec 9:00 AM" later. */
export function formatNextUp(date: Date, now: Date = new Date()): string {
  const time = formatClock(date)
  if (isSameDay(date, now)) return time
  if (isSameDay(date, addDays(now, 1))) return `Tomorrow ${time}`
  return `${format(date, 'EEE d MMM')} ${time}`
}

export interface QuickSchedulePreset {
  id: string
  label: string
  date: Date
}

function atClock(day: Date, hours: number, minutes: number): Date {
  return setMilliseconds(setSeconds(setMinutes(setHours(day, hours), minutes), 0), 0)
}

/** Returns 1-tap quick booking slots computed from `now` (never offering times already in the past). */
export function buildQuickSchedulePresets(now: Date = new Date(), language = 'en-AU'): QuickSchedulePreset[] {
  const next = nextHalfHour(now)
  const inOneHour = startOfMinute(addMinutes(next, 60))
  const tomorrow = addDays(now, 1)
  const label = (date: Date) => isSameDay(now, date) ? formatClock(date, language) : formatWhen(date, now, language)
  const presets: QuickSchedulePreset[] = [
    { id: 'next', label: label(next), date: next },
    { id: 'in1hr', label: label(inOneHour), date: inOneHour },
  ]
  const today2pm = atClock(now, 14, 0)
  if (today2pm.getTime() - now.getTime() >= 30 * 60 * 1000 && today2pm.getTime() !== next.getTime() && today2pm.getTime() !== inOneHour.getTime()) {
    presets.push({ id: 'today2pm', label: 'Today 2pm', date: today2pm })
  }
  presets.push(
    { id: 'tmrw8am', label: 'Tomorrow 8am', date: atClock(tomorrow, 8, 0) },
    { id: 'tmrw9am', label: 'Tomorrow 9am', date: atClock(tomorrow, 9, 0) },
  )
  return presets
}

/** Updates only the calendar date portion of `current` to match `targetDay`, preserving clock time. */
export function applyDayKeepingTime(current: Date, targetDay: Date): Date {
  const next = new Date(targetDay)
  next.setHours(current.getHours(), current.getMinutes(), 0, 0)
  // JS otherwise shifts a non-existent DST time (02:30) to a valid but unintended 03:30.
  if (!isSameDay(next, targetDay) || next.getHours() !== current.getHours() ||
      next.getMinutes() !== current.getMinutes()) return new Date(NaN)
  return next
}

/** Updates only the clock time of `current`, preserving the calendar date. */
export function applyTimeKeepingDay(current: Date, hours: number, minutes: number): Date {
  const next = atClock(current, hours, minutes)
  if (!isSameDay(next, current) || next.getHours() !== hours || next.getMinutes() !== minutes) return new Date(NaN)
  return next
}

/** "Ends 10:00 AM · 1 hr" for schedule preview rows. */
export function formatJobWindow(start: Date, durationMin: number, language = 'en-AU'): string {
  const safeMin = Number.isFinite(durationMin) && durationMin > 0 ? durationMin : 60
  const end = addMinutes(start, safeMin)
  if (language === 'zh-Hans') return `${formatClock(end, language)} 结束 · ${formatDuration(safeMin, language)}`
  return `Ends ${formatClock(end)} · ${formatDuration(safeMin)}`
}
