import React, { useEffect, useRef } from 'react'
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button, Icon, makeStyles, useReducedMotion, useTheme, type IconName } from '@tradiemate/ui-native'

export interface ActionSheetOption {
  label: string
  /** Optional concise explanation shown below the option title. */
  description?: string
  /** Optional leading outline icon when displaying descriptive cards. */
  icon?: IconName
  /** Optional custom spoken name (defaults to label + description). */
  accessibilityLabel?: string
  onPress: () => void
}

interface ActionSheetProps {
  scrollOptions?: boolean
  visible: boolean
  title: string
  subtitle?: string
  options: ActionSheetOption[]
  onClose: () => void
}

/**
 * Short bottom sheet of choices.
 * Backdrop fades via Modal animationType="fade" while only the sheet panel slides up,
 * avoiding React Native's sliding-backdrop artefact. Closes on Cancel, backdrop tap,
 * swipe down and Android back.
 */
export function ActionSheet({ scrollOptions = false, visible, title, subtitle, options, onClose }: ActionSheetProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const close = useRef(onClose)
  close.current = onClose

  const enterY = useRef(new Animated.Value(0)).current
  const dragY = useRef(new Animated.Value(0)).current
  const translateY = useRef(Animated.add(enterY, dragY)).current

  useEffect(() => {
    dragY.setValue(0)
    if (!visible) return
    if (reduced) {
      enterY.setValue(0)
      return
    }
    enterY.setValue(48)
    const anim = Animated.timing(enterY, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    anim.start()
    return () => {
      anim.stop()
    }
  }, [visible, reduced, enterY, dragY])

  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 10,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) dragY.setValue(g.dy)
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 60) {
          close.current()
        } else {
          Animated.timing(dragY, {
            toValue: 0,
            duration: 150,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start()
        }
      },
      onPanResponderTerminate: () => {
        dragY.setValue(0)
      },
    }),
  ).current

  const hasDescriptions = options.some((o) => !!o.description)

  const choices = hasDescriptions
    ? options.map((option, i) => {
        const primary = i === 0
        const spoken =
          option.accessibilityLabel ?? (option.description ? `${option.label}. ${option.description}` : option.label)
        return (
          <Pressable
            key={option.label}
            accessibilityRole="button"
            accessibilityLabel={spoken}
            accessibilityHint={option.accessibilityLabel && option.description ? option.description : undefined}
            onPress={option.onPress}
            style={({ pressed }) => [styles.optionCard, primary && styles.optionCardPrimary, pressed && styles.pressed]}
          >
            {option.icon ? (
              <View
                style={[styles.optionIcon, primary && styles.optionIconPrimary]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Icon name={option.icon} size={20} color={primary ? colors.onAccent : colors.text} />
              </View>
            ) : null}
            <View style={styles.optionText}>
              <AppText variant="bodyStrong">{option.label}</AppText>
              {option.description ? (
                <AppText variant="caption" tone="muted">
                  {option.description}
                </AppText>
              ) : null}
            </View>
            <Icon name="chevronRight" size={20} color={colors.textMuted} />
          </Pressable>
        )
      })
    : options.map((option, i) => (
        <Button
          key={option.label}
          label={option.label}
          size="lg"
          variant={i === 0 ? 'primary' : 'secondary'}
          onPress={option.onPress}
        />
      ))
  return (
    <Modal visible={visible} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={[styles.root, scrollOptions && { paddingTop: insets.top }]}>
        {/* Cancel is the spoken way out, so the backdrop stays out of the reading order. */}
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} />
        <Animated.View
          {...(scrollOptions ? {} : swipe.panHandlers)}
          onAccessibilityEscape={onClose}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            scrollOptions && styles.scrollSheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 8, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.grabber} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <View style={styles.header} {...(scrollOptions ? swipe.panHandlers : {})}>
            <AppText variant="navTitle" accessibilityRole="header" align="center">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted" align="center">
                {subtitle}
              </AppText>
            ) : null}
          </View>

          {scrollOptions ? (
            <ScrollView style={styles.options} contentContainerStyle={styles.optionList}>
              {choices}
            </ScrollView>
          ) : (
            choices
          )}
          <Button label="Cancel" size="md" variant="text" onPress={onClose} style={styles.cancel} />
        </Animated.View>
      </View>
    </Modal>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors.track,
    marginBottom: t.space.xs,
  },
  header: {
    gap: 4,
    marginBottom: t.space.xs,
  },
  scrollSheet: { flexShrink: 1 },
  options: { flexShrink: 1, flexGrow: 0 },
  optionList: { gap: t.space.sm },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 68,
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.fill,
  },
  optionCardPrimary: {
    backgroundColor: t.colors.ctaTint,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIconPrimary: {
    backgroundColor: t.colors.accent,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  pressed: { opacity: 0.75 },
  cancel: { alignSelf: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheet: {
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.control * 2,
    borderTopRightRadius: t.radius.control * 2,
    paddingTop: t.space.sm,
    paddingHorizontal: t.size.screenPadding,
    gap: t.space.sm,
  },
}))
