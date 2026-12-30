import React from 'react'
import { type Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles } from '../../theme'
import { AppText } from './AppText'

export interface LargeTitleProps {
  headingRef?: React.Ref<Text>
  title: string
  /** Small line above the title, e.g. "Tuesday 24 November" */
  eyebrow?: string
  /** Line under the title, e.g. "38 customers · 12 on the app" */
  subtitle?: string
  /** Right side of the eyebrow row (e.g. Online indicator, quick icon buttons) */
  eyebrowRight?: React.ReactNode
  /** Let the actions move below a long date before squeezing the text. */
  wrapEyebrow?: boolean
  /** Reserve a separate row for variable-width status and actions. */
  stackEyebrow?: boolean
  /** Right side of the title row (e.g. search IconButton, "Mark all read") */
  right?: React.ReactNode
  /** Add the board's top offset (52pt minus safe-area inset). Default true. */
  topSpacing?: boolean
}

/** Board distance from the top of the screen to the title block (design-rules.json largeTitle). */
const BOARD_TOP = 52

/** Tab-root heading: 28px title used on Today, Jobs, Invoices, Inbox. */
export function LargeTitle({
  headingRef,
  title,
  eyebrow,
  subtitle,
  eyebrowRight,
  wrapEyebrow = false,
  stackEyebrow = false,
  right,
  topSpacing = true,
}: LargeTitleProps) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { width, fontScale } = useWindowDimensions()
  // design-rules.json "top padding 52" is measured from the top of the screen, status bar
  // included. Callers already pad by the safe-area inset (+8), so only add what is left.
  const paddingTop = topSpacing ? Math.max(0, BOARD_TOP - insets.top - 8) : 0
  const canWrap = wrapEyebrow || fontScale >= 1.3 || width < 360

  // Give a wrapped action group an explicit width before Yoga measures its height.
  const stacked = stackEyebrow || (wrapEyebrow && (width < 360 || fontScale >= 1.3))

  return (
    <View style={[styles.container, paddingTop > 0 ? { paddingTop } : null]}>
      {eyebrow || eyebrowRight ? (
        <View style={[styles.eyebrowRow, stacked ? styles.stacked : canWrap && styles.eyebrowWrap]}>
          {eyebrow ? (
            <AppText variant="label" tone="muted" style={styles.eyebrowText}>
              {eyebrow}
            </AppText>
          ) : null}
          {eyebrowRight ? (
            <View style={[styles.eyebrowRight, wrapEyebrow && styles.boundedActions]}>{eyebrowRight}</View>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.row, eyebrow || eyebrowRight ? styles.titleGap : null]}>
        <AppText variant="title" ref={headingRef} accessibilityRole="header" style={styles.title}>
          {title}
        </AppText>
        {right}
      </View>
      {subtitle ? (
        <AppText variant="bodySm" tone="muted" style={styles.subtitle}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: t.space.xs },
  eyebrowWrap: {
    flexWrap: 'wrap',
    rowGap: t.space.xs,
  },
  eyebrowText: {
    flexShrink: 1,
  },
  eyebrowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  boundedActions: { maxWidth: '100%' },
  titleGap: { marginTop: 6 },
  title: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 6 },
}))
