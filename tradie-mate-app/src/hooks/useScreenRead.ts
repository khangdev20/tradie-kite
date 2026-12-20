import { useCallback, useEffect, useRef, useState } from 'react'
import type { Text } from 'react-native'
import { useAuthStore } from '../store/auth.store'

type Navigation = { addListener?: (event: 'focus', callback: () => void) => () => void }
type Snapshot<T> = { owner: string; data?: T; pending: boolean; failed: boolean }

/** Keep the last usable result on refresh. A newer focus or account supersedes an older read. */
export function useScreenRead<T>(
  navigation: Navigation,
  read: () => Promise<T>,
  fallback?: () => Promise<T | undefined>,
) {
  const { tradieId, profileContext } = useAuthStore()
  const owner = JSON.stringify([tradieId, profileContext?.activeProfile?.id])
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ owner, pending: true, failed: false })
  const headingRef = useRef<Text>(null)
  const generation = useRef<symbol | null>(null)
  const running = useRef(false)

  const load = useCallback(
    async (replace = false) => {
      if (running.current && !replace) return
      running.current = true
      const request = Symbol()
      generation.current = request
      setSnapshot((previous) =>
        previous.owner === owner ? { ...previous, pending: true } : { owner, pending: true, failed: false },
      )
      try {
        const data = await read()
        if (request === generation.current) setSnapshot({ owner, data, pending: false, failed: false })
      } catch {
        if (request !== generation.current) return
        const saved = await fallback?.().catch(() => undefined)
        if (request === generation.current) {
          setSnapshot((previous) => ({ owner, data: previous.data ?? saved, pending: false, failed: true }))
        }
      } finally {
        if (request === generation.current) running.current = false
      }
    },
    [owner, read, fallback],
  )

  useEffect(() => {
    load(true)
    const unsubscribe = navigation.addListener?.('focus', () => load(true))
    return () => {
      generation.current = null
      unsubscribe?.()
    }
  }, [load, navigation])

  const current = snapshot.owner === owner ? snapshot : undefined
  return {
    headingRef,
    data: current?.data,
    pending: current?.pending ?? true,
    failed: current?.failed ?? false,
    retry: () => load(),
  }
}
