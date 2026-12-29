import { useAppTranslation } from '../../i18n'
import React from 'react'
import { View } from 'react-native'
import { AppText, BRAND_01A, darkPalette, makeStyles, useTheme } from '@tradiemate/ui-native'
import { jobStatusDisplay } from '../../utils/jobStatus'

// ADR-0092. These pairs belong to schedule cards only. Other status labels keep their existing tones.
type Pair = readonly [background: string, text: string]

const tones = {
  confirmed: { light: ['#E1EEFC', '#20548B'], dark: ['#1B354F', '#A8D5FF'] },
  travel: { light: ['#FFEDBA', '#754600'], dark: ['#493819', BRAND_01A.gold] },
  arrived: { light: ['#D2F1EF', '#005F61'], dark: ['#103E3F', '#84E0DB'] },
  working: { light: [BRAND_01A.forest, '#FFFFFF'], dark: [BRAND_01A.forest, '#FFFFFF'] },
  done: { light: ['#DCF2E1', '#235B35'], dark: ['#203D2B', '#A1DFB3'] },
  invoiced: { light: ['#EEE8FD', '#5D3991'], dark: ['#392B50', '#D7BDFF'] },
  cancelled: { light: ['#FCE5E5', '#992B2A'], dark: ['#502527', '#FFBABA'] },
  neutral: { light: ['#ECEEED', '#46524F'], dark: ['#333A38', '#D2D9D6'] },
} as const satisfies Record<string, Record<'light' | 'dark', Pair>>

const byStatus = new Map<string, keyof typeof tones>([
  ['UPCOMING', 'confirmed'],
  ['PENDING', 'confirmed'],
  ['COMMUTING', 'travel'],
  ['ARRIVED', 'arrived'],
  ['IN_PROGRESS', 'working'],
  ['COMPLETED', 'done'],
  ['INVOICED', 'invoiced'],
  ['CANCELLED', 'cancelled'],
])

export function jobPillColors(status: string, scheme: 'light' | 'dark') {
  const tone = byStatus.get(status.toUpperCase()) ?? 'neutral'
  const [backgroundColor, color] = tones[tone][scheme]
  return { backgroundColor, color, dot: tone === 'working' ? darkPalette.positiveDot : color }
}

export function JobStatusPill({ status, compact = false }: { status: string; compact?: boolean }) {
  const { t } = useAppTranslation()
  const { scheme } = useTheme()
  const styles = useStyles()
  const { label, emphasis } = jobStatusDisplay(status, t)
  if (!label) return null
  const { backgroundColor, color, dot } = jobPillColors(status, scheme)
  const quiet = compact && emphasis === 'quiet'
  const fill = quiet ? (scheme === 'dark' ? '#192630' : '#EDF4FB') : backgroundColor
  return (
    <View style={[styles.pill, compact && styles.compact, { backgroundColor: fill }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <AppText variant="caption" weight={quiet ? '500' : '600'} style={[styles.label, { color }]}>{label}</AppText>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: t.space.xs,
    borderRadius: t.radius.pill,
    gap: 6,
  },
  compact: { paddingHorizontal: t.space.s, paddingVertical: t.space.xxs, gap: t.space.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { flexShrink: 1 },
}))
