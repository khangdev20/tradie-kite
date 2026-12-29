import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/** True when the OS "Reduce Motion" setting is on. Animations should snap instead. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let active = true
    let changed = false
    AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then((value) => {
        if (active && !changed) setReduced(value)
      })
      .catch(() => {})
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => {
      // A live event takes precedence over the initial asynchronous query.
      changed = true
      setReduced(value)
    })
    return () => {
      active = false
      sub?.remove()
    }
  }, [])

  return reduced
}
