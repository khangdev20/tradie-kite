import type { StopPin } from '../jobs/dayStops'
import { decodePolyline } from '../../utils/polyline'

export type Point = [number, number] // GeoJSON longitude, latitude
export type RouteLeg = { origin: Point; destination: Point }

// Match the coordinate bounds enforced by POST /maps/route.
function inServiceArea([lng, lat]: Point) {
  return lng >= 110 && lng <= 155 && lat >= -45 && lat <= -9
}

export function routeLegs(pins: StopPin[], remaining: number[]): RouteLeg[] {
  const locations = new Map<number, Point>()
  for (const { point, stops } of pins) {
    if (!inServiceArea(point)) continue
    for (const stop of stops) locations.set(stop, point)
  }

  // Pair visits before testing their pins. A missing pin must break the route,
  // while a completed visit has already been removed from the schedule.
  const order = [...remaining].sort((a, b) => a - b)
  const legs = new Map<string, RouteLeg>()
  for (let i = 1; i < order.length; i++) {
    const origin = locations.get(order[i - 1])
    const destination = locations.get(order[i])
    if (!origin || !destination) continue
    if (origin[0] === destination[0] && origin[1] === destination[1]) continue
    legs.set(`${origin}>${destination}`, { origin, destination })
  }
  return [...legs.values()]
}

// A street entrance can be offset from the job address. Compare the nearby
// endpoints in metres, accounting for the scale of longitude at this latitude.
const MAX_SNAP_METRES = 250
function metres(a: Point, b: Point) {
  const latitude = (a[1] + b[1]) * Math.PI / 360
  return 111320 * Math.hypot((a[0] - b[0]) * Math.cos(latitude), a[1] - b[1])
}

export function decodeLeg({ origin, destination }: RouteLeg, polyline: unknown): Point[] | null {
  if (typeof polyline !== 'string') return null
  const points = decodePolyline(polyline)
  if (points.length < 2 || !points.every(inServiceArea)) return null
  const first = points[0]
  const last = points[points.length - 1]
  const start = metres(origin, first)
  const end = metres(destination, last)
  if (start > MAX_SNAP_METRES || end > MAX_SNAP_METRES) return null
  // Short legs can fit within both tolerances even when returned backwards.
  if (start + end >= metres(origin, last) + metres(destination, first)) return null
  return points
}
