import React from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

export const presets = [
  { label: 'Labour 1hr', price: 9500 },
  { label: 'Tap washer', price: 800 },
  { label: 'Pipe fitting', price: 2200 },
  { label: 'Call-out Fee', price: 6500 },
] as const

type Preset = (typeof presets)[number]

function PresetButton({ label, price, onPress }: Pick<Preset, 'label' | 'price'> & { onPress: () => void }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const amount = formatAUD(price).replace(/\.00$/, '')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Add ${label}, ${amount}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Icon name="plus" size={18} color={colors.accentText} />
      <View style={styles.copy}>
        <AppText variant="label" weight="600" tone="accent">
          {label}
        </AppText>
        <AppText variant="label" tone="accent">
          {amount}
        </AppText>
      </View>
    </Pressable>
  )
}

export function InvoicePresets({ onAdd }: { onAdd: (description: string, priceCents: number) => void }) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width < 360 * fontScale
  return (
    <View style={styles.grid}>
      <AppText variant="navTitle" accessibilityRole="header">
        Materials & Presets
      </AppText>
      <View style={styles.row}>
        {presets.map(({ label, price }) => (
          <View key={label} style={stacked ? styles.full : styles.half}>
            <PresetButton label={label} price={price} onPress={() => onAdd(label, price)} />
          </View>
        ))}
      </View>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  grid: { gap: t.space.s },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: t.space.s },
  full: { width: '100%' },
  half: { width: '49%' },
  tile: {
    borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.control, paddingHorizontal: t.space.s,
    flexGrow: 1,
    flexBasis: 'auto',
    flexShrink: 1,
    paddingVertical: t.space.s,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
  },
  copy: { flex: 1 },
  pressed: { opacity: 0.7 },
}))
