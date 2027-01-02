import { useAppointment } from '../../components/jobs/AppointmentZone'
import { Group, SectionIcon } from '../../components/shared/Group'
import React, { useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, View, useWindowDimensions, type TextInput } from 'react-native'
import { Button, NavHeader, Screen, ScreenFooter, makeStyles, useScrollHeader } from '@tradiemate/ui-native'
import { useJobFormScroll, FlatField, FormHeading, JobSchedule } from '../../components/jobs/JobForm'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useCreateRetry } from '../../hooks/useCreateRetry'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import { nextHalfHour } from '../../utils/when'

type QuickErrors = Partial<Record<'name' | 'phone' | 'address', string>>

export function QuickJobScreen({ navigation }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
  const create = useCreateRetry<Record<string, unknown>>('quick-job')
  const { isConnected } = useNetworkState()
  const { width } = useWindowDimensions()
  const form = useJobFormScroll()
  const customerRef = useRef<TextInput>(null)
  const saving = useRef(false)
  const styles = useStyles()
  const scrollHeader = useScrollHeader()

  const phoneRef = useRef<TextInput>(null)
  const addressRef = useRef<TextInput>(null)

  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [address, setAddress] = useState('')
  const [scheduledAt, setScheduledAt] = useState(() => nextHalfHour())
  const appointment = useAppointment(scheduledAt)
  const [errors, setErrors] = useState<QuickErrors>({})
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)

  const clearError = (key: keyof QuickErrors) => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  const handleSave = async () => {
    if (loading || saving.current || saved || !create.current()) return
    if (create.reviewLabel) return create.review(({ payload, key }) => submitJob(payload, key))
    if (!appointment.booking) return
    trackEvent('quick_job_started')

    const nextErrors: QuickErrors = {}
    if (!customerName.trim()) nextErrors.name = 'Enter the customer’s name.'
    if (customerPhone.replace(/\D/g, '').length < 8) nextErrors.phone = 'Enter a valid phone number.'
    if (!address.trim()) nextErrors.address = 'Enter the street address.'

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      const first = nextErrors.name ? customerRef : nextErrors.phone ? phoneRef : addressRef
      first.current?.focus()
      return
    }
    setErrors({})

    if (isLimitReached('jobsCreated', 'maxJobsPerMonth')) {
      Alert.alert('Limit Reached', 'You have reached your monthly job limit. Upgrade in Profile.')
      return
    }

    return submitJob({
      title: `Job for ${customerName.trim()}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      ...appointment.booking,
      estimatedDurationMin: 60,
      source: 'MANUAL',
    })
  }

  const submitJob = async (payload: Record<string, unknown>, retryKey?: string) => {
    if (!isConnected) {
      const queued = retryKey ? addToQueue('CREATE_JOB', payload, retryKey) : addToQueue('CREATE_JOB', payload)
      if (!queued) {
        Alert.alert('Job not saved', 'Open your organisation profile before saving a job offline.')
        return
      }
      if (retryKey) create.clear({ payload, key: retryKey })
      saving.current = true
      setSaved(true)
      trackEvent('quick_job_completed', { offline: true })
      Alert.alert('Offline Mode', 'Quick job saved locally. It will sync when you reconnect.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ])
      return
    }

    try {
      saving.current = true
      setLoading(true)
      await create.post(payload, retryKey)
      if (!create.current()) return
      setSaved(true)
      trackEvent('job_created', { source: 'quick_job' })
      trackEvent('quick_job_completed')
      Alert.alert('Success', 'Quick job added.', [{ text: 'OK', onPress: () => navigation.goBack() }])
    } catch (error: any) {
      if (create.current()) Alert.alert('Creation Failed', error.message || 'Unable to create job.')
    } finally {
      saving.current = false
      setLoading(false)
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
            title="Quick Job"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter divider>
            <Button
              label={create.reviewLabel ?? 'Add Quick Job'}
              disabled={saved || (!create.reviewLabel && !appointment.booking)}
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
          <Group spaced>
            <SectionIcon name="user" fill>
              <FormHeading title="Client & location" />
            </SectionIcon>
            <FlatField
              form={form}
              ref={customerRef}
              icon="user"
              label="Customer Name"
              placeholder="Sarah Wilson"
              value={customerName}
              onChangeText={(text) => {
                setCustomerName(text)
                clearError('name')
              }}
              error={errors.name}
              autoCapitalize="words"
              returnKeyType="next"
              onSubmitEditing={() => phoneRef.current?.focus()}
            />

            <FlatField
              form={form}
              ref={phoneRef}
              icon="phone"
              label="Customer Phone"
              placeholder="0412 345 678"
              value={customerPhone}
              onChangeText={(text) => {
                setCustomerPhone(text)
                clearError('phone')
              }}
              error={errors.phone}
              keyboardType="phone-pad"
              returnKeyType="next"
              onSubmitEditing={() => addressRef.current?.focus()}
            />

            <FlatField
              form={form}
              ref={addressRef}
              icon="mapPin"
              label="Street Address"
              placeholder="12 King St, Milton"
              value={address}
              onChangeText={(text) => {
                setAddress(text)
                clearError('address')
              }}
              error={errors.address}
              autoCapitalize="words"
              returnKeyType="done"
            />
          </Group>

          <Group spaced>
            <SectionIcon name="calendar" fill>
              <FormHeading title="Schedule" />
            </SectionIcon>
            <JobSchedule appointment={appointment} form={form} value={scheduledAt} duration={60} onChange={setScheduledAt} />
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
}))
