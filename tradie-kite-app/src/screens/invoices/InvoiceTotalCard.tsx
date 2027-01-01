import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { AppText, makeStyles, useTheme, type StatusTone } from '@tradiemate/ui-native'

interface InvoiceTotalCardProps {
  number: string
  total: string
  due?: string
  balanceLabel?: string
  status: { label: string; tone: StatusTone }
  syncsToXero: boolean
}

export function InvoiceTotalCard({ number, total, due, balanceLabel, status, syncsToXero }: InvoiceTotalCardProps) {
  const styles = useStyles()
  const { size, colors } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const available = width - 2 * size.screenPadding - 32
  const compact = total.length * 20 * fontScale > available
  const dot = {
    neutral: colors.ctaTintText,
    muted: colors.ctaTintText,
    warning: colors.warnText,
    positive: colors.positiveDot,
    danger: colors.dangerDot,
  }[status.tone]

  return (
    <View style={styles.summary}>
      <View style={styles.heading}>
        <AppText variant="bodySm" tone="ctaTint" weight="500">{number}</AppText>
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <AppText style={styles.shrink} variant="label" tone="ctaTint" weight="600">
            {status.label}
          </AppText>
        </View>
      </View>
      {balanceLabel ? <AppText accessible={false} variant="label" tone="ctaTint">{balanceLabel}</AppText> : null}
      <View style={styles.heading}>
        <AppText accessibilityLabel={`${balanceLabel ?? 'Total'}, ${total}`} variant={compact ? 'subtitle' : 'titleLg'} tone="ctaTint" maxFontSizeMultiplier={0} tabular>
          {total}
        </AppText>
        {due ? (
          <View accessible accessibilityLabel={`Due, ${due}`}>
            <AppText variant="caption" tone="muted">Due</AppText>
            <AppText variant="bodyStrong" tabular>{due}</AppText>
          </View>
        ) : null}
      </View>
      {syncsToXero ? <AppText variant="label" tone="ctaTint">Syncs to Xero when paid</AppText> : null}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  summary: { padding: t.space.m, backgroundColor: t.colors.ctaTint, borderRadius: t.radius.card, gap: t.space.xs },
  heading: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
    alignItems: 'center', columnGap: t.space.s, rowGap: t.space.xs,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, maxWidth: '100%' },
  dot: { height: 6, width: 6, borderRadius: 3 },
  shrink: { flexShrink: 1 },
}))
