import { useAuthStore } from '../../store/auth.store'
import { useAppointment } from './AppointmentZone'
import React, { useRef, useState } from 'react'
import { View } from 'react-native'
import { AppText, Button, makeStyles } from '@tradiemate/ui-native'
import { FlatField, JobSchedule, type useJobFormScroll } from './JobForm'
import api from '../../services/apiService'
import { snapshotOwner } from '../../offline/snapshots'
import { nextHalfHour } from '../../utils/when'

type Props = {
  job: { id: string; version: number; suburb?: string | null; estimatedDurationMin?: number | null }
  form: ReturnType<typeof useJobFormScroll>
  online: boolean
  onRefresh: () => Promise<void>
}

/** A preferred time in the enquiry is free text, never an agreed booking. */
export function RequestSchedule({ job, form, online, onRefresh }: Props) {
  const styles = useStyles()
  const [scheduledAt, setScheduledAt] = useState(() => nextHalfHour())
  const appointment = useAppointment(scheduledAt)
  const profileId = useAuthStore(state => state.profileContextCurrent ? state.profileContext?.activeProfile.id : undefined)
  const [address, setAddress] = useState('')
  const [duration, setDuration] = useState(String(job.estimatedDurationMin || 60))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<'refresh' | 'retry' | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const sending = useRef(false)
  const minutes = Number(duration)
  const validDuration = Number.isInteger(minutes) && minutes > 0 && minutes <= 1440
  const street = address.trim()
  const validAddress = /\S+\s+\S+/.test(street) && street.toLowerCase() !== job.suburb?.trim().toLowerCase() && street.length <= 500

  const confirm = async () => {
    if (sending.current || !online) return
    setSubmitted(true)
    if (!validAddress || !validDuration || !appointment.booking || !profileId) return
    const owner = snapshotOwner()
    sending.current = true
    setSaving(true)
    setFailed(null)
    try {
      const response = await api.patch<unknown, { success: boolean }>(`/jobs/${job.id}/schedule`, {
        ...appointment.booking, estimatedDurationMin: minutes,
        address: street, expectedVersion: job.version,
      }, { headers: { 'X-Expected-Profile-Id': profileId } })
      if (!response?.success) throw new Error('Schedule not saved')
      if (owner === snapshotOwner()) await onRefresh()
    } catch (error) {
      setFailed((error as { status?: number }).status === 409 ? 'refresh' : 'retry')
    } finally {
      sending.current = false
      setSaving(false)
    }
  }

  return (
    <View style={styles.form}>
      <AppText variant="bodyStrong" accessibilityRole="header">Confirm appointment</AppText>
      <AppText variant="bodySm" tone="muted">Enter the address and time agreed with the customer. Saving updates your calendar.</AppText>
      <FlatField
        form={form}
        label="Street address and suburb"
        placeholder={job.suburb ? `12 Main St, ${job.suburb}` : 'Street address and suburb'}
        value={address}
        onChangeText={setAddress}
        autoCapitalize="words"
        error={submitted && !validAddress ? 'Enter the full street address, including the suburb.' : undefined}
      />
      <JobSchedule appointment={appointment} form={form} value={scheduledAt} duration={validDuration ? minutes : 60} onChange={setScheduledAt} />
      <FlatField
        form={form}
        label="Duration"
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        suffix="min"
        error={submitted && !validDuration ? 'Use 1 to 1,440 whole minutes.' : undefined}
      />
      {!online ? <AppText tone="muted">Connect to save this appointment.</AppText> : null}
      {failed ? (
        <AppText tone="warning" accessibilityRole="alert">
          {failed === 'refresh' ? 'The booking changed on another device. Reload it before editing.' : 'Couldn’t save the appointment. Check your connection and try again.'}
        </AppText>
      ) : null}
      <Button
        label={failed === 'refresh' ? 'Reload booking' : 'Save appointment'}
        onPress={failed === 'refresh' ? onRefresh : confirm}
        disabled={!online || saving || !appointment.booking || !profileId}
        loading={saving}
        wrapLabel
      />
    </View>
  )
}

const useStyles = makeStyles(t => ({
  form: { gap: t.space.s, paddingTop: t.space.s },
}))
