import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import api from '../../services/apiService'
import { decodeLeg, type Point, type RouteLeg } from './dayRoute'

type RouteResponse = { success: boolean; data?: { polyline?: string } }
type CachedLeg = { points: Point[]; expires: number }
type Routes = { plan: string; lines: Point[][]; complete: boolean }
const CACHE_MS = 5 * 60 * 1000
const EMPTY: Point[][] = []

const location = ([longitude, latitude]: Point) => ({ latitude, longitude })

async function fetchLeg(leg: RouteLeg, signal: AbortSignal) {
  const response = await api.post<unknown, RouteResponse>('/maps/route', {
    origin: location(leg.origin),
    destination: location(leg.destination),
    profile: 'driving',
  }, { signal, timeout: 8000 })
  return response.success ? decodeLeg(leg, response.data?.polyline) : null
}

// MapPreview is keyed by account, profile and day. Its cache never leaves that instance.
export function useDayRoutes(legs: RouteLeg[], ready: boolean, refreshVersion = 0) {
  const focused = useIsFocused()
  const [active, setActive] = useState(AppState.currentState === 'active')
  const [routes, setRoutes] = useState<Routes>()
  const cache = useRef(new Map<string, CachedLeg>())
  // A successful refresh can replace all job objects without changing a single leg.
  const plan = JSON.stringify(legs)
  const enabled = ready && focused && active && legs.length > 0

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'))
    return () => subscription.remove()
  }, [])

  useEffect(() => {
    if (!enabled) {
      // Returning later must re-check the cache before we display an old route.
      setRoutes(undefined)
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    const entries = cache.current
    const now = Date.now()
    for (const [key, entry] of entries) {
      if (entry.expires <= now) entries.delete(key)
    }
    const itinerary: RouteLeg[] = JSON.parse(plan)
    const results: (Point[] | undefined)[] = []
    let cursor = 0
    let settled = 0
    function publish() {
      if (signal.aborted) return
      settled++
      // A slow leg must not hide another one that is already available.
      setRoutes({
        plan,
        lines: results.filter((line): line is Point[] => !!line),
        complete: settled === itinerary.length,
      })
    }
    const load = async () => {
      while (!signal.aborted && cursor < itinerary.length) {
        const index = cursor++
        const leg = itinerary[index]
        const key = JSON.stringify(leg)
        const saved = entries.get(key)
        if (saved) {
          results[index] = saved.points
          publish()
          continue
        }
        try {
          const points = await fetchLeg(leg, signal)
          if (points && !signal.aborted) {
            results[index] = points
            entries.set(key, { points, expires: Date.now() + CACHE_MS })
          }
        } catch {
          // A failed or cancelled leg must never hide the pins or join its neighbours.
        }
        publish()
      }
    }
    // Two workers share the cursor. Pull-to-refresh reuses good entries and retries gaps.
    load()
    load()
    return () => controller.abort()
  }, [enabled, plan, refreshVersion])

  const current = enabled && routes?.plan === plan ? routes : undefined
  return { lines: current?.lines ?? EMPTY, fitted: current?.complete ? current.lines : EMPTY }
}
