import { useAppTranslation } from '../../i18n'
import React from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import type { ListedJob } from '../../services/jobListRead'
import { formatClock, formatDuration } from '../../utils/when'
import { jobStatusDisplay, needsAppointment } from '../../utils/jobStatus'
import { JobStatusPill } from './JobStatusPill'

export const ACTIVE_STATUSES = new Set(['COMMUTING', 'ARRIVED', 'IN_PROGRESS'])

const STATE_AND_POSTCODE = /(^|\s+)(QLD|NSW|VIC|SA|WA|TAS|NT|ACT)\b.*$/i
const TRAILING_POSTCODE = /\s*\d{4}$/

/**
 * Suburb for a job row: the API's `suburb` when set, otherwise the part of the address
 * after the street ("14 Cleveland St, Paddington QLD 4064" → "Paddington").
 */
export function jobSuburb(job: { suburb?: string | null; address?: string | null }): string | null {
  if (job.suburb?.trim()) return job.suburb.trim()
  const parts = (job.address ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  // Without a comma we cannot tell the street from the suburb.
  for (let i = parts.length - 1; i >= 1; i--) {
    if (/^australia$/i.test(parts[i])) continue
    const place = parts[i].replace(STATE_AND_POSTCODE, '').replace(TRAILING_POSTCODE, '').trim()
    if (place) return place
  }
  return null
}

/** Jobs.dc.html / Main.dc.html row subtitle: "Paddington · Sarah K.". */
export function jobSubtitle(job: {
  suburb?: string | null
  address?: string | null
  customerName?: string | null
}): string {
  return [jobSuburb(job), job.customerName].filter(Boolean).join(' · ')
}

type Props = {
  agenda?: boolean
  job: ListedJob
  hint?: string | null
  unsynced?: boolean
  onPress: () => void
  children?: React.ReactNode
}

/** One reading order across Today, the Jobs list and a selected calendar day. */
export function ScheduleCard({ agenda = false, job, hint, unsynced, onPress, children }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const { width, fontScale } = useWindowDimensions()
  const active = ACTIVE_STATUSES.has(job.status)
  const urgent = job.urgency === 'EMERGENCY'
  const displayStatus = needsAppointment(job) ? 'UNSCHEDULED' : job.status
  const status = jobStatusDisplay(displayStatus, t)
  const time = job.scheduledAt ? formatClock(new Date(job.scheduledAt), language) : t('jobs.unscheduled')
  const duration =
    job.estimatedDurationMin && job.estimatedDurationMin > 0 ? formatDuration(job.estimatedDurationMin, language) : null
  const subtitle = jobSubtitle(job) || job.address?.trim()
  const spoken = [
    job.title,
    time,
    duration,
    hint,
    urgent && t('jobs.emergency'),
    subtitle,
    status.label,
    unsynced && t('jobs.waiting'),
  ]
    .filter(Boolean)
    .join(', ')

  const [focused, setFocused] = React.useState(false)
  const flags = hint || urgent || unsynced ? (
    <>
      {hint ? (
        <AppText variant="caption" weight="600" style={styles.next}>
          {hint}
        </AppText>
      ) : null}
      {urgent ? (
        <AppText variant="caption" weight="600" tone="danger">
          {t('jobs.emergency')}
        </AppText>
      ) : null}
      {unsynced ? (
        <AppText variant="caption" weight="600" tone="warning">
          {t('jobs.sync')}
        </AppText>
      ) : null}
    </>
  ) : null

  if (agenda) {
    const stacked = width < 360 || fontScale > 1.15 || !job.scheduledAt
    const timeWidth = Math.ceil((language === 'zh-Hans' ? 92 : 80) * fontScale)
    return (
      <View key={fontScale} style={styles.agendaRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPress={onPress}
          style={({ pressed }) => [
            styles.agendaBody,
            !stacked && styles.columns,
            focused && styles.focus,
            pressed && styles.pressed,
          ]}
        >
          <View style={stacked ? styles.time : [styles.timeColumn, { width: timeWidth }]}>
            <AppText variant="bodySm" weight="600" tabular style={active && styles.activeTime}>{time}</AppText>
            {duration ? <AppText variant="caption" tone="muted">{duration}</AppText> : null}
          </View>
          <View style={[styles.description, !stacked && styles.place]}>
            <AppText variant="body" weight="600">{job.title}</AppText>
            {subtitle ? <AppText variant="label" tone="muted">{subtitle}</AppText> : null}
            <View style={styles.tags}>
              <JobStatusPill status={displayStatus} compact />
              {flags}
            </View>
          </View>
        </Pressable>
        {children ? <View style={!stacked && { marginLeft: timeWidth + styles.columns.gap }}>{children}</View> : null}
      </View>
    )
  }

  return (
    // Re-measure the native text layout when Dynamic Type changes while the list is mounted.
    <View key={fontScale} style={[styles.card, active && styles.active]}>
      {urgent ? <View style={styles.urgent} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={styles.meta}>
          <View style={styles.time}>
            <Icon name="clock" size={15} color={active ? colors.ctaTintText : colors.textMuted} />
            <AppText variant="bodyStrong" tabular>
              {time}
            </AppText>
            {duration ? (
              <AppText variant="caption" tone="muted">
                {'· ' + duration}
              </AppText>
            ) : null}
          </View>
          <JobStatusPill status={displayStatus} />
        </View>
        <AppText variant="navTitle" accessibilityRole="header">
          {job.title}
        </AppText>
        <View style={styles.location}>
          {subtitle ? <Icon name="mapPin" size={15} color={colors.textMuted} /> : null}
          <AppText style={styles.place} variant="label" tone="muted">
            {subtitle}
          </AppText>
          <Icon name="chevronRight" size={16} color={colors.textSubtle} />
        </View>
        {flags ? <View style={styles.tags}>{flags}</View> : null}
      </Pressable>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  agendaRow: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline, paddingBottom: t.space.sm },
  agendaBody: { paddingTop: t.space.m, gap: t.space.xs, minHeight: 48 },
  columns: { flexDirection: 'row', gap: t.space.sm },
  focus: { outlineWidth: 2, outlineColor: t.colors.text, outlineOffset: 2 },
  timeColumn: { gap: t.space.xs },
  activeTime: { color: t.colors.accentText },
  description: { gap: t.space.xs },
  card: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  active: { backgroundColor: t.colors.ctaTint, borderColor: t.colors.ctaTint },
  urgent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: t.colors.dangerDot },
  body: { paddingHorizontal: t.space.m, paddingVertical: t.space.sm, gap: t.space.xs },
  pressed: { opacity: 0.72 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.space.xs,
    marginBottom: t.space.xs,
  },
  time: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  place: { flex: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.s, marginTop: t.space.xs },
  next: {
    color: t.colors.ctaTintText,
    backgroundColor: t.colors.ctaTint,
    paddingHorizontal: t.space.s,
    paddingVertical: t.space.xxs,
    borderRadius: t.radius.segment,
    overflow: 'hidden',
  },
}))
