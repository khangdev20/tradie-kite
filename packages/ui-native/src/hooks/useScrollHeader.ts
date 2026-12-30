import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
import { useReducedMotion } from './useReducedMotion'

export interface ScrollableHandle {
  scrollTo?: (options: { y?: number; animated?: boolean }) => void
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void
}

export interface UseScrollHeaderOptions {
  /** Offset in pt past which the hairline divider appears. Default 4. */
  dividerThreshold?: number
  /** Offset in pt past which the compact sticky header reveals. Default 44. */
  compactThreshold?: number
}

/**
 * Lightweight scroll state for headers: tracks hairline reveal (`scrolled`) and
 * compact header reveal (`compact`) without re-rendering on every pixel.
 */
export function useScrollHeader({
  dividerThreshold = 4,
  compactThreshold = 44,
}: UseScrollHeaderOptions = {}) {
  const reducedMotion = useReducedMotion()
  // Avoid dispatches during a fling and flicker when resting near the threshold.
  const flags = useRef({ scrolled: false, compact: false })
  const offset = useRef(0)
  const [{ scrolled, compact }, setFlags] = useState(flags.current)

  const update = useCallback(
    (y: number) => {
      const nextScrolled = y > dividerThreshold
      const previous = flags.current
      const nextCompact = y > (previous.compact ? Math.max(0, compactThreshold - 6) : compactThreshold)
      if (previous.scrolled === nextScrolled && previous.compact === nextCompact) return
      flags.current = { scrolled: nextScrolled, compact: nextCompact }
      setFlags(flags.current)
    },
    [dividerThreshold, compactThreshold],
  )

  // Dynamic Type or rotation can move the heading while the scroll view is stationary.
  useLayoutEffect(() => { update(offset.current) }, [update])
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y
    update(offset.current)
  }, [update])

  const scrollToTop = useCallback(
    (target: ScrollableHandle | null | undefined) => {
      if (!target) return
      const animated = !reducedMotion
      if (typeof target.scrollToOffset === 'function') {
        target.scrollToOffset({ offset: 0, animated })
      } else if (typeof target.scrollTo === 'function') {
        target.scrollTo({ y: 0, animated })
      }
    },
    [reducedMotion],
  )

  return {
    scrolled,
    compact,
    onScroll,
    scrollEventThrottle: 16 as const,
    scrollToTop,
  }
}
