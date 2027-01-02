import React, { useRef, useState } from 'react'
import { Alert, View, useWindowDimensions } from 'react-native'
import { AppText, Button, makeStyles } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'
import { snapshotOwner } from '../../offline/snapshots'
import api from '../../services/apiService'
import { TokenStorage } from '../../services/tokenStorage'
import { useAuthStore } from '../../store/auth.store'
import { needsAppointment } from '../../utils/jobStatus'
import { appointmentLabel, wallDate } from '../../utils/appointmentTime'
import { useAppointment } from './AppointmentZone'
import { JobSchedule, type useJobFormScroll } from './JobForm'

type Appointment = {
  id: string
  status: string
  scheduledAt: string
  appointmentTimeZone?: string | null
  estimatedDurationMin?: number | null
  version?: number
}

type Props = {
  job: Appointment
  form: ReturnType<typeof useJobFormScroll>
  online: boolean
  transitioning: React.RefObject<boolean>
  onEditing: (editing: boolean) => void
  onRefresh: () => Promise<void>
  onUpdated: (updated: Appointment) => void
}

function canMove(job: Appointment): job is Appointment & { version: number } {
  return job.status === 'UPCOMING' && !needsAppointment(job) && Number.isFinite(Date.parse(job.scheduledAt)) &&
    Number.isInteger(job.version) && (job.version ?? 0) > 0
}

function unchanged(original: Appointment, current: Appointment) {
  return current.id === original.id && canMove(current) &&
    Date.parse(current.scheduledAt) === Date.parse(original.scheduledAt) &&
    current.appointmentTimeZone === original.appointmentTimeZone &&
    current.estimatedDurationMin === original.estimatedDurationMin && current.version === original.version
}

export function RescheduleJob({ job, form, online, onRefresh, onUpdated, transitioning, onEditing }: Props) {
  const { t, language } = useAppTranslation()
  const { fontScale } = useWindowDimensions()
  const styles = useStyles()
  const profile = useAuthStore(state => state.profileContextCurrent ? state.profileContext?.activeProfile : undefined)
  const [draft, setDraft] = useState<{ original: Appointment; next: Date }>()
  const next = draft?.next
  const appointment = useAppointment(next ?? new Date(job.scheduledAt), job.appointmentTimeZone)
  const instant = appointment.selection?.instant ?? NaN
  const [failure, setFailure] = useState<'conflict' | 'verify' | 'moveChanged'>()
  const [saving, setSaving] = useState(false)
  const [owner] = useState(snapshotOwner)
  const active = useRef<{ job: Appointment; next: Date; instant: number; zone: string } | null>(null)

  const available = !!profile?.id && !!owner && owner === snapshotOwner() && !job.id.startsWith('local-job-') && canMove(job)
  const editing = !!next && available && online
  React.useLayoutEffect(() => {
    active.current = editing && next && (!failure || failure === 'moveChanged') ? { job, next, instant, zone: appointment.zone } : null
    return () => { active.current = null }
  }, [editing, job, next, failure, instant, appointment.zone])
  React.useLayoutEffect(() => {
    if (!editing) return
    onEditing(true)
    return () => onEditing(false)
  }, [editing, onEditing])
  if (!available) return null

  const token = next && TokenStorage.getAccessToken()
  const expectedVersion = job.version
  const previous = new Date(job.scheduledAt)
  const valid = next && instant > Date.now() && (instant !== previous.getTime() ||
    (!!job.appointmentTimeZone && appointment.zone !== job.appointmentTimeZone))

  async function save() {
    if (!profile || !token || !draft || !next || !valid || transitioning.current) return
    if (instant <= Date.now()) {
      setDraft({ ...draft })
      return
    }
    const stillHere = () => {
      const state = useAuthStore.getState()
      const current = state.profileContext?.activeProfile
      return active.current?.next === next && active.current.instant === instant &&
        active.current.zone === appointment.zone && unchanged(job, active.current.job) && token === TokenStorage.getAccessToken() &&
        owner === snapshotOwner() && state.profileContextCurrent &&
        current?.id === profile.id && current.role === profile.role
    }
    if (!stillHere()) return
    transitioning.current = true
    setSaving(true)
    const path = '/jobs/' + job.id
    const options = { headers: { Authorization: 'Bearer ' + token, 'X-Expected-Profile-Id': profile.id } }
    const read = async () => {
      const result = await api.get<unknown, { success: boolean; data: Appointment }>(path, options)
      if (!result?.success || result.data?.id !== job.id) throw new Error('Job unavailable')
      return result.data
    }
    const review = (latest: Appointment) => {
      if (!canMove(latest)) {
        setFailure('conflict')
        return
      }
      onUpdated(latest)
      setFailure('moveChanged')
    }
    try {
      const current = await read()
      if (!stillHere()) return
      if (!unchanged(job, current)) return review(current)
      if (instant <= Date.now()) return

      let conflict = false
      let updated: Appointment | undefined
      try {
        const result = await api.patch<unknown, { success: boolean; data: Omit<Appointment, 'status'> }>(
          path + '/reschedule', { ...appointment.booking, expectedVersion }, options,
        )
        if (result?.success && result.data?.id === job.id) updated = { ...current, ...result.data }
      } catch (error) {
        if (!stillHere()) return
        const status = (error as { status?: number }).status
        conflict = status === 409
        if (!conflict && status && status >= 400 && status < 500) {
          setFailure('conflict')
          return
        }
      }
      if (!stillHere()) return
      // A lost response may hide a successful write. A 409 always requires review.
      updated ??= await read()
      if (!stillHere()) return
      if (conflict) return review(updated)
      if (!canMove(updated) || updated.version !== expectedVersion + 1 || Date.parse(updated.scheduledAt) !== instant ||
          updated.appointmentTimeZone !== appointment.zone) {
        if (!unchanged(job, updated)) return review(updated)
        setFailure('verify')
        return
      }
      setDraft(undefined)
      setFailure(undefined)
      Alert.alert(t('fieldJob.move'), t('fieldJob.moveSuccess'))
      onUpdated(updated)
    } catch {
      if (stillHere()) setFailure('verify')
    } finally {
      transitioning.current = false
      setSaving(false)
    }
  }

  // Remeasure the controls after a Dynamic Type change without losing the selected time.
  if (!online) return <AppText key={fontScale} variant="label" tone="muted">{t('fieldJob.moveOffline')}</AppText>
  if (failure && failure !== 'moveChanged') return (
    <View key={fontScale} style={styles.group}>
      <AppText accessibilityRole="alert" tone="warning">{t('fieldJob.' + failure)}</AppText>
      <Button label={t('fieldJob.reload')} variant="secondary" size="sm" wrapLabel onPress={async () => {
        await onRefresh()
        setFailure(undefined)
      }} />
    </View>
  )
  if (!draft || !next) return (
    <Button key={fontScale} label={t('fieldJob.move')} variant="text" size="sm" style={styles.open} wrapLabel
      onPress={() => { setFailure(undefined); setDraft({ original: job, next: wallDate(previous, job.appointmentTimeZone) }) }} />
  )
  return (
    <View key={fontScale} style={styles.group}>
      {failure === 'moveChanged' || !unchanged(draft.original, job) ? (
        <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" tone="warning">{t('fieldJob.moveChanged')}</AppText>
      ) : null}
      <AppText>
        {t('fieldJob.from')} · <AppText weight="600">{appointmentLabel(job.scheduledAt, job.appointmentTimeZone, language, t('appointment.unconfirmed'))}</AppText>
      </AppText>
      <AppText variant="bodyStrong" accessibilityRole="header">{t('fieldJob.to')}</AppText>
      <View pointerEvents={saving ? 'none' : 'auto'} accessibilityElementsHidden={saving}
        importantForAccessibility={saving ? 'no-hide-descendants' : 'auto'}>
        <JobSchedule appointment={appointment} form={form} value={next} duration={job.estimatedDurationMin || 60}
          onChange={value => setDraft({ ...draft, next: value })} />
      </View>
      {instant <= Date.now() ? <AppText tone="warning">{t('fieldJob.movePast')}</AppText> : null}
      <AppText variant="bodySm" tone="muted">{t('fieldJob.moveHelp')}</AppText>
      <Button label={t('fieldJob.moveConfirm')} size="sm" wrapLabel disabled={!valid || saving} loading={saving} onPress={save} />
      <Button label={t('jobForm.cancel')} variant="secondary" size="sm" wrapLabel disabled={saving}
        onPress={() => setDraft(undefined)} />
    </View>
  )
}

const useStyles = makeStyles(t => ({
  open: { alignSelf: 'flex-start', minHeight: 48 },
  group: { gap: t.space.sm, paddingVertical: t.space.sm },
}))
