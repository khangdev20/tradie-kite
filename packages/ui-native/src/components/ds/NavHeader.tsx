import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { AppText } from './AppText'
import { IconButton } from './IconButton'

export interface NavHeaderProps {
  title: string
  /** Optional concise secondary line under the title (13px muted caption). */
  subtitle?: string
  /** 'back' shows a chevron, 'close' shows an X (for modals like New job) */
  leading?: 'back' | 'close' | 'none'
  onLeadingPress?: () => void
  /** Spoken name of the leading button. Defaults to "Back" / "Close". */
  leadingLabel?: string
  /** Text action on the right, e.g. "Save" */
  actionLabel?: string
  onActionPress?: () => void
  /** Spoken name of the text action. Defaults to actionLabel. */
  actionAccessibilityLabel?: string
  /** Disables the text action button and exposes disabled accessibility state. */
  actionDisabled?: boolean
  /** Shows a loading spinner (or dimmed label under Reduce Motion) and disables presses. */
  actionLoading?: boolean
  /** Custom right-hand node (overrides actionLabel) */
  right?: React.ReactNode
  /** Hairline under the header. Default true. Use 'onScroll' with `scrolled` to reveal once scrolled. */
  divider?: boolean | 'onScroll'
  /** Whether underlying content has scrolled past the top edge (used when divider="onScroll"). */
  scrolled?: boolean
  /** Optional tap handler on the title area (e.g. scroll to top). */
  onTitlePress?: () => void
  /** Test identifier on the root container. */
  testID?: string
}

const ACTION_HIT_SLOP = Platform.OS === 'android' ? 4 : 2
/** Minimum centre lane width (pt) required to keep title optically centred; below this it aligns left. */
const MIN_CENTER_TITLE_WIDTH = 120
const LARGE_TEXT_SCALE = 1.4

/** Standard pushed-screen header: 44px back button, optically centred 17px title, optional action. */
export function NavHeader({
  title,
  subtitle,
  leading = 'back',
  onLeadingPress,
  leadingLabel,
  actionLabel,
  onActionPress,
  actionAccessibilityLabel,
  actionDisabled = false,
  actionLoading = false,
  right,
  divider = true,
  scrolled = false,
  onTitlePress,
  testID,
}: NavHeaderProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { colors, size, space } = useTheme()
  const reducedMotion = useReducedMotion()
  const { width: windowWidth, fontScale } = useWindowDimensions()

  const hasLeading = leading !== 'none'
  const hasTrailing = !!right || !!actionLabel

  const [barWidth, setBarWidth] = useState(windowWidth)
  const [leadingWidth, setLeadingWidth] = useState(hasLeading ? size.touch : 0)
  const [trailingWidth, setTrailingWidth] = useState(hasTrailing ? size.touch : 0)

  const handleBarLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width)
    if (next > 0 && next !== barWidth) setBarWidth(next)
  }

  const handleLeadingLayout = (e: LayoutChangeEvent) => {
    const next = Math.ceil(e.nativeEvent.layout.width)
    if (next !== leadingWidth) setLeadingWidth(next)
  }

  const handleTrailingLayout = (e: LayoutChangeEvent) => {
    const next = Math.ceil(e.nativeEvent.layout.width)
    if (next !== trailingWidth) setTrailingWidth(next)
  }

  const effectiveLeadingW = hasLeading ? Math.max(leadingWidth, size.touch) : 0
  const effectiveTrailingW = hasTrailing ? Math.max(trailingWidth, size.touch) : 0
  const symmetricSideW = Math.max(effectiveLeadingW, effectiveTrailingW)
  const centeredAvailable = barWidth - space.sm * 2 - symmetricSideW * 2 - space.xs * 2
  const useSymmetric = fontScale < LARGE_TEXT_SCALE && centeredAvailable >= MIN_CENTER_TITLE_WIDTH

  const actionInactive = actionDisabled || actionLoading
  const showDivider = divider === 'onScroll' ? scrolled : divider

  const trailingNode =
    right ??
    (actionLabel ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
        accessibilityState={{ disabled: actionInactive, busy: actionLoading }}
        disabled={actionInactive}
        hitSlop={ACTION_HIT_SLOP}
        onPress={onActionPress}
        style={({ pressed }) => [
          styles.action,
          pressed && !actionInactive && styles.pressed,
          actionInactive && styles.actionDisabled,
        ]}
      >
        {actionLoading && !reducedMotion ? (
          <ActivityIndicator size="small" color={colors.accentText} />
        ) : (
          <AppText
            variant="bodySm"
            weight="500"
            tone={actionInactive ? 'muted' : 'accent'}
            numberOfLines={1}
          >
            {actionLabel}
          </AppText>
        )}
      </Pressable>
    ) : null)

  const titleLines = fontScale >= LARGE_TEXT_SCALE ? 2 : 1
  const titleContent = (
    <>
      <AppText
        variant="navTitle"
        accessibilityRole="header"
        numberOfLines={titleLines}
        style={[styles.titleText, !useSymmetric && styles.titleLeft]}
      >
        {title}
      </AppText>
      {subtitle ? (
        <AppText
          variant="caption"
          tone="muted"
          numberOfLines={1}
          style={[styles.subtitleText, !useSymmetric && styles.titleLeft]}
        >
          {subtitle}
        </AppText>
      ) : null}
    </>
  )

  return (
    <View
      testID={testID}
      style={[styles.root, { paddingTop: insets.top }, showDivider && styles.divider]}
    >
      <View style={styles.bar} onLayout={handleBarLayout}>
        <View
          style={[
            styles.slotStart,
            useSymmetric ? { minWidth: symmetricSideW } : hasLeading ? { minWidth: size.touch } : null,
          ]}
        >
          {hasLeading ? (
            <View onLayout={handleLeadingLayout}>
              <IconButton
                icon={leading === 'close' ? 'close' : 'chevronLeft'}
                accessibilityLabel={leadingLabel ?? (leading === 'close' ? 'Close' : 'Back')}
                onPress={onLeadingPress}
                color={colors.text}
              />
            </View>
          ) : null}
        </View>

        {onTitlePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}, scroll to top`}
            onPress={onTitlePress}
            style={({ pressed }) => [styles.titleWrap, pressed && styles.pressed]}
          >
            {titleContent}
          </Pressable>
        ) : (
          <View style={styles.titleWrap}>{titleContent}</View>
        )}

        <View
          style={[
            styles.slotEnd,
            useSymmetric ? { minWidth: symmetricSideW } : hasTrailing ? { minWidth: size.touch } : null,
          ]}
        >
          {trailingNode ? (
            <View onLayout={handleTrailingLayout}>{trailingNode}</View>
          ) : null}
        </View>
      </View>
    </View>
  )
}

export interface CompactHeaderBarProps {
  /** Compact title revealed once content scrolls past the LargeTitle. */
  title: string
  /** Optional muted subtitle below the title. */
  subtitle?: string
  /** Whether the compact header is currently visible. */
  visible: boolean
  /** Optional right-hand controls (e.g. Calendar/Bell or Search buttons). */
  right?: React.ReactNode
  /** Tapping the compact header title scrolls back to top. */
  onTitlePress?: () => void
  testID?: string
}

/**
 * Scroll-revealed sticky bar for LargeTitle tab roots (Today, Account).
 * Renders as a flat hairline overlay so toggling visibility causes zero scroll layout shift,
 * and snaps instantaneously when OS Reduce Motion is enabled.
 */
export function CompactHeaderBar({
  title,
  subtitle,
  visible,
  right,
  onTitlePress,
  testID,
}: CompactHeaderBarProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(visible ? 1 : 0)
      return
    }
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 120,
      useNativeDriver: true,
    }).start()
  }, [visible, reducedMotion, opacity])

  return (
    <Animated.View
      testID={testID}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'yes' : 'no-hide-descendants'}
      style={[styles.compactOverlay, { opacity, paddingTop: insets.top }]}
    >
      <View style={styles.compactBar}>
        {onTitlePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}, scroll to top`}
            onPress={onTitlePress}
            style={({ pressed }) => [styles.compactTitleWrap, pressed && styles.pressed]}
          >
            <AppText variant="navTitle" numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </Pressable>
        ) : (
          <View style={styles.compactTitleWrap}>
            <AppText variant="navTitle" numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        )}
        {right ? <View style={styles.compactRight}>{right}</View> : null}
      </View>
    </Animated.View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { backgroundColor: t.colors.bg },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  bar: {
    minHeight: t.size.header,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.xs,
    gap: t.space.xs,
  },
  slotStart: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    flexShrink: 0,
  },
  slotEnd: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingHorizontal: t.space.xs,
  },
  titleText: { textAlign: 'center' },
  subtitleText: { textAlign: 'center', marginTop: 1 },
  titleLeft: { textAlign: 'left' },
  action: {
    minWidth: t.size.touch,
    minHeight: Platform.OS === 'android' ? 48 : t.size.touch,
    paddingHorizontal: t.space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.6 },
  compactOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: t.colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  compactBar: {
    minHeight: t.size.header - 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: t.size.screenPadding,
    paddingRight: t.space.sm,
    paddingVertical: t.space.xs,
    gap: t.space.s,
  },
  compactTitleWrap: {
    flex: 1,
    minWidth: 0,
    minHeight: t.size.touch,
    justifyContent: 'center',
  },
  compactRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
}))
