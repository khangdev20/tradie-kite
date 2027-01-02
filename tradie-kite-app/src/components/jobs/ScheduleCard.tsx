import { useAppTranslation } from '../../i18n'
import React from 'react'
import { format } from 'date-fns'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, makeStyles, useTheme } from '@tradiemate/ui-native'
import type { ListedJob } from '../../services/jobListRead'
import { visitClock, wallDate, zoneNote } from '../../utils/appointmentTime'
import { formatDuration } from '../../utils/when'
import { jobStatusDisplay, needsAppointment, needsResponse } from '../../utils/jobStatus'
import { STOP_SIZE, StopNumber } from './StopNumber'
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
  agenda?: boolean | 'jobs'
  stop?: number
  connectedAbove?: boolean
  connectedBelow?: boolean
  confirmedInHeading?: boolean
  preview?: boolean
  job: ListedJob
  hint?: string | null
  unsynced?: boolean
  onPress: () => void
  children?: React.ReactNode
}

/** One reading order across Today, the Jobs list and a selected calendar day. */
export function ScheduleCard({
  agenda = false, stop, connectedAbove, connectedBelow, confirmedInHeading,
  preview, job, hint, unsynced, onPress, children,
}: Props) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const { width, fontScale } = useWindowDimensions()
  const active = ACTIVE_STATUSES.has(job.status)
  const inJobs = agenda === 'jobs'
  const urgent = job.urgency === 'EMERGENCY'
  const displayStatus = needsResponse(job) ? 'CUSTOMER_REQUEST' : needsAppointment(job) ? 'UNSCHEDULED' : job.status
  const status = jobStatusDisplay(displayStatus, t)
  const appointment = job.scheduledAt ? new Date(job.scheduledAt) : null
  const time = appointment ? visitClock(appointment, job.appointmentTimeZone, language) : t('jobs.unscheduled')
  const zone = appointment && zoneNote(job.appointmentTimeZone, t('appointment.unconfirmed'))
  const duration =
    job.estimatedDurationMin && job.estimatedDurationMin > 0 ? formatDuration(job.estimatedDurationMin, language) : null
  const subtitle = jobSubtitle(job) || job.address?.trim()
  const spoken = [
    stop && t('jobs.stopNumber', { number: stop }),
    job.title,
    inJobs && appointment && format(wallDate(appointment, job.appointmentTimeZone), language === 'zh-Hans' ? 'yyyy年M月d日' : 'd MMM yyyy'),
    time,
    zone,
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
        <AppText variant="caption" weight="600" tone="accent" style={!inJobs && styles.next}>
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
    const stacked = width < 360 || fontScale > 1.15 || (!inJobs && !appointment)
    const timeWidth = Math.ceil((!appointment ? 106 : language === 'zh-Hans' ? 92 : 80) * fontScale)
    const showStatus = !(inJobs && confirmedInHeading) && (!preview || displayStatus !== 'UPCOMING')
    const highlighted = inJobs && (active || !!children)
    const request = inJobs && displayStatus === 'CUSTOMER_REQUEST'
    const linkAbove = inJobs && !stacked && connectedAbove && !highlighted
    const linkBelow = inJobs && !stacked && connectedBelow && !highlighted
    return (
      <View key={fontScale} style={[styles.agendaRow, linkBelow && styles.joinedRow, highlighted && styles.featured, request && styles.request]}>
        {(linkAbove || linkBelow) && (
          <View pointerEvents="none" style={[
            styles.stopLine,
            !linkAbove && styles.startLine,
            linkBelow ? styles.extendLine : styles.endLine,
          ]} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPress={onPress}
          style={({ pressed }) => [
            styles.agendaBody,
            !stacked && styles.columns,
            !stacked && styles.topAligned,
            focused && styles.focus,
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.identity, !stacked && styles.place, styles.topAligned]}>
            {stop ? <StopNumber number={stop} current={active} muted={inJobs && !active && !hint} /> : null}
            <View style={styles.place}>
              <AppText variant="body" weight="600">{job.title}</AppText>
              {subtitle ? <AppText variant="label" tone="muted">{subtitle}</AppText> : null}
              {zone ? <AppText variant="caption" tone="muted">{zone}</AppText> : null}
              {showStatus || flags ? (
                <View style={styles.tags}>
                  {showStatus ? (
                    <AppText variant="caption" style={[styles.badge, active && styles.liveBadge]} tone={active ? 'accent' : 'muted'} weight="600">{status.label}</AppText>
                  ) : null}
                  {flags}
                </View>
              ) : null}
            </View>
          </View>
          <View style={stacked ? styles.time : [styles.timeColumn, { width: timeWidth }]}>
            <AppText variant="bodySm" weight="600" tabular style={(active || !!hint || !!preview) && styles.activeTime}>{time}</AppText>
            {preview && displayStatus === 'UPCOMING' ? <AppText variant="caption" style={styles.badge} tone="muted">{status.label}</AppText> : null}
            {duration && !preview ? <AppText variant="caption" tone="muted">{duration}</AppText> : null}
          </View>
        </Pressable>
        {children ? <View style={!stacked && stop && !highlighted ? styles.indent : undefined}>{children}</View> : null}
        {linkBelow && <View style={[styles.indent, styles.joinedDivider]} />}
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
        {zone ? <AppText variant="caption" tone="muted">{zone}</AppText> : null}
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
  featured: {
    borderWidth: 1, borderRadius: t.radius.card, borderColor: t.colors.hairline,
    paddingHorizontal: t.space.sm, marginVertical: t.space.s, backgroundColor: t.colors.surface,
  },
  request: {
    backgroundColor: t.colors.ctaTint, borderRadius: t.radius.card, paddingHorizontal: t.space.sm,
    marginVertical: t.space.s, borderBottomWidth: 0,
  },
  badge: {
    backgroundColor: t.colors.fill, paddingVertical: t.space.xxs, paddingHorizontal: t.space.s,
    overflow: 'hidden', borderRadius: t.radius.pill, flexShrink: 1,
  },
  liveBadge: { backgroundColor: t.colors.ctaTint },
  agendaRow: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline, paddingBottom: t.space.sm },
  joinedRow: { borderBottomWidth: 0, paddingBottom: 0 },
  joinedDivider: { marginTop: t.space.sm, height: 1, backgroundColor: t.colors.hairline },
  stopLine: {
    position: 'absolute', top: 0, left: (STOP_SIZE - 1) / 2, width: 1,
    backgroundColor: t.colors.hairlineOnFill,
  },
  startLine: { top: t.space.sm + STOP_SIZE / 2 },
  extendLine: { bottom: 0 },
  endLine: { height: t.space.sm + STOP_SIZE / 2 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  topAligned: { alignItems: 'flex-start' },
  indent: { marginLeft: STOP_SIZE + t.space.sm },
  agendaBody: { paddingTop: t.space.sm, gap: t.space.xs, minHeight: 48 },
  columns: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  focus: { outlineWidth: 2, outlineColor: t.colors.text, outlineOffset: 2 },
  timeColumn: { alignItems: 'flex-end', gap: t.space.xxs },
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
