import { useCallback, useState } from 'react'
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
  const [scrolled, setScrolled] = useState(false)
  const [compact, setCompact] = useState(false)

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y
      const nextScrolled = y > dividerThreshold
      const nextCompact = y > compactThreshold
      setScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled))
      setCompact((prev) => (prev === nextCompact ? prev : nextCompact))
    },
    [dividerThreshold, compactThreshold],
  )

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
