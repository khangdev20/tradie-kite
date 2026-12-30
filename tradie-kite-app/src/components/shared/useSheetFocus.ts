import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, Platform, type Text, type View } from 'react-native'

/** Wait for the native dialog to release window focus before restoring TalkBack / VoiceOver. */
export function restoreFocusAfterDismiss(resolve: () => Text | View | null, announcement?: string) {
  const timer = setTimeout(() => {
    const target = resolve()
    if (!target) return
    target.focus()
    AccessibilityInfo.sendAccessibilityEvent(target, 'focus')
    if (announcement) AccessibilityInfo.announceForAccessibility(announcement)
  }, Platform.OS === 'android' ? 650 : 300)
  return () => clearTimeout(timer)
}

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
    return restoreFocusAfterDismiss(() => trigger.current)
  }, [visible, dismiss])

  return { visible, trigger, dismiss, setVisible }
}
