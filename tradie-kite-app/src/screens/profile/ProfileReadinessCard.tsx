import { useAppTranslation } from '../../i18n'
import React from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { AppText, BRAND_01A, Icon, makeStyles, Skeleton, useTheme } from '@tradiemate/ui-native'
import type { ReadinessItem } from '../../utils/readiness'

interface Props {
  loading: boolean
  items: ReadinessItem[]
  completeData: boolean
  trade: string
  onPress: () => void
}

function ProgressRing({ ready, total, color, ink }: { ready: number; total: number; color: string; ink: string }) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const segment = (2 * Math.PI * 39) / total
  return (
    <View style={styles.ring} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={88} height={88} style={StyleSheet.absoluteFill}>
        {Array.from({ length: total }, (_, i) => (
          <Circle
            key={i}
            cx={44}
            cy={44}
            r={39}
            fill="none"
            stroke={color}
            strokeOpacity={i < ready ? 1 : 0.3}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={[segment - 11, 246]}
            rotation={-82 + (i * 360) / total}
            origin="44,44"
          />
        ))}
      </Svg>
      <AppText variant="stat" weight="600" style={{ color: ink }}>
        {ready}/{total}
      </AppText>
      <AppText variant="caption" weight="500" style={{ color }}>
        {t('ready.ready')}
      </AppText>
    </View>
  )
}

export function ProfileReadinessCard({ loading, items, completeData, trade, onPress }: Props) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors, themeId, scheme } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const forest = themeId === 'forest' && scheme === 'light'
  const ink = colors.onAccent
  const mint = forest ? '#A3E2BC' : ink
  const expired = items.find((item) => item.state === 'danger')
  const next = expired ?? (completeData ? items.find((item) => item.state !== 'positive') : undefined)
  const total = completeData ? items.length : 0
  const ready = items.filter((item) => item.state === 'positive').length
  const progress = total ? t('ready.progress', { ready, total }) : ''
  const title = next
    ? t(`ready.${next.key.replace(/^doc-/, '')}`, { defaultValue: next.name })
    : t(total ? 'ready.all' : 'ready.check')
  const caption = expired ? t('ready.expired')
    : next?.warning ? t(`ready.${next.warning.key}`, { count: next.warning.count })
    : next?.state === 'warning' ? next.status
    : t(next ? 'ready.step' : 'ready.title')
  const showRing = total > 0 && total <= 12 && fontScale <= 1.15 && width >= 340
  const label = [trade, progress, next ? caption + ', ' + title : total ? '' : title].filter(Boolean).join('. ')

  if (loading)
    return (
      <View
        testID="readiness-skeleton"
        accessible
        accessibilityLabel={t('ready.checking')}
        accessibilityState={{ busy: true }}
        style={[styles.card, styles.loading]}
      >
        <Skeleton width="32%" height={14} radius={5} onFill />
        <Skeleton width="68%" height={26} radius={6} onFill />
        <Skeleton width="46%" height={14} radius={5} onFill />
      </View>
    )

  return (
    <Pressable
      testID="readiness-card"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('ready.open')}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.summary}>
        <View style={styles.line}>
          <Svg width={21} height={12} accessible={false}>
            <Path d="M1 12 5 1h3L4 12Zm6 0L11 1h3l-4 11Zm6 0L17 1h3l-4 11Z" fill={forest ? BRAND_01A.gold : ink} />
          </Svg>
          <AppText
            variant="label"
            weight="600"
            style={[styles.caption, { color: forest && expired ? BRAND_01A.gold : mint }]}
          >
            {caption}
          </AppText>
        </View>
        <AppText variant="title" tone="onAccent" style={styles.title}>
          {title}
        </AppText>
        {progress && !showRing ? (
          <AppText variant="label" tone="onAccent">
            {progress}
          </AppText>
        ) : null}
        <View style={[styles.line, styles.link]}>
          <AppText variant="bodySm" weight="600" tone="onAccent" style={styles.caption}>
            {t('ready.view')}
          </AppText>
          <Icon name="arrowRight" size={18} color={ink} />
        </View>
      </View>
      {showRing && <ProgressRing ready={ready} total={total} color={mint} ink={ink} />}
    </Pressable>
  )
}

const useStyles = makeStyles((t) => ({
  card: {
    backgroundColor: t.themeId === 'forest' && t.scheme === 'light' ? '#133F33' : t.colors.accent,
    minHeight: 128,
    borderRadius: 20,
    paddingHorizontal: t.space.ml,
    paddingVertical: t.space.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
  },
  loading: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    backgroundColor: t.colors.fill,
  },
  summary: { flex: 1, gap: t.space.xs },
  line: { flexDirection: 'row', gap: t.space.s, alignItems: 'center' },
  caption: { flexShrink: 1 },
  title: { fontSize: 26, lineHeight: 32 },
  link: { marginTop: t.space.s },
  ring: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
}))
