import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { AppText, makeStyles, useTheme } from '@tradiemate/ui-native'

type Figure = { label: string; amount: string }

export function MoneyTotal({ label, amount, detail, centered }: Figure & { detail?: string; centered?: boolean }) {
  const styles = useStyles()
  const { size } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const available = width - 2 * size.screenPadding
  const large = amount.length * 23 * fontScale <= available
  const compact = amount.length * 16 * fontScale > available
  const align = centered ? 'center' : 'left'
  return (
    <View style={styles.value}>
      <View accessible accessibilityLabel={[label, amount].join(', ')} style={styles.value}>
        <AppText variant="label" tone="muted" align={align}>{label}</AppText>
        <AppText variant={large ? 'hero' : compact ? 'subtitle' : 'title'} align={align} maxFontSizeMultiplier={0} tabular>
          {amount}
        </AppText>
      </View>
      {detail ? <AppText variant="bodySm" tone="muted" align={align} tabular>{detail}</AppText> : null}
    </View>
  )
}

/** Keep both values at the same scale and allow a full line each before either wraps. */
export function MoneyPair({ first, second, plain = false }: { first: Figure; second: Figure; plain?: boolean }) {
  const styles = useStyles()
  const { size, space } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const inset = plain ? (width < 360 ? space.m : size.screenPadding) : size.screenPadding + space.m
  const column = (width - 2 * (inset + space.sm) - 1) / 2
  const longest = Math.max(first.amount.length, second.amount.length)
  const stacked = Math.max(112, longest * 12) * fontScale > column
  const figure = ({ label, amount }: Figure) => (
    <View
      accessible
      accessibilityLabel={`${label}, ${amount}`}
      style={[styles.value, !stacked && styles.column]}
    >
      <AppText variant="label" tone={plain ? 'muted' : 'ctaTint'}>{label}</AppText>
      <AppText variant="subtitle" tone={plain ? 'default' : 'ctaTint'} tabular>{amount}</AppText>
    </View>
  )
  return (
    <View style={[plain ? styles.plain : styles.pair, !stacked && styles.row]}>
      {figure(first)}
      <View style={[stacked ? styles.horizontalRule : styles.verticalRule, plain && styles.plainRule]} />
      {figure(second)}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  value: { gap: t.space.xs },
  pair: { padding: t.space.m, gap: t.space.sm, borderRadius: t.radius.card, backgroundColor: t.colors.ctaTint },
  plain: { paddingVertical: t.space.sm, gap: t.space.sm, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  plainRule: { backgroundColor: t.colors.hairline, opacity: 1 },
  row: { flexDirection: 'row' },
  column: { flex: 1 },
  verticalRule: { width: 1, backgroundColor: t.colors.ctaTintText, opacity: 0.18 },
  horizontalRule: { height: 1, backgroundColor: t.colors.ctaTintText, opacity: 0.18 },
}))
