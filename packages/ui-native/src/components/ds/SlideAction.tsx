import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, View, type LayoutChangeEvent } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { useHaptics } from '../../hooks/useHaptics'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'
import { Icon } from './Icon'

export interface SlideActionProps {
  label: string
  onComplete: () => void
  /** Spoken hint; screen-reader users double-tap instead of sliding */
  accessibilityHint?: string
  disabled?: boolean
  testID?: string
}

const KNOB = 52
const PAD = 6
const H = KNOB + PAD * 2

// VoiceOver can synthesise a normal press at the centre of the focused view.
// Only mount a pressable track while VoiceOver is actually running.
function useVoiceOver() {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    if (Platform.OS !== 'ios') return
    let pending = true
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', value => {
      pending = false
      setEnabled(value)
    })
    AccessibilityInfo.isScreenReaderEnabled()
      .then(value => { if (pending) setEnabled(value) })
      .catch(() => {})
    return () => {
      pending = false
      subscription.remove()
    }
  }, [])
  return enabled
}

/** "Slide to start commute". Guards against accidental taps in a pocket. */
export function SlideAction({ label, onComplete, accessibilityHint, disabled, testID }: SlideActionProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const voiceOver = useVoiceOver()
  const Track = voiceOver ? Pressable : View
  const { triggerSuccess } = useHaptics()
  const [width, setWidth] = useState(0)
  const x = useRef(new Animated.Value(0)).current
  const maxRef = useRef(0)
  const doneRef = useRef(onComplete)
  doneRef.current = () => {
    triggerSuccess()
    onComplete()
  }
  // PanResponder is created once, so read live props through refs.
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  const reducedRef = useRef(reduced)
  reducedRef.current = reduced

  const locked = useRef(false)
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    return () => {
      locked.current = false
      x.stopAnimation()
      clearTimeout(resetTimer.current)
      x.setValue(0)
    }
  }, [disabled, label, x])

  const finish = useCallback(() => {
    if (disabledRef.current || !locked.current) return
    resetTimer.current = setTimeout(() => {
      x.setValue(0)
      locked.current = false
    }, 400)
    doneRef.current()
  }, [x])

  const activate = () => {
    if (disabledRef.current || locked.current) return
    locked.current = true
    finish()
  }

  const responder = useMemo(() => {
    const canDrag = () => !disabledRef.current && !locked.current && maxRef.current > 0
    const restore = () => {
      if (reducedRef.current) x.setValue(0)
      else Animated.spring(x, { toValue: 0, useNativeDriver: true }).start()
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: canDrag,
      onMoveShouldSetPanResponder: (_, g) => canDrag() && g.dx > Math.abs(g.dy),
      onPanResponderGrant: () => x.stopAnimation(),
      onPanResponderMove: (_, g) => {
        if (canDrag()) x.setValue(Math.min(Math.max(0, g.dx), maxRef.current))
      },
      onPanResponderTerminate: () => x.setValue(0),
      onPanResponderRelease: (_, g) => {
        if (!canDrag()) return
        const max = maxRef.current
        if (!(g.dx >= max * 0.85 && g.dx > Math.abs(g.dy))) {
          restore()
          return
        }
        locked.current = true
        if (reducedRef.current) {
          x.setValue(max)
          finish()
        } else {
          Animated.timing(x, { toValue: max, duration: 120, useNativeDriver: true }).start(({ finished }) => {
            if (finished) finish()
            else {
              locked.current = false
              x.setValue(0)
            }
          })
        }
      },
    })
  }, [finish, x])

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width
    setWidth(w)
    maxRef.current = Math.max(0, w - KNOB - PAD * 2)
  }

  return (
    <Track
      testID={testID}
      onPress={voiceOver ? activate : undefined}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint ?? 'Double tap to confirm'}
      accessibilityState={{ disabled: !!disabled }}
      onAccessibilityTap={activate}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') activate()
      }}
      onLayout={onLayout}
      style={[styles.track, disabled && styles.disabled]}
    >
      <AppText variant="bodyStrong" tone="onAccent" style={styles.label}>
        {label}
      </AppText>
      {width > 0 ? (
        <Animated.View {...responder.panHandlers} style={[styles.knob, { transform: [{ translateX: x }] }]}>
          <Icon name="chevronRight" color={colors.accent} />
        </Animated.View>
      ) : null}
    </Track>
  )
}

const useStyles = makeStyles((t) => ({
  track: {
    minHeight: H,
    paddingVertical: PAD,
    borderRadius: H / 2,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Leave the same clearance at both ends, even when the label wraps.
  label: { marginHorizontal: H, textAlign: 'center' },
  knob: {
    position: 'absolute',
    left: PAD,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: t.colors.knob,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
}))
