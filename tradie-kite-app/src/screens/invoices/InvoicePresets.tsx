import React from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import Svg, { Circle, G, Path } from 'react-native-svg'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'

export const presets = [
  { label: 'Labour 1hr', price: 9500, icon: 'wrench' },
  { label: 'Tap washer', price: 800, icon: 'washer' },
  { label: 'Pipe fitting', price: 2200, icon: 'pipe' },
  { label: 'Call-out Fee', price: 6500, icon: 'truck' },
] as const

type Preset = (typeof presets)[number]

export function ItemIcon({ description }: { description: string }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const icon = presets.find((preset) => preset.label === description)?.icon
  return (
    <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.tint} />
      {icon ? (
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <G
            fill="none"
            stroke={colors.ctaTintText}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {icon === 'washer' ? (
              <>
                <Circle cx={12} cy={12} r={9} />
                <Circle cx={12} cy={12} r={5} />
              </>
            ) : null}
            {icon === 'wrench' ? (
              <Path d="M14 13a6 6 0 0 0 7-7l-4 4-3-3 4-4a6 6 0 0 0-8 7L3 17a2.8 2.8 0 0 0 4 4z" />
            ) : null}
            {icon === 'pipe' ? (
              <Path d="M12 6v5a2 2 0 0 1-2 2H6v6h4a8 8 0 0 0 8-8V6M10 3h10v3H10zM3 11h3v10H3z" />
            ) : null}
            {icon === 'truck' ? (
              <>
                <Path d="M4 17H2V5h12v12H8m6-9h4l4 6v3h-2m-6 0h2" />
                <Circle cx={6} cy={18} r={2} />
                <Circle cx={18} cy={18} r={2} />
              </>
            ) : null}
          </G>
        </Svg>
      ) : (
        <Icon name="receipt" size={21} color={colors.ctaTintText} />
      )}
    </View>
  )
}

function PresetButton({ label, price, onPress }: Pick<Preset, 'label' | 'price'> & { onPress: () => void }) {
  const styles = useStyles()
  const amount = formatAUD(price).replace(/\.00$/, '')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Add ${label}, ${amount}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <ItemIcon description={label} />
      <View style={styles.copy}>
        <AppText variant="label" weight="600" tone="ctaTint">
          {label}
        </AppText>
        <AppText variant="label" tone="ctaTint">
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
  tint: { position: 'absolute', width: 36, height: 36, backgroundColor: t.colors.ctaTintText, opacity: 0.07 },
  tile: {
    flexGrow: 1,
    flexBasis: 'auto',
    flexShrink: 1,
    paddingVertical: t.space.s,
    paddingHorizontal: t.space.sm,
    minHeight: 56,
    backgroundColor: t.colors.ctaTint,
    borderRadius: t.radius.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: t.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.ctaTint,
    overflow: 'hidden',
  },
  copy: { flex: 1 },
  pressed: { opacity: 0.7 },
}))
