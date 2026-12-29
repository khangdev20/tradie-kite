import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, Platform, type View } from 'react-native'

/** Return to the opening control after cancellation, but never steal focus after navigation. */
export function useSheetFocus() {
  const [visible, setVisible] = useState(false)
  const trigger = useRef<View>(null)
  const restore = useRef(false)
  const dismiss = useCallback(() => {
    restore.current = true
    setVisible(false)
  }, [])

  useEffect(() => {
    if (visible) {
      // Escape can close Android's native dialog without sending onRequestClose.
      if (Platform.OS !== 'android') return
      const listener = AppState.addEventListener('focus', dismiss)
      return () => listener.remove()
    }
    if (!restore.current) return
    restore.current = false
    // Let TalkBack finish restoring window focus before focusing the trigger.
    const timer = setTimeout(
      () => {
        if (trigger.current) {
          trigger.current.focus()
          AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus')
        }
      },
      Platform.OS === 'android' ? 650 : 300,
    )
    return () => clearTimeout(timer)
  }, [visible, dismiss])

  return { visible, trigger, dismiss, setVisible }
}
