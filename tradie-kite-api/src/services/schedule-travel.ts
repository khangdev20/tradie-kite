import type { ScheduleResponse } from '@tradiemate/contracts'
import { MapboxService } from './mapbox.service'

type Travel = NonNullable<ScheduleResponse['unassigned'][number]['travel']>
type Point = { latitude: number; longitude: number }
type Stop = { jobId: string; lat: string | null; lng: string | null; suburb: string | null; postcode: string | null
  scheduledAt: Date | null; estimatedDurationMin: number | null; profileId: string | null }

// Keep the same one-hour default as the calendar for legacy jobs without a duration.
export const durationOf = (minutes: number | null) => minutes && minutes > 0 ? minutes : 60

function coordinates(stop: Stop): Point | null {
  if (!stop.lat || !stop.lng) return null
  const latitude = Number(stop.lat), longitude = Number(stop.lng)
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null
}

function distanceEstimate(a: Point, b: Point) {
  const radians = Math.PI / 180
  const haversine = Math.sin((b.latitude - a.latitude) * radians / 2) ** 2 +
    Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) *
    Math.sin((b.longitude - a.longitude) * radians / 2) ** 2
  // Straight-line distance at 40 km/h. Clearly labelled as approximate in the Panel.
  return Math.ceil(2 * 6371 * Math.asin(Math.sqrt(Math.min(1, haversine))) * 60 / 40)
}

// Rows arrive in chronological order. Never skip an unknown stop to connect unrelated jobs.
export async function travelForSchedule(rows: Stop[], localDay: (at: Date) => string) {
  const previous = new Map<string, Stop>()
  const result = new Map<string, Travel>()
  const pairs: [Stop, Stop][] = []
  function record(a: Stop, b: Stop, minutes: number, source: Travel['source']) {
    const gapMinutes = Math.floor((b.scheduledAt!.getTime() - a.scheduledAt!.getTime()) / 60000) - durationOf(a.estimatedDurationMin)
    result.set(b.jobId, { fromSuburb: a.suburb, gapMinutes, minutes, source })
  }

  for (const b of rows) {
    if (!b.profileId || !b.scheduledAt) continue
    const key = b.profileId + ':' + localDay(b.scheduledAt)
    const a = previous.get(key)
    previous.set(key, b)
    if (!a) continue
    const start = coordinates(a), end = coordinates(b)
    if (start && end) record(a, b, distanceEstimate(start, end), 'distance')
    if ((start || (a.suburb && a.postcode)) && (end || (b.suburb && b.postcode))) pairs.push([a, b])
  }
  if (!pairs.length) return result

  // Bound concurrency and the whole board's lookup budget, even for a 42-day range.
  const signal = AbortSignal.timeout(450)
  const locations = new Map<string, Promise<Point | null>>()
  function locate(job: Stop) {
    const coords = coordinates(job)
    if (coords) return coords
    const place = job.suburb + ' ' + job.postcode + ', Australia'
    if (!locations.has(place)) locations.set(place, MapboxService.geocodeAddress(place, signal).catch(() => null))
    return locations.get(place)!
  }
  let next = 0
  async function worker() {
    while (!signal.aborted && next < pairs.length) {
      const [a, b] = pairs[next++]
      const [start, end] = await Promise.all([locate(a), locate(b)])
      if (!start || !end || signal.aborted) continue
      record(a, b, distanceEstimate(start, end), 'distance')
      const route = await MapboxService.getDrivingRoute(start, end, 'driving', signal).catch(() => null)
      if (route && Number.isFinite(route.durationSeconds) && route.durationSeconds >= 0 && !signal.aborted)
        record(a, b, Math.ceil(route.durationSeconds / 60), 'route')
    }
  }
  await Promise.race([
    Promise.all(Array.from({ length: Math.min(4, pairs.length) }, worker)),
    new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true })),
  ])
  return result
}
