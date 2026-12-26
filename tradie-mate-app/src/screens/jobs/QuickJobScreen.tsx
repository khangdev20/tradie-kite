import React, { useRef, useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, View, useWindowDimensions, type TextInput } from 'react-native'
import { Button, Card, NavHeader, Screen, ScreenFooter, makeStyles, useScrollHeader } from '@tradiemate/ui-native'
import { useJobFormScroll, FlatField, FormHeading, JobSchedule } from '../../components/jobs/JobForm'
import { useEntitlements } from '../../hooks/useEntitlements'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { trackEvent } from '../../services/analytics'
import api from '../../services/apiService'
import { nextHalfHour } from '../../utils/when'

type QuickErrors = Partial<Record<'name' | 'phone' | 'address', string>>

export function QuickJobScreen({ navigation }: any) {
  const { isLimitReached } = useEntitlements()
  const { addToQueue } = useOfflineQueue()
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
  const [errors, setErrors] = useState<QuickErrors>({})
  const [loading, setLoading] = useState(false)

  const clearError = (key: keyof QuickErrors) => {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
  }

  const handleSave = async () => {
    if (loading || saving.current) return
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

    const payload = {
      title: `Job for ${customerName.trim()}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      scheduledAt: scheduledAt.toISOString(),
      estimatedDurationMin: 60,
      source: 'MANUAL',
    }

    if (!isConnected) {
      if (!addToQueue('CREATE_JOB', payload)) {
        Alert.alert('Job not saved', 'Open your organisation profile before saving a job offline.')
        return
      }
      trackEvent('quick_job_completed', { offline: true })
      Alert.alert('Offline Mode', 'Quick job saved locally. It will sync when you reconnect.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ])
      return
    }

    try {
      saving.current = true
      setLoading(true)
      const res = (await api.post('/jobs', payload)) as any
      if (res?.success) {
        trackEvent('job_created', { source: 'quick_job' })
        trackEvent('quick_job_completed')
        Alert.alert('Success', 'Quick job added.', [{ text: 'OK', onPress: () => navigation.goBack() }])
      }
    } catch (error: any) {
      Alert.alert('Creation Failed', error.message || 'Unable to create job.')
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
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={
          <NavHeader
            title="Quick Job"
            leading="close"
            leadingLabel="Cancel"
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
          />
        }
        footer={
          <ScreenFooter divider>
            <Button
              label="Add Quick Job"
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
          <View style={styles.section}>
            <FormHeading icon="user" title="Client & location" />
            <Card tone="surface" padding="sm" style={styles.card}>
              <FlatField
                form={form}
                ref={customerRef}
                label="Customer Name"
                placeholder="e.g. Sarah Wilson"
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
                label="Customer Phone"
                placeholder="e.g. 0412 345 678"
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
                label="Street Address"
                placeholder="Street, suburb"
                value={address}
                onChangeText={(text) => {
                  setAddress(text)
                  clearError('address')
                }}
                error={errors.address}
                autoCapitalize="words"
                divider={false}
                returnKeyType="done"
              />
            </Card>
          </View>

          <View style={styles.section}>
            <FormHeading icon="calendar" title="Schedule" />
            <Card tone="surface" padding="sm" style={styles.card}>
              <JobSchedule form={form} value={scheduledAt} duration={60} onChange={setScheduledAt} />
            </Card>
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, backgroundColor: t.colors.bg },
  content: { paddingTop: t.space.s, paddingBottom: t.space.l },
  fields: { gap: t.space.m },
  narrow: { paddingHorizontal: t.space.m },
  section: { gap: t.space.s },
  card: { paddingHorizontal: t.space.m, paddingVertical: t.space.xxs },
  action: { minHeight: 48 },
}))
