import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { AppText, Card, makeStyles, useTheme } from '@tradiemate/ui-native'
import { RoofFrame } from './RoofFrame'

type Props = { label: string; amount: string; detail?: string }

export function MoneyTotal({ label, amount, detail }: Props) {
  const styles = useStyles()
  const { colors, scheme, size } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const available = width - 2 * size.screenPadding - 32
  const estimatedWidth = amount.length * 23 * fontScale
  const showFrame = fontScale <= 1.2 && available - Math.max(estimatedWidth, label.length * 7 * fontScale) >= 108
  return (
    <Card style={styles.hero}>
      <View style={styles.row}>
        <View style={styles.value} accessible accessibilityLabel={[label, amount].join(', ')}>
          <AppText variant="label" weight="500" style={styles.ink}>
            {label}
          </AppText>
          <AppText variant={estimatedWidth > available ? 'title' : 'hero'} style={styles.ink} tabular>
            {amount}
          </AppText>
        </View>
        {showFrame ? <RoofFrame ink={scheme === 'dark' ? colors.text : colors.onInverse} /> : null}
      </View>
      {detail ? (
        <AppText variant="bodySm" style={styles.ink} tabular>
          {detail}
        </AppText>
      ) : null}
    </Card>
  )
}

const useStyles = makeStyles((t) => ({
  hero: {
    padding: t.space.m,
    gap: t.space.s,
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
  },
  ink: { color: t.scheme === 'dark' ? t.colors.text : t.colors.onInverse },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, minHeight: 80 },
  value: { flexShrink: 1, gap: t.space.xs },
}))
