import { wallDate } from '../../utils/appointmentTime'
import { useAppointment } from '../../components/jobs/AppointmentZone'
import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, View, useWindowDimensions, type TextInput } from 'react-native'
import { AppText, Button, NavHeader, Screen, ScreenFooter, makeStyles, useScrollHeader } from '@tradiemate/ui-native'
import { useJobFormScroll, FlatField, FormHeading, JobSchedule, PresetGrid } from '../../components/jobs/JobForm'
import { addMinutes, format, isSameDay, parseISO } from 'date-fns'
import { JobCustomerPicker, checkJobPhone, type JobCustomer } from '../../components/jobs/JobCustomerPicker'
import { useSheetFocus } from '../../components/shared/useSheetFocus'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useCreateRetry } from '../../hooks/useCreateRetry'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useAuthStore } from '../../store/auth.store'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'
import { useDiscardChanges } from '../../hooks/useDiscardChanges'
import { snapshotOwner } from '../../offline/snapshots'
import { useAppTranslation } from '../../i18n'
import { formatClock, formatDuration, nextHalfHour } from '../../utils/when'

const DURATION_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1 hr', minutes: 60 },
  { label: '1.5 hr', minutes: 90 },
  { label: '2 hr', minutes: 120 },
  { label: '4 hr', minutes: 240 },
]

type FieldErrors = Partial<Record<'customer' | 'phone' | 'job' | 'address' | 'duration', boolean>>

// parseISO preserves the local date. Parsing YYYY-MM-DD with Date would use UTC.
export function initialJobTime(day?: string, now = new Date()) {
  const next = nextHalfHour(now)
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return next
  const selected = parseISO(day)
  if (!Number.isFinite(selected.getTime()) || isSameDay(next, selected)) return next
  if (isSameDay(now, selected)) selected.setHours(23, 59)
  else selected.setHours(9, 0)
  return selected
}

export function NewJobScreen({ navigation, route }: any) {
  const { t, isChinese, language } = useAppTranslation()
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const create = useCreateRetry<Record<string, unknown>>('job')
  const { isConnected } = useNetworkState()
  const { width, fontScale } = useWindowDimensions()
  const form = useJobFormScroll()
  const customerRef = useRef<TextInput>(null)
  const saving = useRef(false)
  const durationRef = useRef<TextInput>(null)
  const styles = useStyles()
  const scrollHeader = useScrollHeader()
  const prefill = route?.params?.customer as
    | { id?: string; name?: string; phone?: string; address?: string }
    | undefined

  const phoneRef = useRef<TextInput>(null)
  const jobRef = useRef<TextInput>(null)
  const notesRef = useRef<TextInput>(null)
  const addressRef = useRef<TextInput>(null)

  const [title, setTitle] = useState('')
  const picker = useSheetFocus()
  const [matches, setMatches] = useState<JobCustomer[]>()
  const [customerId, setCustomerId] = useState(prefill?.id)
  const [customerName, setCustomerName] = useState(prefill?.name ?? '')
  const [customerPhone, setCustomerPhone] = useState(prefill?.phone ?? '')
  const [address, setAddress] = useState(prefill?.address ?? '')
  const [notes, setNotes] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => initialJobTime(route?.params?.selectedDay))
  const appointment = useAppointment(scheduledAt)
  const [durationMin, setDurationMin] = useState('60')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)

  const [owner] = useState(snapshotOwner)
  const [profileId] = useState(() => useAuthStore.getState?.()?.profileContext?.activeProfile?.id)
  const sameProfile = () => {
    if (owner !== snapshotOwner()) return false
    const active = useAuthStore.getState?.()
    return !profileId || (active?.profileContext?.activeProfile?.id === profileId &&
      (!isConnected || active.profileContextCurrent))
  }
  const [initial] = useState({ customerId, customerName, customerPhone, address, scheduledAt, zone: appointment.zone })
  const [saved, setSaved] = useState(false)
  const dirty = !!(title || notes || customerId !== initial.customerId ||
    customerName !== initial.customerName || customerPhone !== initial.customerPhone ||
    address !== initial.address || appointment.zone !== initial.zone || scheduledAt.getTime() !== initial.scheduledAt.getTime() || durationMin !== '60')
  const closePicker = () => {
    picker.dismiss()
    setMatches(undefined)
    if (matches) phoneRef.current?.focus()
  }
  useDiscardChanges(navigation, 'job', dirty && !saved, loading, picker.visible ? closePicker : undefined)

  const parsedDuration = parseInt(durationMin, 10)
  const effectiveDuration = parsedDuration >= 15 && parsedDuration <= 1440 ? parsedDuration : 60

  const ends = appointment.selection
    ? wallDate(addMinutes(new Date(appointment.selection.instant), effectiveDuration), appointment.zone)
    : addMinutes(scheduledAt, effectiveDuration)
  const dayLabel = (date: Date) => format(date, isChinese ? 'yyyy年M月d日' : 'd MMM yyyy')
  const windowLabel = dayLabel(scheduledAt) + ' · ' + formatClock(scheduledAt, language) + ' – ' +
    (isSameDay(ends, scheduledAt) ? '' : dayLabel(ends) + ' · ') + formatClock(ends, language)

  const clearError = (key: keyof FieldErrors) => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  const showFailure = (error?: any) => {
    if (owner !== snapshotOwner()) return
    Alert.alert(t('jobForm.failed'), (!isChinese && error?.message) || t('jobForm.retry'), [{ text: t('jobForm.ok') }])
  }

  const submitJob = async (jobPayload: Record<string, unknown>, retryKey?: string) => {
    if (!sameProfile() || saved) return
    if (!isConnected) {
      const queued = retryKey ? addToQueue('CREATE_JOB', jobPayload, retryKey) : addToQueue('CREATE_JOB', jobPayload)
      if (!queued) {
        Alert.alert(t('jobForm.notSaved'), t('jobForm.needProfile'), [{ text: t('jobForm.ok') }])
        return
      }
      if (retryKey) create.clear({ payload: jobPayload, key: retryKey })
      saving.current = true
      setSaved(true)
      Alert.alert(t('jobForm.offline'), t('jobForm.queued'), [
        { text: t('jobForm.ok'), onPress: () => navigation.goBack() },
      ])
      return
    }
    try {
      saving.current = true
      setLoading(true)
      await create.post(jobPayload, retryKey)
      if (!create.current()) return
      setSaved(true)
      trackEvent('job_created', { source: 'manual' })
      Alert.alert(t('jobForm.success'), t('jobForm.scheduled'), [{ text: t('jobForm.ok'), onPress: () => navigation.goBack() }])
    } catch (error: any) {
      if (create.current()) showFailure(error)
    } finally {
      saving.current = false
      setLoading(false)
    }
  }

  const handleSave = async (confirmedUnchecked = false) => {
    if (loading || saving.current || saved) return
    if (!sameProfile()) return showFailure()
    // The first save may have used the last Free slot or created the contact.
    // Retrying that exact request must reach Core before any new-job checks.
    if (create.reviewLabel) return create.review(({ payload, key }) => submitJob(payload, key))
    if (!appointment.booking) return

    const nextErrors: FieldErrors = {}
    if (!customerId && !customerName.trim()) nextErrors.customer = true
    if (!customerId && (customerPhone.replace(/\D/g, '').length < 8 || customerPhone.trim().length > 20)) nextErrors.phone = true
    if (!title.trim()) nextErrors.job = true
    if (!address.trim()) nextErrors.address = true
    if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 1440) {
      nextErrors.duration = true
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      const first = nextErrors.customer
        ? customerRef
        : nextErrors.phone
        ? phoneRef
        : nextErrors.job
        ? jobRef
        : nextErrors.address
        ? addressRef
        : durationRef
      first.current?.focus()
      return
    }
    setErrors({})

    // 1. Check entitlements
    if (isLimitReached('jobsCreated', 'maxJobsPerMonth')) {
      Alert.alert(
        t('jobForm.limit'),
        t('jobForm.upgradeHelp'),
        [
          { text: t('jobForm.upgrade'), onPress: () => navigation.navigate('Profile') },
          { text: t('jobForm.cancel'), style: 'cancel' },
        ],
      )
      return
    }

    Keyboard.dismiss()
    const payload: Record<string, unknown> = {
      title: title.trim(),
      ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
      // A linked contact may have no usable phone (e.g. a legacy "N/A"). Its ID is authoritative.
      ...(customerPhone.trim().length >= 5 && customerPhone.trim().length <= 20
        ? { customerPhone: customerPhone.trim() } : {}),
      address: address.trim(),
      ...appointment.booking,
      estimatedDurationMin: effectiveDuration,
      source: 'MANUAL',
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(customerId ? { customerId } : {}),
    }

    // Without an ID, the server can reuse an existing contact by phone, even during sync.
    if (!customerId && !confirmedUnchecked) {
      saving.current = true
      setLoading(true)
      const check = await checkJobPhone(customerPhone, !!isConnected)
      saving.current = false
      setLoading(false)
      if (!sameProfile()) return showFailure()
      if (check.matches.length) {
        Keyboard.dismiss()
        setMatches(check.matches)
        picker.setVisible(true)
        return
      }
      if (!check.verified) {
        Alert.alert(t('fieldJob.unchecked'), t('fieldJob.uncheckedHelp'), [
          { text: t('fieldJob.editPhone'), style: 'cancel', onPress: () => phoneRef.current?.focus() },
          { text: t('jobForm.anyway'), onPress: () => handleSave(true) },
        ])
        return
      }
    }

    if (!isConnected) return submitJob(payload)

    try {
      saving.current = true
      setLoading(true)

      // 3. Geocode lookup validation
      let geocodeConfidence = 100
      try {
        const geoRes = (await api.post('/maps/geocode', { address: address.trim() })) as any
        if (geoRes && geoRes.success) {
          geocodeConfidence = geoRes.data.confidence
        }
      } catch (err) {
        console.warn('Geocoding check failed:', err)
      }

      if (!sameProfile()) {
        saving.current = false
        setLoading(false)
        return showFailure()
      }
      if (geocodeConfidence < 80) {
        saving.current = false
        setLoading(false)
        Alert.alert(
          t('jobForm.ambiguous'),
          t('jobForm.confirmAddress'),
          [
            { text: t('jobForm.edit'), style: 'cancel' },
            {
              text: t('jobForm.anyway'),
              onPress: () => { if (!saving.current) submitJob(payload) },
            },
          ],
        )
        return
      }

      await submitJob(payload)
    } catch (error: any) {
      saving.current = false
      setLoading(false)
      showFailure(error)
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        key={fontScale}
        scroll
        scrollRef={form.scroll}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <NavHeader
            title={t('jobForm.heading')}
            leadingLabel={t('jobForm.back')}
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter divider>
            <AppText variant="label" tone="muted" align="center" tabular accessibilityLiveRegion="polite">
              {windowLabel}
            </AppText>
            <Button
              label={loading ? t('jobForm.saving') : create.reviewLabel ?? t('jobForm.save')}
              onPress={() => handleSave()}
              variant="primary"
              size="sm"
              wrapLabel
              style={styles.action}
              loading={loading}
              disabled={saved || (!create.reviewLabel && !appointment.booking)}
            />
          </ScreenFooter>
        }
      >
        <View ref={form.content} collapsable={false} style={styles.fields}
          pointerEvents={loading || saved ? 'none' : 'auto'} accessibilityState={{ busy: loading }}>

          <Group spaced>
            <View style={styles.client}>
              <View style={styles.caption}>
                <SectionIcon name="user">
                  <AppText variant="navTitle" accessibilityRole="header">{t('jobForm.client')}</AppText>
                </SectionIcon>
                {customerId ? <AppText variant="caption" tone="muted">{t('jobForm.prefill')}</AppText> : null}
              </View>
              <Pressable ref={picker.trigger} accessibilityRole="button" disabled={loading || saved}
                accessibilityLabel={t(customerId ? 'fieldJob.change' : 'fieldJob.find')}
                accessibilityState={{ disabled: loading || saved, expanded: picker.visible }}
                onPress={() => {
                  Keyboard.dismiss()
                  picker.setVisible(true)
                }}
                style={({ pressed }) => [styles.select, pressed && styles.pressed]}>
                <AppText variant="bodyStrong" style={styles.link}>{t(customerId ? 'fieldJob.change' : 'fieldJob.find')}</AppText>
              </Pressable>
            </View>
            {customerId ? (
              <View accessible style={styles.contact}>
                <AppText variant="bodyStrong">{customerName}</AppText>
                <AppText tone="muted" tabular>{customerPhone}</AppText>
              </View>
            ) : (
              <>
                <FlatField
                  form={form}
                  ref={customerRef}
                  icon="user"
                  label={t('jobForm.customer')}
                  placeholder={t('jobForm.nameExample')}
                  value={customerName}
                  onChangeText={(text) => {
                    setCustomerName(text)
                    clearError('customer')
                  }}
                  error={errors.customer ? t('jobForm.invalidCustomer') : undefined}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => phoneRef.current?.focus()}
                />
                <FlatField
                  form={form}
                  ref={phoneRef}
                  icon="phone"
                  label={t('jobForm.phone')}
                  placeholder={t('jobForm.phoneExample')}
                  value={customerPhone}
                  onChangeText={(text) => {
                    setCustomerPhone(text)
                    clearError('phone')
                  }}
                  error={errors.phone ? t('jobForm.invalidPhone') : undefined}
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  onSubmitEditing={() => jobRef.current?.focus()}
                />
              </>
            )}
            {picker.visible ? (
              <JobCustomerPicker online={!!isConnected} linked={!!customerId} matches={matches}
                onClose={closePicker}
                onChoose={contact => {
                  if (!sameProfile()) return
                  setCustomerId(contact?.id)
                  setCustomerName(contact?.name ?? '')
                  setCustomerPhone(contact?.phone ?? '')
                  clearError('customer')
                  clearError('phone')
                  picker.dismiss()
                  setMatches(undefined)
                }} />
            ) : null}
          </Group>

          <Group spaced>
            <SectionIcon name="briefcase" fill>
              <FormHeading title={t('jobForm.details')} />
            </SectionIcon>
            <FlatField
              form={form}
              ref={jobRef}
              label={t('jobForm.job')}
              placeholder={t('jobForm.jobExample')}
              value={title}
              onChangeText={(text) => {
                setTitle(text)
                clearError('job')
              }}
              error={errors.job ? t('jobForm.invalidJob') : undefined}
              returnKeyType="next"
              onSubmitEditing={() => addressRef.current?.focus()}
            />
            <FlatField
              form={form}
              ref={addressRef}
              icon="mapPin"
              label={t('jobForm.address')}
              placeholder={t('jobForm.addressExample')}
              value={address}
              onChangeText={(text) => {
                setAddress(text)
                clearError('address')
              }}
              error={errors.address ? t('jobForm.invalidAddress') : undefined}
              autoCapitalize="words"
              returnKeyType="next"
              onSubmitEditing={() => notesRef.current?.focus()}
            />
            <FlatField
              form={form}
              ref={notesRef}
              label={t('jobForm.notes')}
              placeholder={t('jobForm.notesExample')}
              value={notes}
              onChangeText={setNotes}
              multiline
            />
          </Group>

          <Group spaced>
            <SectionIcon name="calendar" fill>
              <FormHeading title={t('jobForm.schedule')} />
            </SectionIcon>
            <JobSchedule appointment={appointment} keepDay={!!route?.params?.selectedDay} form={form} value={scheduledAt} duration={effectiveDuration} onChange={setScheduledAt} />
            <FlatField
              form={form}
              ref={durationRef}
              label={t('jobForm.estimate')}
              placeholder="60"
              value={durationMin}
              onChangeText={(text) => {
                setDurationMin(text.replace(/[^0-9]/g, ''))
                clearError('duration')
              }}
              error={errors.duration ? t('jobForm.invalidDuration') : undefined}
              keyboardType="numeric"
              returnKeyType="done"
              suffix={t('jobForm.min')}
            />

            <PresetGrid
              kind="duration"
              choices={DURATION_PRESETS.map(({ label, minutes }) => ({
                label: isChinese ? formatDuration(minutes, language) : label,
                selected: parsedDuration === minutes,
              }))}
              onPress={(index) => {
                setDurationMin(String(DURATION_PRESETS[index].minutes))
                clearError('duration')
              }}
            />
          </Group>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, backgroundColor: t.colors.bg },
  fields: { paddingTop: t.space.sm, paddingBottom: t.space.l, gap: t.space.m },
  narrow: { paddingHorizontal: t.space.m },
  action: { minHeight: 48 },
  client: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.sm, justifyContent: 'space-between', alignItems: 'center' },
  caption: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space.s },
  select: { maxWidth: '100%', minHeight: 48, justifyContent: 'center' },
  link: { color: t.colors.accentText },
  pressed: { opacity: 0.7 },
  contact: { gap: t.space.xs },
}))
