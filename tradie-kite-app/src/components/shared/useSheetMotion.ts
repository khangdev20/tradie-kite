import { useEffect, useMemo, useRef } from 'react'
import { Animated, Easing, PanResponder, Platform } from 'react-native'
import { useReducedMotion } from '@tradiemate/ui-native'

// On Android, the first native animation can finish before the Dialog attaches
// its view, leaving the sheet at its starting offset. Keep both animations on
// the same driver so a drag can interrupt the entrance safely.
const useNativeDriver = Platform.OS !== 'android'

/** Attach panHandlers to the handle and title when the body can scroll. */
export function useSheetMotion(visible: boolean, onClose: () => void) {
  const reduced = useReducedMotion()
  const translateY = useRef(new Animated.Value(0)).current

  useEffect(() => {
    translateY.setValue(0)
    if (!visible || reduced) return
    translateY.setValue(44)
    const enter = Animated.timing(translateY, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    })
    enter.start()
    return () => enter.stop()
  }, [visible, reduced, translateY])

  const close = useRef(onClose)
  close.current = onClose
  const swipe = useMemo(() => {
    let interrupted = false
    const restore = () => {
      if (reduced) {
        translateY.setValue(0)
        return
      }
      Animated.timing(translateY, {
        toValue: 0,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }).start()
    }
    return PanResponder.create({
      // A native Modal claims unhandled starts. Bubble after child buttons
      // so the header receives the drag without swallowing Close or Done.
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        interrupted = false
        translateY.stopAnimation()
      },
      onPanResponderStart: (_, g) => {
        if (g.numberActiveTouches > 1) interrupted = true
      },
      onPanResponderMove: (_, g) => {
        const down = !interrupted && g.numberActiveTouches === 1 && g.dy > Math.abs(g.dx)
        translateY.setValue(down ? g.dy : 0)
      },
      onPanResponderRelease: (_, g) => {
        if (!interrupted && g.dy > 60 && g.dy > Math.abs(g.dx) && g.vy >= 0) close.current()
        else restore()
      },
      onPanResponderTerminate: restore,
    })
  }, [reduced, translateY])

  return { translateY, panHandlers: swipe.panHandlers, animationType: reduced ? 'none' : 'fade' } as const
}
