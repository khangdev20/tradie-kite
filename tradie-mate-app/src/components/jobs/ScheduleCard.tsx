import React from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import type { ListedJob } from '../../services/jobListRead'
import { formatClock, formatDuration } from '../../utils/when'
import { jobStatusDisplay } from '../../utils/jobStatus'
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
  job: ListedJob
  hint?: string | null
  unsynced?: boolean
  onPress: () => void
  children?: React.ReactNode
}

/** One reading order across Today, the Jobs list and a selected calendar day. */
export function ScheduleCard({ job, hint, unsynced, onPress, children }: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { fontScale } = useWindowDimensions()
  const active = ACTIVE_STATUSES.has(job.status)
  const urgent = job.urgency === 'EMERGENCY'
  const status = jobStatusDisplay(job.status)
  const time = job.scheduledAt ? formatClock(new Date(job.scheduledAt)) : 'Unscheduled'
  const duration =
    job.estimatedDurationMin && job.estimatedDurationMin > 0 ? formatDuration(job.estimatedDurationMin) : null
  const subtitle = jobSubtitle(job) || job.address?.trim()
  const spoken = [
    job.title,
    time,
    duration,
    hint,
    urgent && 'Emergency',
    subtitle,
    status.label,
    unsynced && 'waiting to sync',
  ]
    .filter(Boolean)
    .join(', ')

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
          <JobStatusPill status={job.status} />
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
        {hint || urgent || unsynced ? (
          <View style={styles.tags}>
            {hint ? (
              <AppText variant="caption" weight="600" style={styles.next}>
                {hint}
              </AppText>
            ) : null}
            {urgent ? (
              <AppText variant="caption" weight="600" tone="danger">
                Emergency
              </AppText>
            ) : null}
            {unsynced ? (
              <AppText variant="caption" weight="600" tone="warning">
                Waiting to sync
              </AppText>
            ) : null}
          </View>
        ) : null}
      </Pressable>
      {children}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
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
