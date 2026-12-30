import React, { useMemo, useState } from 'react'
import { AccessibilityInfo, Pressable, StyleSheet, View, useWindowDimensions, type PressableProps, type ViewStyle } from 'react-native'
import Svg, { Line } from 'react-native-svg'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import { formatAUD } from '../../utils/gst'
import { earningsSeries, type EarningsBar, type EarningsPeriod, type EarningsPoint } from './earningsSeries'

type Props = { period: EarningsPeriod; points: EarningsPoint[]; sydneyDay: string }
const PLOT_HEIGHT = 134
const readout = (bar: EarningsBar) => `${bar.description} · ${formatAUD(bar.amount)}`

function Control({ style, ...props }: Omit<PressableProps, 'style'> & { style: ViewStyle }) {
  const styles = useStyles()
  const [focused, setFocused] = useState(false)
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, focused && styles.focus, pressed && styles.pressed]}
    />
  )
}

export function EarningsChart({ period, points, sydneyDay }: Props) {
  const styles = useStyles()
  const { colors, size } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const [plotWidth, setPlotWidth] = useState(width - 2 * size.screenPadding)
  const [range, setRange] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const series = useMemo(() => earningsSeries(period, points, sydneyDay), [period, points, sydneyDay])
  const group = range === null ? undefined : series.bars[range]
  const bars = group?.days ?? series.bars
  const active = selected === null ? undefined : bars[selected]
  const peak = Math.max(0, ...bars.map(bar => bar.amount))
  const slotWidth = plotWidth / bars.length
  const dense = slotWidth < size.touch
  const overview = period === 'month' && !group
  const selection = active ?? group
  const title = selection ? readout(selection) : series.title

  function step(direction: number) {
    const index = selected ?? (direction > 0 ? -1 : 0)
    const next = (index + direction + bars.length) % bars.length
    setSelected(next)
    AccessibilityInfo.announceForAccessibility(readout(bars[next]))
  }

  function inspect(index: number) {
    if (overview) {
      setRange(index)
      setSelected(null)
      AccessibilityInfo.announceForAccessibility(`${readout(bars[index])}, daily earnings`)
    } else {
      setSelected(selected === index ? null : index)
    }
  }

  function renderBar(bar: EarningsBar, index: number) {
    const chosen = selected === index
    const compact = slotWidth / fontScale < 29
    const label = compact && period === 'year' ? bar.label[0] : bar.label
    const content = (
      <>
        <View style={styles.column}>
          {bar.amount > 0 && (
            <View
              testID="earnings-bar"
              style={[styles.bar, chosen && styles.chosen, { height: PLOT_HEIGHT * bar.amount / peak }]}
            />
          )}
        </View>
        <View style={styles.tick}>
          <AppText
            style={overview ? styles.rangeText : styles.tickText}
            variant="caption"
            align="center"
            numberOfLines={1}
            adjustsFontSizeToFit
            tone={chosen ? 'default' : 'muted'}
            weight={chosen ? '600' : '400'}
            maxFontSizeMultiplier={overview ? Math.max(1, Math.min(1.5, slotWidth / 46)) : 1.5}
          >
            {label}
          </AppText>
          {bar.weekday && (
            <AppText style={styles.tickText} align="center" variant="caption" tone={chosen ? 'default' : 'muted'} maxFontSizeMultiplier={1.5}>
              {compact ? bar.weekday[0] : bar.weekday}
            </AppText>
          )}
          {chosen && <View style={styles.marker} />}
        </View>
      </>
    )
    if (dense) return <View key={index} style={styles.slot}>{content}</View>
    return (
      <Control
        key={index}
        style={styles.slot}
        accessibilityLabel={`${bar.description}, ${formatAUD(bar.amount)}`}
        accessibilityHint={overview ? 'Show daily earnings for this range' : undefined}
        accessibilityState={{ selected: chosen }}
        onPress={() => inspect(index)}
      >
        {content}
      </Control>
    )
  }

  return (
    <View style={styles.chart}>
      <View style={styles.scale}>
        <AppText
          style={styles.scaleLabel} tabular align="right"
          variant="caption"
          tone="muted"
          accessibilityLabel={peak > 0 ? `Peak ${formatAUD(peak)}` : undefined}
        >
          {peak > 0 ? formatAUD(peak) : group ? 'No paid invoices in this range' : 'No paid invoices in this period'}
        </AppText>
        {group && (
          <Control
            style={styles.back}
            accessibilityLabel="Back to full month"
            onPress={() => {
              setSelected(null)
              setRange(null)
              AccessibilityInfo.announceForAccessibility(series.title)
            }}
          >
            <Icon name="arrowLeft" color={colors.accentText} size={16} />
            <AppText style={styles.backLabel} variant="label" tone="accent" weight="600">All month</AppText>
          </Control>
        )}
      </View>
      <View onLayout={event => setPlotWidth(event.nativeEvent.layout.width)}>
        {peak > 0 && (
          <Svg style={styles.guide} width="100%" height={2} accessible={false}>
            <Line x1="0" x2="100%" y1="1" y2="1" stroke={colors.textMuted} strokeDasharray="5 5" />
          </Svg>
        )}
        <View style={styles.baseline} testID="earnings-chart-baseline" />
        <View
          style={styles.row}
          accessibilityElementsHidden={dense}
          importantForAccessibility={dense ? 'no-hide-descendants' : 'auto'}
        >
          {bars.map(renderBar)}
        </View>
        {/* A single adjustable control avoids a row of tiny touch targets on narrow axes. */}
        {dense && (
          <Control
            style={styles.overlay}
            accessibilityRole="adjustable"
            accessibilityLabel="Earnings chart"
            accessibilityValue={{ text: title }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
            onPress={({ nativeEvent }) => inspect(Math.min(bars.length - 1, Math.max(0, Math.floor(nativeEvent.locationX / slotWidth))))}
          />
        )}
      </View>
      <View style={styles.header}>
        {bars.length > 1 && (
          <Control style={styles.arrow} accessibilityLabel="Previous bar" onPress={() => step(-1)}>
            <Icon name="chevronLeft" size={19} color={colors.ctaTintText} />
          </Control>
        )}
        <AppText style={styles.title} variant="bodyStrong" tabular tone="ctaTint" align="center">{title}</AppText>
        {bars.length > 1 && (
          <Control style={styles.arrow} accessibilityLabel="Next bar" onPress={() => step(1)}>
            <Icon name="chevronRight" size={19} color={colors.ctaTintText} />
          </Control>
        )}
      </View>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  chart: { paddingBottom: t.space.s },
  header: {
    flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: t.space.s,
    backgroundColor: t.colors.ctaTint, borderRadius: t.radius.control,
  },
  arrow: { height: 48, width: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  scale: { flexDirection: 'row', alignItems: 'center', marginBottom: t.space.xs },
  scaleLabel: { flex: 1 },
  back: { flexDirection: 'row', gap: t.space.xs, minHeight: 48, alignItems: 'center', maxWidth: '54%' },
  backLabel: { flexShrink: 1 },
  row: { flexDirection: 'row' },
  guide: { position: 'absolute', top: -1 },
  baseline: { position: 'absolute', top: PLOT_HEIGHT, width: '100%', height: 1, backgroundColor: t.colors.hairline },
  slot: { flex: 1, alignItems: 'center' },
  column: { height: PLOT_HEIGHT, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: {
    width: '60%', maxWidth: 52, backgroundColor: t.colors.chartBarActive,
    borderTopLeftRadius: t.space.xs, borderTopRightRadius: t.space.xs,
  },
  chosen: { backgroundColor: t.colors.text },
  tick: { marginTop: t.space.s, alignItems: 'center', width: '100%', paddingBottom: t.space.xs },
  tickText: { width: '100%' },
  rangeText: { width: '84%' },
  marker: { position: 'absolute', bottom: 0, width: '55%', maxWidth: 34, height: 2, backgroundColor: t.colors.text },
  overlay: StyleSheet.absoluteFill,
  pressed: { opacity: 0.7 },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
}))
