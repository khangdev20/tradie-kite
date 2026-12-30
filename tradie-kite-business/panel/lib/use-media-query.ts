'use client'

import { useCallback, useSyncExternalStore } from 'react'

/** For views which need different semantics, e.g. a desktop grid and a mobile list.
 * Keep the server render deterministic and leave purely visual changes to CSS. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia?.(query)
    media?.addEventListener('change', notify)
    return () => media?.removeEventListener('change', notify)
  }, [query])

  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false, () => false)
}
