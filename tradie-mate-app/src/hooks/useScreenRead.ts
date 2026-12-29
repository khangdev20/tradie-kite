import { useCallback, useEffect, useRef, useState } from 'react'
import type { Text } from 'react-native'
import { useAuthStore } from '../store/auth.store'

type Navigation = { addListener?: (event: 'focus', callback: () => void) => () => void }
type Trigger = 'auto' | 'retry' | 'pull'
type Snapshot<T> = { owner: string; data?: T; loading: Trigger | null; failed: boolean }

/** Keep the last usable result on refresh. A newer focus or account supersedes an older read. */
export function useScreenRead<T>(
  navigation: Navigation,
  read: () => Promise<T>,
  fallback?: () => Promise<T | undefined>,
) {
  const { tradieId, profileContext } = useAuthStore()
  const owner = JSON.stringify([tradieId, profileContext?.activeProfile?.orgId, profileContext?.activeProfile?.id])
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ owner, loading: 'auto', failed: false })
  const headingRef = useRef<Text>(null)
  const generation = useRef<symbol | null>(null)

  const load = useCallback(
    async (trigger: Trigger) => {
      if (generation.current && trigger !== 'auto') {
        // A pull during a background read can share the in-flight request.
        if (trigger === 'pull') {
          setSnapshot(previous => previous.owner === owner ? { ...previous, loading: 'pull' } : previous)
        }
        return
      }
      const request = Symbol()
      generation.current = request
      setSnapshot((previous) =>
        previous.owner === owner ? { ...previous, loading: trigger } : { owner, loading: trigger, failed: false },
      )
      try {
        const data = await read()
        if (request === generation.current) setSnapshot({ owner, data, loading: null, failed: false })
      } catch {
        if (request !== generation.current) return
        const saved = await fallback?.().catch(() => undefined)
        if (request === generation.current) {
          setSnapshot((previous) => ({ owner, data: previous.data ?? saved, loading: null, failed: true }))
        }
      } finally {
        if (request === generation.current) generation.current = null
      }
    },
    [owner, read, fallback],
  )

  useEffect(() => {
    load('auto')
    const unsubscribe = navigation.addListener?.('focus', () => load('auto'))
    return () => {
      generation.current = null
      unsubscribe?.()
    }
  }, [load, navigation])

  const current = snapshot.owner === owner ? snapshot : undefined
  return {
    headingRef,
    data: current?.data,
    pending: current?.loading !== null,
    failed: current?.failed ?? false,
    retry: () => load('retry'),
    // Setting refreshing on focus would pull the iOS scroll view down programmatically.
    refreshing: current?.loading === 'pull',
    onRefresh: () => load('pull'),
  }
}
