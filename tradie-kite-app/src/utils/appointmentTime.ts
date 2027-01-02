// Calendar fields at the appointment. Instants and durations always stay on the UTC timeline.
export type Visit = { scheduledAt?: string | null; appointmentTimeZone?: string | null }
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const clocks = new Map<string, Intl.DateTimeFormat>()
function clock(zone: string) {
  if (!clocks.has(zone)) {
    clocks.set(zone, new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }))
  }
  return clocks.get(zone)!
}

export function knownZone(zone?: string | null): zone is string {
  if (!zone) return false
  try {
    clock(zone)
    return true
  } catch { return false }
}

function fields(date: Date, zone: string) {
  const p: Record<string, number> = {}
  for (const part of clock(zone).formatToParts(date)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value)
  }
  return [p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second, date.getMilliseconds()] as const
}

const two = (n: number) => String(n).padStart(2, '0')

export function civilDay(date: Date, zone?: string | null) {
  if (!Number.isFinite(date.getTime())) return ''
  const [y, m, d] = knownZone(zone) ? fields(date, zone) : [date.getFullYear(), date.getMonth(), date.getDate()]
  return `${y}-${two(m + 1)}-${two(d)}`
}

export function visitToday(job: Visit, now: Date) {
  return !!job.scheduledAt && civilDay(new Date(job.scheduledAt), job.appointmentTimeZone) === civilDay(now, job.appointmentTimeZone)
}

// Adapter for the existing local calendar controls. Never send this display Date to Core.
export function wallDate(date: Date, zone?: string | null) {
  return knownZone(zone) && Number.isFinite(date.getTime()) ? new Date(...fields(date, zone)) : date
}

export function visitClock(date: Date, zone: string | null | undefined, language: string) {
  const [h, m] = knownZone(zone) ? fields(date, zone).slice(3) : [date.getHours(), date.getMinutes()]
  return language === 'zh-Hans' ? `${two(h)}:${two(m)}` : `${h % 12 || 12}:${two(m)} ${h >= 12 ? 'PM' : 'AM'}`
}

export function zoneNote(zone: string | null | undefined, unconfirmed: string) {
  return knownZone(zone) ? (zone === deviceZone() ? '' : zone) : unconfirmed
}

export function appointmentLabel(at: string, zone: string | null | undefined, language: string, fallback: string) {
  const date = new Date(at)
  return [civilDay(date, zone), visitClock(date, zone, language), knownZone(zone) ? zone : fallback].join(' · ')
}

// Sample both sides of a clock change, then verify the local fields of each candidate.
// A gap has no result. A fold has two, including half-hour changes on Lord Howe Island.
export function appointmentChoices(wall: Date, zone: string) {
  if (!Number.isFinite(wall.getTime()) || !knownZone(zone)) return []
  const stamp = Date.UTC(wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(),
    wall.getMinutes(), wall.getSeconds(), wall.getMilliseconds())
  const localStamp = (ms: number) => Date.UTC(...fields(new Date(ms), zone))
  const offsets = new Set([-36, 0, 36].map(h => {
    const instant = stamp + h * 3600000
    return localStamp(instant) - instant
  }))
  return [...offsets].sort((a, b) => b - a).flatMap(delta => {
    const instant = stamp - delta
    if (localStamp(instant) !== stamp) return []
    const minutes = Math.abs(delta) / 60000
    const offset = (delta < 0 ? '-' : '+') + two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)
    return [{ instant, offset, scheduledAt: new Date(stamp).toISOString().slice(0, -1) + offset, appointmentTimeZone: zone }]
  })
}
