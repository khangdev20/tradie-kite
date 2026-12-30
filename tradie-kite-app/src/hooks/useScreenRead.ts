import { useCallback, useEffect, useRef, useState } from 'react'
import type { Text } from 'react-native'
import { useAuthStore } from '../store/auth.store'

type Navigation = {
  isFocused?: () => boolean
  addListener?: (event: 'focus' | 'blur', callback: () => void) => () => void
}
type Trigger = 'auto' | 'retry' | 'pull'
type Snapshot<T> = { owner: string; data?: T; loading: Trigger | null; failed: boolean }

/** Keep the last usable result on refresh. A newer focus or account supersedes an older read. */
export function useScreenRead<T>(
  navigation: Navigation,
  read: () => Promise<T>,
  fallback?: () => Promise<T | undefined>,
  refreshKey?: string,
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
      setSnapshot(previous => {
        if (previous.owner !== owner) return { owner, loading: trigger, failed: false }
        return previous.loading === trigger ? previous : { ...previous, loading: trigger }
      })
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
    // A nested navigator can emit focus as the already focused screen mounts.
    // A real return after blur must still supersede an unfinished read.
    let focused = navigation.isFocused?.() ?? false
    if (focused || !navigation.isFocused) load('auto')
    const unsubscribe = navigation.addListener?.('focus', () => {
      if (focused) return
      focused = true
      return load('auto')
    })
    const unsubscribeBlur = navigation.addListener?.('blur', () => { focused = false })
    return () => {
      generation.current = null
      unsubscribe?.()
      unsubscribeBlur?.()
    }
  }, [load, navigation, refreshKey])

  const current = snapshot.owner === owner ? snapshot : undefined
  return {
    owner,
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
