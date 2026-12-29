import React, { useEffect, useRef } from 'react'
import { Animated, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles } from '../../theme'
import { useReducedMotion } from '../../hooks/useReducedMotion'

export interface SkeletonProps {
  width?: DimensionValue
  height?: number
  radius?: number
  circle?: boolean
  /** Slightly stronger contrast when placed on top of a fill card. */
  onFill?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}

/**
 * Calm flat placeholder bar/circle matching design-rules.json (no gradients, no shadows).
 * Gently pulses opacity unless OS Reduce Motion is enabled, in which case it stays static.
 */
export function Skeleton({
  width = '100%',
  height = 14,
  radius,
  circle = false,
  onFill = false,
  style,
  testID,
}: SkeletonProps) {
  const styles = useStyles()
  const reducedMotion = useReducedMotion()
  const opacity = useRef(new Animated.Value(reducedMotion ? 0.85 : 1)).current

  useEffect(() => {
    if (reducedMotion) {
      opacity.stopAnimation()
      opacity.setValue(0.85)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 850, isInteraction: false, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 850, isInteraction: false, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => {
      loop.stop()
    }
  }, [reducedMotion, opacity])

  const borderRadius = circle ? height / 2 : (radius ?? Math.min(8, Math.round(height / 2)))

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.block,
        onFill && styles.blockOnFill,
        { width: circle ? height : width, height, borderRadius, opacity },
        style,
      ]}
    />
  )
}

export interface SkeletonStatStripProps {
  columns?: 2 | 3
  borderless?: boolean
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Placeholder matching StatStrip (2 or 3 equal hairline-divided columns). */
export function SkeletonStatStrip({
  columns = 3,
  borderless = false,
  accessibilityLabel = 'Loading summary',
  style,
  testID,
}: SkeletonStatStripProps) {
  const styles = useStyles()
  const items = Array.from({ length: columns }, (_, i) => i)

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={[styles.statStrip, borderless && styles.statStripBorderless, style]}
    >
      {items.map((idx) => (
        <View
          key={idx}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.statCell,
            idx > 0 && styles.statDivider,
            idx < columns - 1 && styles.statBeforeDivider,
          ]}
        >
          <Skeleton width="55%" height={24} radius={6} />
          <Skeleton width="70%" height={12} radius={4} style={styles.statLabelGap} />
        </View>
      ))}
    </View>
  )
}

export interface SkeletonCardProps {
  variant?: 'hero' | 'chart' | 'detail'
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Placeholder matching Today's Next Job card, Earnings chart card, or Job detail header. */
export function SkeletonCard({
  variant = 'hero',
  accessibilityLabel = 'Loading details',
  style,
  testID,
}: SkeletonCardProps) {
  const styles = useStyles()

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={[styles.card, style]}
    >
      {variant === 'chart' ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.cardBody}>
          <Skeleton width="35%" height={13} onFill />
          <Skeleton width="58%" height={36} radius={8} onFill />
          <View style={styles.chartBars}>
            {[42, 68, 54, 82, 36, 62, 74].map((h, i) => (
              <Skeleton key={i} width={22} height={h} radius={6} onFill />
            ))}
          </View>
        </View>
      ) : variant === 'detail' ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.cardBody}>
          <Skeleton width="44%" height={13} onFill />
          <Skeleton width="78%" height={26} radius={6} onFill />
          <Skeleton width="66%" height={14} onFill />
          <View style={styles.buttonRow}>
            <Skeleton width="48%" height={48} radius={12} onFill />
            <Skeleton width="48%" height={48} radius={12} onFill />
          </View>
        </View>
      ) : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.cardBody}>
          <Skeleton width="28%" height={13} onFill />
          <Skeleton width="52%" height={38} radius={8} onFill />
          <Skeleton width="74%" height={18} radius={6} onFill style={styles.heroTitleGap} />
          <Skeleton width="60%" height={13} onFill />
          <Skeleton width="100%" height={50} radius={12} onFill style={styles.heroButtonGap} />
        </View>
      )}
    </View>
  )
}

export interface SkeletonListProps {
  rows?: number
  avatar?: boolean
  trailing?: boolean
  leadingWidth?: number
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
  testID?: string
}

/** Placeholder matching hairline-divided ListRow / Jobs / Invoices / Customers / Inbox rows. */
export function SkeletonList({
  rows = 4,
  avatar = false,
  trailing = true,
  leadingWidth,
  accessibilityLabel = 'Loading list',
  style,
  testID,
}: SkeletonListProps) {
  const styles = useStyles()
  const items = Array.from({ length: rows }, (_, i) => i)

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: true }}
      style={style}
    >
      {items.map((idx) => (
        <View
          key={idx}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.row, idx > 0 && styles.rowDivider]}
        >
          {avatar ? <Skeleton circle height={44} /> : null}
          {leadingWidth ? (
            <View style={{ width: leadingWidth, gap: 6 }}>
              <Skeleton width="78%" height={16} radius={5} />
              <Skeleton width="52%" height={11} radius={4} />
            </View>
          ) : null}
          <View style={styles.rowText}>
            <Skeleton width={idx % 2 === 0 ? '68%' : '56%'} height={15} radius={5} />
            <Skeleton width={idx % 2 === 0 ? '48%' : '62%'} height={12} radius={4} />
          </View>
          {trailing ? (
            <View style={styles.rowTrailing}>
              <Skeleton width={56} height={14} radius={5} />
              <Skeleton width={40} height={11} radius={4} />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  block: {
    backgroundColor: t.colors.fill,
  },
  blockOnFill: {
    backgroundColor: t.colors.hairlineOnFill,
  },
  statStrip: {
    flexDirection: 'row',
    paddingVertical: t.space.m,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: t.colors.hairline,
  },
  statStripBorderless: {
    borderTopWidth: 0,
    borderBottomWidth: 0,
    paddingVertical: 0,
  },
  statCell: {
    flex: 1,
    minHeight: t.size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.s,
  },
  statBeforeDivider: {},
  statDivider: {
    borderLeftWidth: 1,
    borderLeftColor: t.colors.hairline,
  },
  statLabelGap: {
    marginTop: 6,
  },
  card: {
    backgroundColor: t.colors.fill,
    borderRadius: t.radius.card,
    padding: t.space.l,
  },
  cardBody: {
    gap: t.space.s,
  },
  heroTitleGap: {
    marginTop: t.space.s,
  },
  heroButtonGap: {
    marginTop: t.space.m,
  },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 92,
    marginTop: t.space.m,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: t.space.m,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    minHeight: t.size.rowLg,
    paddingVertical: t.space.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  rowText: {
    flex: 1,
    gap: 7,
  },
  rowTrailing: {
    alignItems: 'flex-end',
    gap: 6,
  },
}))
