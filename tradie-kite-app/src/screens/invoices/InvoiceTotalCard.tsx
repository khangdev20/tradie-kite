import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { RoofFrame } from '../../components/shared/RoofFrame'
import { AppText, BRAND_01A, makeStyles, useTheme, type StatusTone } from '@tradiemate/ui-native'

interface InvoiceTotalCardProps {
  number: string
  total: string
  status: { label: string; tone: StatusTone }
  syncsToXero: boolean
}

export function InvoiceTotalCard({ number, total, status, syncsToXero }: InvoiceTotalCardProps) {
  const styles = useStyles()
  const { colors, scheme, size } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const dark = scheme === 'dark'
  const ink = dark ? colors.text : colors.onInverse
  const dot = {
    neutral: ink,
    muted: ink,
    warning: BRAND_01A.gold,
    positive: dark ? colors.positiveDot : colors.ctaTint,
    danger: colors.dangerDot,
  }[status.tone]
  const available = width - 2 * size.screenPadding - 32
  const amountWidth = total.length * 22 * Math.min(fontScale, 1.3)
  const compactAmount = amountWidth > available
  const stackFrame = available - amountWidth < 84

  return (
    <View style={styles.hero}>
      <View style={styles.heading}>
        <AppText style={styles.ink} variant="navTitle">
          {number}
        </AppText>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <AppText style={[styles.ink, styles.shrink]} variant="bodySm" weight="500">
            {status.label}
          </AppText>
        </View>
      </View>
      <View style={stackFrame ? styles.stacked : styles.amountRow}>
        <View style={styles.shrink} accessible accessibilityLabel={`Total, ${total}`}>
          <AppText variant="bodySm" weight="500" style={styles.ink}>
            Total
          </AppText>
          <AppText variant={compactAmount ? 'title' : 'titleLg'} style={styles.ink} tabular>
            {total}
          </AppText>
        </View>
        <View style={stackFrame ? styles.smallFrame : styles.frame}>
          <RoofFrame ink={ink} />
        </View>
      </View>
      {syncsToXero ? (
        <AppText variant="label" style={styles.ink}>
          Syncs to Xero when paid
        </AppText>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  hero: {
    padding: t.space.m,
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
    gap: t.space.s,
  },
  ink: { color: t.scheme === 'dark' ? t.colors.text : t.colors.onInverse },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, maxWidth: '100%' },
  dot: { height: 8, width: 8, borderRadius: 4 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  frame: { flex: 1, minWidth: 76 },
  stacked: { gap: t.space.xs },
  smallFrame: { alignSelf: 'flex-end', width: 88, height: 62 },
  shrink: { flexShrink: 1 },
}))
