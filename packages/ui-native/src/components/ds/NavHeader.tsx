import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  /** Pin the detail title when its heading scrolls away. Only the pinned title is tappable. */
  compactTitle?: { title: string; visible: boolean; onPress: () => void }
  /** Optional concise secondary line under the title (13px muted caption). */
  subtitle?: string
  /** Use back for a pushed screen and close to dismiss an overlay or local edit mode. */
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
  titlePressLabel?: string
  /** Test identifier on the root container. */
  testID?: string
}

const ACTION_HIT_SLOP = Platform.OS === 'android' ? 4 : 2
/** Leave room for a readable title before moving a wide action to its own row. */
const MIN_CENTER_TITLE_WIDTH = 100

function useScrollFade(visible: boolean, reducedMotion: boolean) {
  const [opacity] = useState(() => new Animated.Value(visible ? 1 : 0))
  const previous = useRef(visible)
  useLayoutEffect(() => {
    const changed = previous.current !== visible
    previous.current = visible
    const toValue = visible ? 1 : 0
    if (reducedMotion) {
      opacity.setValue(toValue)
      return
    }
    if (!changed) return
    const animation = Animated.timing(opacity, {
      toValue, duration: 120, useNativeDriver: true, isInteraction: false,
    })
    animation.start()
    return () => animation.stop()
  }, [opacity, reducedMotion, visible])
  return opacity
}

function ScrollTitle({ title, compact, reducedMotion, label }: {
  title: string
  compact: NonNullable<NavHeaderProps['compactTitle']>
  reducedMotion: boolean
  label?: string
}) {
  const styles = useStyles()
  const progress = useScrollFade(compact.visible, reducedMotion)
  // A short overlap prevents two different strings from being legible on top of each other.
  const [expandedOpacity, compactOpacity] = useMemo(() => [
    progress.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 0, 0] }),
    progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] }),
  ], [progress])

  return (
    <View style={styles.titleWrap}>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden={compact.visible}
        importantForAccessibility={compact.visible ? 'no-hide-descendants' : 'auto'}
        style={[styles.expandedTitle, { opacity: expandedOpacity }]}
      >
        <AppText variant="navTitle" accessibilityRole="header" style={styles.titleText}>{title}</AppText>
      </Animated.View>
      {/* Keep the longer title in the layout even while hidden so wrapping never moves the scroll view. */}
      <Animated.View
        pointerEvents={compact.visible ? 'auto' : 'none'}
        accessibilityElementsHidden={!compact.visible}
        importantForAccessibility={compact.visible ? 'auto' : 'no-hide-descendants'}
        style={{ opacity: compactOpacity }}
      >
        <Pressable
          disabled={!compact.visible}
          accessibilityRole="button"
          accessibilityLabel={label ?? `${compact.title}, scroll to top`}
          onPress={compact.onPress}
          style={({ pressed }) => [styles.titleButton, pressed && styles.pressed]}
        >
          <AppText accessible={false} variant="navTitle" numberOfLines={2} style={styles.titleText}>
            {compact.title}
          </AppText>
        </Pressable>
      </Animated.View>
    </View>
  )
}

function ScrollDivider({ visible, reducedMotion }: { visible: boolean; reducedMotion: boolean }) {
  const styles = useStyles()
  const opacity = useScrollFade(visible, reducedMotion)
  return <Animated.View pointerEvents="none" style={[styles.scrollDivider, { opacity }]} />
}

/** Standard pushed-screen header: 44px back button, optically centred 17px title, optional action. */
export function NavHeader({
  title,
  compactTitle,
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
  titlePressLabel,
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
  const sideWidth = Math.max(effectiveLeadingW, effectiveTrailingW)
  const centeredAvailable = barWidth - space.sm * 2 - sideWidth * 2 - space.xs * 4
  const stackAction = effectiveTrailingW > 48 && centeredAvailable < MIN_CENTER_TITLE_WIDTH * fontScale
  const slotWidth = stackAction ? effectiveLeadingW : sideWidth

  const actionInactive = actionDisabled || actionLoading
  const fadeDivider = divider === 'onScroll' && !!compactTitle
  const showDivider = divider === 'onScroll' ? scrolled && !fadeDivider : divider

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
        <AppText
          variant="bodySm"
          weight="500"
          tone={actionInactive ? 'muted' : 'accent'}
          style={actionLoading && !reducedMotion && styles.hiddenLabel}
        >
          {actionLabel}
        </AppText>
        {actionLoading && !reducedMotion ? (
          <ActivityIndicator style={styles.spinner} size="small" color={colors.accentText} />
        ) : null}
      </Pressable>
    ) : null)

  const action = trailingNode ? (
    <View style={styles.actionContent} onLayout={handleTrailingLayout}>{trailingNode}</View>
  ) : null
  const titleContent = (
    <>
      {title ? (
        <AppText
          variant="navTitle"
          accessibilityRole="header"
          numberOfLines={onTitlePress ? 2 : undefined}
          style={styles.titleText}
        >
          {title}
        </AppText>
      ) : null}
      {subtitle ? (
        <AppText
          variant="caption"
          tone="muted"
          style={styles.subtitleText}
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
        <View style={[styles.slotStart, { minWidth: slotWidth }]}>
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

        {compactTitle ? (
          <ScrollTitle key={fontScale} title={title} compact={compactTitle}
            reducedMotion={reducedMotion} label={titlePressLabel} />
        ) : onTitlePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={titlePressLabel ?? `${title}, scroll to top`}
            onPress={onTitlePress}
            style={({ pressed }) => [styles.titleWrap, styles.titleButton, pressed && styles.pressed]}
          >
            {titleContent}
          </Pressable>
        ) : (
          <View style={styles.titleWrap}>{titleContent}</View>
        )}

        <View style={[styles.slotEnd, { minWidth: slotWidth }]}>
          {stackAction ? null : action}
        </View>
      </View>
      {stackAction ? <View style={styles.actionRow}>{action}</View> : null}
      {fadeDivider ? <ScrollDivider visible={scrolled} reducedMotion={reducedMotion} /> : null}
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
  titlePressLabel?: string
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
  titlePressLabel,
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
            accessibilityLabel={titlePressLabel ?? `${title}, scroll to top`}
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
  scrollDivider: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: t.colors.hairline },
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
  expandedTitle: {
    position: 'absolute', top: 0, bottom: 0, left: t.space.xs, right: t.space.xs, justifyContent: 'center',
  },
  titleButton: { minHeight: t.size.touch, justifyContent: 'center' },
  subtitleText: { textAlign: 'center', marginTop: 1 },
  actionRow: { alignItems: 'flex-end', paddingHorizontal: t.space.sm },
  actionContent: { maxWidth: '100%' },
  action: {
    minWidth: t.size.touch,
    minHeight: t.size.touch,
    paddingHorizontal: t.space.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDisabled: { opacity: 0.45 },
  hiddenLabel: { opacity: 0 },
  spinner: { position: 'absolute' },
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
