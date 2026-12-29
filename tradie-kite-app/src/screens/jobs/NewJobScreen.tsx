import React, { useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, View, useWindowDimensions, type TextInput } from 'react-native'
import { Button, Card, NavHeader, Screen, ScreenFooter, makeStyles, useScrollHeader } from '@tradiemate/ui-native'
import { useJobFormScroll, FlatField, FormHeading, JobSchedule, PresetGrid } from '../../components/jobs/JobForm'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'
import { nextHalfHour } from '../../utils/when'

const DURATION_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1 hr', minutes: 60 },
  { label: '1.5 hr', minutes: 90 },
  { label: '2 hr', minutes: 120 },
  { label: '4 hr', minutes: 240 },
]

type FieldErrors = Partial<Record<'customer' | 'phone' | 'job' | 'address' | 'duration', string>>

export function NewJobScreen({ navigation, route }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const { width } = useWindowDimensions()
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
  const [customerName, setCustomerName] = useState(prefill?.name ?? '')
  const [customerPhone, setCustomerPhone] = useState(prefill?.phone ?? '')
  const [address, setAddress] = useState(prefill?.address ?? '')
  const [notes, setNotes] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => nextHalfHour())
  const [durationMin, setDurationMin] = useState('60')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)

  const parsedDuration = parseInt(durationMin, 10)
  const effectiveDuration = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 60

  const clearError = (key: keyof FieldErrors) => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  const submitJob = async (jobPayload: Record<string, unknown>) => {
    try {
      saving.current = true
      setLoading(true)
      const res = (await api.post('/jobs', jobPayload)) as any
      if (res && res.success) {
        trackEvent('job_created', { source: 'manual' })
        Alert.alert('Success', 'Job scheduled successfully.', [{ text: 'OK', onPress: () => navigation.goBack() }])
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error?.message || 'Unable to create job.')
    } finally {
      saving.current = false
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (loading || saving.current) return

    const nextErrors: FieldErrors = {}
    if (!customerName.trim()) nextErrors.customer = 'Enter the customer’s name.'
    if (customerPhone.replace(/\D/g, '').length < 8) nextErrors.phone = 'Enter a valid phone number.'
    if (!title.trim()) nextErrors.job = 'Enter what needs doing.'
    if (!address.trim()) nextErrors.address = 'Enter the job address.'
    if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 1440) {
      nextErrors.duration = 'Enter a duration between 15 and 1440 min.'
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
        'Limit Reached',
        'You have reached your monthly job limit. Please upgrade your plan in the profile tab.',
        [
          { text: 'Upgrade', onPress: () => navigation.navigate('Profile') },
          { text: 'Cancel', style: 'cancel' },
        ],
      )
      return
    }

    const payload: Record<string, unknown> = {
      title: title.trim(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      scheduledAt: scheduledAt.toISOString(),
      estimatedDurationMin: effectiveDuration,
      source: 'MANUAL',
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(prefill?.id ? { customerId: prefill.id } : {}),
    }

    // 2. Offline Mode Save
    if (!isConnected) {
      if (!addToQueue('CREATE_JOB', payload)) {
        Alert.alert('Job not saved', 'Open your organisation profile before saving a job offline.')
        return
      }
      Alert.alert('Offline Mode', 'Job saved locally and queued. It will sync automatically when network returns.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ])
      return
    }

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

      if (geocodeConfidence < 80) {
        saving.current = false
        setLoading(false)
        Alert.alert(
          'Ambiguous Address',
          'We couldn’t find a precise match for this address on Mapbox. Do you want to proceed anyway?',
          [
            { text: 'Edit Address', style: 'cancel' },
            {
              text: 'Save Anyway',
              onPress: () => submitJob(payload),
            },
          ],
        )
        return
      }

      await submitJob(payload)
    } catch (error: any) {
      saving.current = false
      setLoading(false)
      Alert.alert('Creation Failed', error?.message || 'Unable to create job.')
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        scroll
        scrollRef={form.scroll}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={width < 360 ? styles.narrow : undefined}
        header={
          <NavHeader
            title="New job"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter divider>
            <Button
              label="Save job"
              onPress={handleSave}
              variant="primary"
              size="sm"
              wrapLabel
              style={styles.action}
              loading={loading}
            />
          </ScreenFooter>
        }
      >
        <View ref={form.content} collapsable={false} style={styles.fields}>
          {/* Section 1: Client */}
          <View style={styles.section}>
            <FormHeading icon="user" title="Client" meta={prefill?.name ? 'Prefilled' : undefined} />
            <Card tone="surface" padding="sm" style={styles.card}>
              <FlatField
                form={form}
                ref={customerRef}
                label="Customer"
                placeholder="Sarah Wilson"
                value={customerName}
                onChangeText={(text) => {
                  setCustomerName(text)
                  clearError('customer')
                }}
                error={errors.customer}
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
              />
              <FlatField
                form={form}
                ref={phoneRef}
                label="Phone"
                placeholder="0412 345 678"
                value={customerPhone}
                onChangeText={(text) => {
                  setCustomerPhone(text)
                  clearError('phone')
                }}
                error={errors.phone}
                keyboardType="phone-pad"
                returnKeyType="next"
                onSubmitEditing={() => jobRef.current?.focus()}
                divider={false}
              />
            </Card>
          </View>

          {/* Section 2: Job details */}
          <View style={styles.section}>
            <FormHeading icon="briefcase" title="Job details" />
            <Card tone="surface" padding="sm" style={styles.card}>
              <FlatField
                form={form}
                ref={jobRef}
                label="Job"
                placeholder="Repair a leaking tap"
                value={title}
                onChangeText={(text) => {
                  setTitle(text)
                  clearError('job')
                }}
                error={errors.job}
                returnKeyType="next"
                onSubmitEditing={() => addressRef.current?.focus()}
              />
              <FlatField
                form={form}
                ref={addressRef}
                label="Address"
                placeholder="12 King St, Milton"
                value={address}
                onChangeText={(text) => {
                  setAddress(text)
                  clearError('address')
                }}
                error={errors.address}
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => notesRef.current?.focus()}
              />
              <FlatField
                form={form}
                ref={notesRef}
                label="Notes (optional)"
                placeholder="Access, parts or site notes"
                value={notes}
                onChangeText={setNotes}
                multiline
                divider={false}
              />
            </Card>
          </View>

          {/* Section 3: Schedule (upgraded Date-Time Selector + 1-tap Presets) */}
          <View style={styles.section}>
            <FormHeading icon="calendar" title="Schedule" />
            <Card tone="surface" padding="sm" style={styles.card}>
              <JobSchedule form={form} value={scheduledAt} duration={effectiveDuration} onChange={setScheduledAt} />
              <FlatField
                form={form}
                ref={durationRef}
                label="Est. duration"
                placeholder="60"
                value={durationMin}
                onChangeText={(text) => {
                  setDurationMin(text.replace(/[^0-9]/g, ''))
                  clearError('duration')
                }}
                error={errors.duration}
                keyboardType="numeric"
                returnKeyType="done"
                suffix="min"
                divider={false}
              />

              <PresetGrid
                prefix="Duration"
                choices={DURATION_PRESETS.map(({ label, minutes }) => ({
                  label,
                  selected: parsedDuration === minutes,
                }))}
                onPress={(index) => {
                  setDurationMin(String(DURATION_PRESETS[index].minutes))
                  clearError('duration')
                }}
              />
            </Card>
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, backgroundColor: t.colors.bg },
  fields: { paddingTop: t.space.m, paddingBottom: t.space.l, gap: t.space.ml },
  narrow: { paddingHorizontal: t.space.m },
  section: { gap: t.space.s },
  card: { paddingHorizontal: t.space.m, paddingVertical: t.space.xxs },
  action: { minHeight: 48 },
}))
