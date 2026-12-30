import React, { useEffect, useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { AppText, Button, makeStyles } from '@tradiemate/ui-native'
import { useAppTranslation } from '../../i18n'
import { snapshotOwner } from '../../offline/snapshots'
import api from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { needsAppointment } from '../../utils/jobStatus'
import { formatWhen } from '../../utils/when'
import { JobSchedule, type useJobFormScroll } from './JobForm'

type Appointment = {
  id: string
  status: string
  scheduledAt: string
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
  onConfirmed: (updated: Appointment) => void
}

function unchanged(original: Appointment, current: Appointment) {
  return current.id === original.id && current.status === 'UPCOMING' && !needsAppointment(current) &&
    Date.parse(current.scheduledAt) === Date.parse(original.scheduledAt) &&
    current.estimatedDurationMin === original.estimatedDurationMin && current.version === original.version
}

export function RescheduleJob({ job, form, online, onRefresh, onConfirmed, transitioning, onEditing }: Props) {
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const profile = useAuthStore(state => state.profileContextCurrent ? state.profileContext?.activeProfile : undefined)
  const [next, setNext] = useState<Date>()
  const [failure, setFailure] = useState<'conflict' | 'verify'>()
  const [saving, setSaving] = useState(false)
  const [owner] = useState(snapshotOwner)
  const active = useRef(false)
  useEffect(() => {
    active.current = online
    return () => { active.current = false }
  }, [online])

  const available = !!profile?.id && !!owner && owner === snapshotOwner() && job.status === 'UPCOMING' &&
    !job.id.startsWith('local-job-') && !needsAppointment(job) && Number.isFinite(Date.parse(job.scheduledAt))
  const editing = !!next && available && online
  React.useLayoutEffect(() => {
    if (!editing) return
    onEditing(true)
    return () => onEditing(false)
  }, [editing, onEditing])
  if (!available) return null

  const previous = new Date(job.scheduledAt)
  const valid = next && Number.isFinite(next.getTime()) && next.getTime() > Date.now() &&
    next.getTime() !== previous.getTime()

  async function save() {
    if (!profile || !next || !valid || transitioning.current) return
    if (next.getTime() <= Date.now()) {
      setNext(new Date(next))
      return
    }
    const stillHere = () => {
      const state = useAuthStore.getState()
      const current = state.profileContext?.activeProfile
      return active.current && owner === snapshotOwner() && state.profileContextCurrent &&
        current?.id === profile.id && current.role === profile.role
    }
    if (!stillHere()) return
    transitioning.current = true
    setSaving(true)
    const path = '/jobs/' + job.id
    const options = { headers: { 'X-Expected-Profile-Id': profile.id } }
    const read = async () => {
      const result = await api.get<unknown, { success: boolean; data: Appointment }>(path, options)
      if (!result?.success || !result.data) throw new Error('Job unavailable')
      return result.data
    }
    try {
      const current = await read()
      if (!stillHere()) return
      if (!unchanged(job, current) || next.getTime() <= Date.now()) {
        setFailure('conflict')
        return
      }
      // The endpoint has no version precondition. Reconcile even when the PATCH response was lost.
      try {
        await api.patch(path + '/reschedule', { scheduledAt: next.toISOString() }, options)
      } catch (error) {
        const status = (error as { status?: number }).status
        if (status && status >= 400 && status < 500) {
          if (stillHere()) setFailure('conflict')
          return
        }
      }
      if (!stillHere()) return
      const updated = await read()
      if (!stillHere()) return
      if (updated.id !== job.id || updated.status !== 'UPCOMING' || Date.parse(updated.scheduledAt) !== next.getTime()) {
        setFailure(unchanged(job, updated) ? 'verify' : 'conflict')
        return
      }
      setNext(undefined)
      Alert.alert(t('fieldJob.move'), t('fieldJob.moveSuccess'))
      onConfirmed(updated)
    } catch {
      if (stillHere()) setFailure('verify')
    } finally {
      transitioning.current = false
      setSaving(false)
    }
  }

  if (!online) return <AppText variant="label" tone="muted">{t('fieldJob.moveOffline')}</AppText>
  if (failure) return (
    <View style={styles.group}>
      <AppText accessibilityRole="alert" tone="warning">{t('fieldJob.' + failure)}</AppText>
      <Button label={t('fieldJob.reload')} variant="secondary" size="sm" wrapLabel onPress={onRefresh} />
    </View>
  )
  if (!next) return (
    <Button label={t('fieldJob.move')} variant="text" size="sm" style={styles.open} wrapLabel
      onPress={() => setNext(previous)} />
  )
  return (
    <View style={styles.group}>
      <AppText variant="bodySm" tone="muted">{t('fieldJob.from')} · {formatWhen(previous, new Date(), language)}</AppText>
      <AppText variant="bodyStrong" accessibilityRole="header">{t('fieldJob.to')}</AppText>
      <View pointerEvents={saving ? 'none' : 'auto'} accessibilityElementsHidden={saving}
        importantForAccessibility={saving ? 'no-hide-descendants' : 'auto'}>
        <JobSchedule form={form} value={next} duration={job.estimatedDurationMin || 60} onChange={setNext} />
      </View>
      {next.getTime() <= Date.now() ? <AppText tone="warning">{t('fieldJob.movePast')}</AppText> : null}
      <AppText variant="bodySm" tone="muted">{t('fieldJob.moveHelp')}</AppText>
      <Button label={t('fieldJob.moveConfirm')} size="sm" wrapLabel disabled={!valid || saving} loading={saving} onPress={save} />
      <Button label={t('jobForm.cancel')} variant="text" size="sm" wrapLabel disabled={saving}
        onPress={() => setNext(undefined)} />
    </View>
  )
}

const useStyles = makeStyles(t => ({
  open: { alignSelf: 'flex-start', minHeight: 48 },
  group: { gap: t.space.sm, paddingVertical: t.space.sm },
}))
