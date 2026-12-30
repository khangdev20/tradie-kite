import { useAppTranslation } from '../../i18n'
import React, { useEffect, useRef } from 'react'
import { Animated, Modal, Platform, useWindowDimensions, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText, Button, Icon, makeStyles, useTheme, type IconName } from '@tradiemate/ui-native'
import { useSheetMotion } from './useSheetMotion'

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
  /** Open a second native surface only after this sheet has closed. */
  onDismiss?: () => void
}

/**
 * Short bottom sheet of choices.
 * Backdrop fades via Modal animationType="fade" while only the sheet panel slides up,
 * avoiding React Native's sliding-backdrop artefact. Closes on Cancel, backdrop tap,
 * swipe down and Android back.
 */
export function ActionSheet({ scrollOptions = false, visible, title, subtitle, options, onClose, onDismiss }: ActionSheetProps) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { translateY, panHandlers, animationType } = useSheetMotion(visible, onClose)
  const { fontScale, height, width } = useWindowDimensions()
  const compact = fontScale > 1.2 || height < 550
  const scrollable = scrollOptions || compact
  // RN fires Modal.onDismiss only on iOS. Android removes the dialog on commit.
  const wasVisible = useRef(visible)
  useEffect(() => {
    const dismissed = wasVisible.current && !visible
    wasVisible.current = visible
    if (dismissed && Platform.OS === 'android') onDismiss?.()
  }, [visible, onDismiss])

  const detail = subtitle ? (
    <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
      {subtitle}
    </AppText>
  ) : null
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
          wrapLabel
          style={[styles.choice, compact && styles.compactChoice]}
          variant={i === 0 ? 'primary' : 'secondary'}
          onPress={option.onPress}
        />
      ))
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType={animationType} onRequestClose={onClose} onDismiss={onDismiss}>
      <View key={fontScale} style={[styles.root, scrollable && { paddingTop: insets.top }]}>
        {/* Cancel is the spoken way out, so the backdrop stays out of the reading order. */}
        <Pressable
          accessible={false}
          focusable={false}
          importantForAccessibility="no-hide-descendants"
          style={styles.backdrop}
          onPress={onClose}
        />
        <Animated.View
          {...(scrollable ? {} : panHandlers)}
          onAccessibilityEscape={onClose}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            width < 360 && styles.narrow,
            scrollable && styles.scrollSheet,
            { paddingBottom: Math.max(insets.bottom, 16) + 8, transform: [{ translateY }] },
          ]}
        >
          <View collapsable={false} style={styles.header} {...(scrollable ? panHandlers : {})}>
            <View style={styles.grabber} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            <AppText variant="navTitle" accessibilityRole="header" align="center">
              {title}
            </AppText>
            {!compact && detail}
          </View>

          {scrollable ? (
            <ScrollView style={styles.options} contentContainerStyle={styles.optionList}>
              {compact && detail}
              {choices}
            </ScrollView>
          ) : (
            choices
          )}
          <Button label={t('auth.cancel')} size="md" variant="text" onPress={onClose} style={styles.cancel} />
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
    minHeight: 48,
    justifyContent: 'center',
    gap: 4,
    marginBottom: t.space.xs,
  },
  scrollSheet: { flexShrink: 1 },
  options: { flexShrink: 1, flexGrow: 0 },
  narrow: { paddingHorizontal: t.space.m },
  optionList: { gap: t.space.xs },
  choice: { paddingVertical: t.space.s },
  compactChoice: { paddingHorizontal: t.space.s },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: 68,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.control,
  },
  optionCardPrimary: {
    backgroundColor: t.colors.ctaTint,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: t.colors.fillSoft,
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
