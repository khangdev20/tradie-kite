import React from 'react'
import { ScrollView, StatusBar, View, useWindowDimensions, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'

export interface ScreenProps {
  children: React.ReactNode
  /** Rendered above the content, outside the scroll area (e.g. NavHeader) */
  header?: React.ReactNode
  /** Pinned below the content (e.g. primary button, tab bar) */
  footer?: React.ReactNode
  /** Optional overlay rendered inside the screen root (e.g. CompactHeaderBar) */
  overlay?: React.ReactNode
  scroll?: boolean
  scrollRef?: React.Ref<ScrollView>
  onScroll?: ScrollViewProps['onScroll']
  scrollEventThrottle?: number
  showsVerticalScrollIndicator?: boolean
  refreshControl?: ScrollViewProps['refreshControl']
  /** 24pt horizontal padding, 16pt on narrow screens. Default true. */
  padded?: boolean
  /** Add the top safe-area inset to the screen. Off when a header handles it. */
  insetTop?: boolean
  contentStyle?: StyleProp<ViewStyle>
  testID?: string
}

export function Screen({
  children,
  header,
  footer,
  overlay,
  scroll = false,
  scrollRef,
  onScroll,
  scrollEventThrottle = 16,
  showsVerticalScrollIndicator = false,
  refreshControl,
  padded = true,
  insetTop = !header,
  contentStyle,
  testID,
}: ScreenProps) {
  const styles = useStyles()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()

  // Protect insets.top on the outer root so caller contentStyle (e.g. paddingTop)
  // can never overwrite the status-bar/notch inset, and scrolled content never
  // collides with status-bar icons.
  const rootStyle = [styles.root, insetTop && { paddingTop: insets.top }]
  const content = [
    padded && (width < 360 ? styles.narrow : styles.padded),
    insetTop && { paddingTop: theme.space.sm },
    contentStyle,
  ]

  return (
    <View style={rootStyle} testID={testID}>
      <StatusBar
        barStyle={theme.scheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.bg}
      />
      {header}
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          onScroll={onScroll}
          scrollEventThrottle={onScroll ? scrollEventThrottle : undefined}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, content]}>{children}</View>
      )}
      {footer}
      {overlay}
    </View>
  )
}

/** Pinned bottom area for a primary action, respecting the home indicator. */
export function ScreenFooter({ children, divider = false }: { children: React.ReactNode; divider?: boolean }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  return (
    <View style={[styles.footer, width < 360 && styles.narrow, divider && styles.footerDivider, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  flex: { flex: 1 },
  narrow: { paddingHorizontal: t.space.m },
  padded: { paddingHorizontal: t.size.screenPadding },
  footer: { paddingHorizontal: t.size.screenPadding, paddingTop: t.space.sm, gap: t.space.sm, backgroundColor: t.colors.bg },
  footerDivider: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
}))
