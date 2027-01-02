import { civilDay } from '../../utils/appointmentTime'
import type { ListedJob } from '../../services/jobListRead'

type Appointment = Pick<ListedJob, 'id' | 'status' | 'scheduledAt' | 'appointmentTimeZone'>

export function compareAppointments(a: Appointment, b: Appointment) {
  return Date.parse(a.scheduledAt!) - Date.parse(b.scheduledAt!) || a.id.localeCompare(b.id)
}

// Number the full local day, before search, status filters or promoting the current job.
// Completed visits keep their place so finishing stop 1 doesn't renumber the rest.
export function dayStopNumbers(
  jobs: Appointment[], keyFor = (instant: string, zone?: string | null) => civilDay(new Date(instant), zone),
) {
  const numbers = new Map<string, number>()
  const positions = new Map<string, number>()
  const scheduled = jobs.filter(job =>
    job.status !== 'CANCELLED' && job.scheduledAt && Number.isFinite(Date.parse(job.scheduledAt)),
  )
  for (const job of scheduled.sort(compareAppointments)) {
    if (numbers.has(job.id)) continue
    const date = keyFor(job.scheduledAt!, job.appointmentTimeZone)
    const position = (positions.get(date) ?? 0) + 1
    positions.set(date, position)
    numbers.set(job.id, position)
  }
  return numbers
}

function coordinate(value: unknown, limit: number) {
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) value = Number(value)
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null
}

export type StopPin = { point: [number, number]; stops: number[] }

export function visitPins(
  jobs: ListedJob[],
  numbers: Map<string, number>,
  edited: ReadonlySet<string>,
) {
  const places = new Map<string, StopPin>()
  for (const job of jobs) {
    const number = numbers.get(job.id)
    if (number == null || edited.has(job.id) || !job.address?.trim()) continue
    const lat = coordinate(job.lat, 90)
    const lng = coordinate(job.lng, 180)
    if (lat === null || lng === null || (lat === 0 && lng === 0)) continue
    const key = `${lng},${lat}`
    const place = places.get(key)
    if (place) place.stops.push(number)
    else places.set(key, { point: [lng, lat], stops: [number] })
  }
  return Array.from(places.values())
}
