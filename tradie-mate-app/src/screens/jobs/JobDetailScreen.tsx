import { RequestActions } from '../../components/jobs/RequestActions'
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  View,
  Linking,
  Pressable,
  useWindowDimensions,
  TextInput,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Share,
  type ScrollView,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  useTheme,
  makeStyles,
  Screen,
  NavHeader,
  ScreenFooter,
  Button,
  EmptyState,
  SectionLabel,
  SkeletonCard,
  SkeletonList,
  Avatar,
  SlideAction,
  AppText,
  Icon,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { TradieMapView } from '../../components/maps/TradieMapView'
import api from '../../services/apiService'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { startTracking, stopTracking, getCurrentPosition } from '../../services/location'
import { useHaptics } from '@tradiemate/ui-native'
import { trackEvent } from '../../services/analytics'
import { isToday } from 'date-fns'
import { jobStatusDisplay } from '../../utils/jobStatus'
import { formatClock, formatDuration, formatNextUp } from '../../utils/when'

/** JobDetail.dc.html status line: "Today 8:00 AM", "Tomorrow 9:00 AM", "Thu 17 Dec 9:00 AM". */
function formatJobTime(date: Date): string {
  return isToday(date) ? `Today ${formatClock(date)}` : formatNextUp(date)
}

export function JobDetailScreen({ route, navigation }: any) {
  const { jobId } = route.params
  const { colors, scheme } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const ink = scheme === 'dark' ? colors.text : colors.onInverse
  const compact = width < 360 || fontScale > 1.25
  const transitioning = useRef(false)
  const scrollRef = useRef<ScrollView>(null)
  const scrollHeader = useScrollHeader({ compactThreshold: 64 })
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { isConnected } = useNetworkState()
  const { addToQueue, queue } = useOfflineQueue()
  const { triggerLight, triggerSuccess } = useHaptics()

  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesSaving, setNotesSaving] = useState(false)
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Map Routing parameters
  const [tradieCoords, setTradieCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [routePolyline, setRoutePolyline] = useState<string | null>(null)
  const [etaMins, setEtaMins] = useState<number | null>(null)
  const [etaStatus, setEtaStatus] = useState<'LIVE' | 'STALE' | 'NO SIGNAL' | 'ROUTE UNAVAILABLE'>('LIVE')
  const [sharing, setSharing] = useState(false)
  const [smsSent, setSmsSent] = useState<boolean | null>(null)

  const destinationCoords = useMemo(() => {
    const latitude = parseFloat(job?.lat)
    const longitude = parseFloat(job?.lng)
    // The API saves 0,0 when it could not find the address, so that is "no location" too
    const found = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0)
    return found ? { latitude, longitude } : null
  }, [job?.lat, job?.lng])

  const loadJob = useCallback(async () => {
    try {
      setLoading(true)
      // Check if job exists in offline queue
      const offlineJob = queue.find((item) => item.action === 'CREATE_JOB' && item.payload.id === jobId)
      if (offlineJob) {
        setJob(offlineJob.payload)
        setNotes(offlineJob.payload.notes || '')
        return
      }

      const res = (await api.get(`/jobs/${jobId}`)) as any
      if (res && res.success) {
        setJob(res.data)
        setNotes(res.data.notes || '')
      }
    } catch (error) {
      console.warn('Failed to load job details:', error)
    } finally {
      setLoading(false)
    }
  }, [jobId, queue])

  useEffect(() => {
    loadJob()
    trackEvent('job_detail_opened', { jobId })
    return () => {
      // Tracking keeps running when the tradie leaves this screen; it stops on the
      // next status change (ADR-0055).
      // Clear any pending notes save timer on unmount
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    }
  }, [jobId, loadJob])

  // Resume GPS when a commute is already running (app restart, screen reopened).
  const jobStatus = job?.status
  useEffect(() => {
    if (jobStatus !== 'COMMUTING') return
    startTracking(jobId).catch((err) => console.warn('Could not resume tracking:', err))
  }, [jobId, jobStatus])

  // Request a fresh link only on explicit share. Never persist it in cached job data.
  const shareCustomerLink = async (purpose: 'track' | 'review') => {
    if (sharing) return
    if (!isConnected) {
      Alert.alert('Connect to share', 'Try again when you’re online.')
      return
    }
    setSharing(true)
    try {
      const result = (await api.post(`/jobs/${jobId}/customer-link`, { purpose })) as any
      const url = result?.data?.url
      if (!url) throw new Error('Link unavailable')
      const message = purpose === 'track' ? "I'm on my way. Track my arrival" : 'Please review my work'
      await Share.share({ message: `${message}: ${url}` })
    } catch {
      Alert.alert('Couldn’t share link', purpose === 'track'
        ? 'Check the trip is active and try again.'
        : 'Check the invoice is paid and the customer hasn’t already reviewed this job.')
    } finally {
      setSharing(false)
    }
  }

  // Debounced notes auto-save (1.5s after user stops typing)
  const handleNotesChange = useCallback(
    (text: string) => {
      setNotes(text)
      if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
      notesSaveTimerRef.current = setTimeout(async () => {
        if (!isConnected) return // skip if offline; notes stored in local state
        try {
          setNotesSaving(true)
          await api.patch(`/jobs/${jobId}/notes`, { notes: text })
          setJob((current: any) => (current ? { ...current, notes: text } : current))
        } catch (err) {
          console.warn('Notes auto-save failed:', err)
        } finally {
          setNotesSaving(false)
        }
      }, 1500)
    },
    [jobId, isConnected],
  )
  useEffect(() => {
    getCurrentPosition()
      .then((coords) => {
        setTradieCoords({ latitude: coords.latitude, longitude: coords.longitude })
        setEtaStatus('LIVE')
      })
      .catch(() => {
        setEtaStatus('STALE')
        api
          .post('/maps/location-event', {
            jobId,
            eventType: 'STALE_LOCATION',
          })
          .catch(() => {})
      })
  }, [jobId])

  // Map directions lookup
  useEffect(() => {
    // Only a real position and a real job location can give a commute time
    if (!tradieCoords) return
    if (!destinationCoords) {
      if (job) setEtaStatus('ROUTE UNAVAILABLE')
      return
    }

    const fetchRoute = async () => {
      try {
        const res = (await api.post('/maps/route', {
          origin: { latitude: tradieCoords.latitude, longitude: tradieCoords.longitude },
          destination: destinationCoords,
        })) as any

        if (res && res.success) {
          setRoutePolyline(res.data.polyline)
          setEtaMins(Math.round((res.data.trafficDurationSeconds || res.data.durationSeconds) / 60))
          setEtaStatus('LIVE')
        }
      } catch (err) {
        console.warn('Route retrieval failed:', err)
        setEtaStatus('ROUTE UNAVAILABLE')
      }
    }

    if (isConnected) {
      fetchRoute()
    } else {
      setEtaStatus('NO SIGNAL')
    }
  }, [job, tradieCoords, destinationCoords, isConnected])

  const handleStatusTransition = async (newStatus: string) => {
    if (!job || transitioning.current) return

    triggerLight()

    if (!isConnected) {
      if (!addToQueue('UPDATE_STATUS', { jobId, status: newStatus, timestamp: new Date().toISOString() })) {
        Alert.alert('Status not saved', 'Open your organisation profile before updating a job offline.')
        return
      }
      setJob({ ...job, status: newStatus })
      Alert.alert('Offline status updated', `Waiting to sync · ${jobStatusDisplay(newStatus).label}`)
      return
    }

    transitioning.current = true
    try {
      if (newStatus === 'COMMUTING') {
        const res = (await api.post(`/jobs/${jobId}/start-commute`)) as any
        if (res?.success) {
          triggerSuccess()
          trackEvent('job_status_changed', { jobId, status: 'COMMUTING' })
          setSmsSent(typeof res.data?.smsSent === 'boolean' ? res.data.smsSent : null)
          setJob({ ...job, status: 'COMMUTING' })
          await startTracking(jobId)
        }
        return
      }

      if (job.status === 'COMMUTING') {
        await stopTracking()
        await api.post(`/jobs/${jobId}/end-commute`).catch(() => undefined)
        setSmsSent(null)
      }

      const res = (await api.patch(`/jobs/${jobId}/status`, { status: newStatus })) as any
      if (res?.success) {
        triggerSuccess()
        trackEvent('job_status_changed', { jobId, status: newStatus })
        setJob({ ...job, ...res.data })

        if (newStatus === 'COMPLETED') {
          Alert.alert('Job Completed', 'Would you like to generate the invoice for this job now?', [
            { text: 'Create Invoice', onPress: () => navigation.navigate('Invoice', { jobId: job.id }) },
            { text: 'Later', style: 'cancel' },
          ])
        }
      }
    } catch (err: any) {
      Alert.alert('Transition Error', err.message || 'Status transition blocked.')
      loadJob()
    } finally {
      transitioning.current = false
    }
  }

  const getSlideTextAndAction = () => {
    if (!job) return { text: '', action: () => {} }
    switch (job.status) {
      case 'UPCOMING':
      case 'PENDING':
        return { text: 'Slide to start commute', action: () => handleStatusTransition('COMMUTING') }
      case 'COMMUTING':
        return { text: 'Slide to arrive and start job', action: () => handleStatusTransition('IN_PROGRESS') }
      case 'IN_PROGRESS':
        return { text: 'Slide to complete job', action: () => handleStatusTransition('COMPLETED') }
      default:
        return { text: '', action: () => {} }
    }
  }

  const saveNotes = async () => {
    if (notesSaveTimerRef.current) clearTimeout(notesSaveTimerRef.current)
    if (!job || notes === (job.notes || '')) return
    if (!isConnected) return

    try {
      await api.patch(`/jobs/${jobId}`, { notes })
      setJob({ ...job, notes })
    } catch (err) {
      console.warn('Failed to save notes:', err)
    }
  }

  const { text: slideText, action: slideAction } = getSlideTextAndAction()

  const plainHeader = <NavHeader title="Job" onLeadingPress={() => navigation.goBack()} />

  if (loading) {
    return (
      <Screen header={plainHeader}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="detail" accessibilityLabel="Loading job details" />
          <SkeletonList rows={3} trailing={false} accessibilityLabel="Loading job info" />
        </View>
      </Screen>
    )
  }

  if (!job) {
    return (
      <Screen header={plainHeader}>
        <View style={styles.center}>
          <EmptyState
            icon="alert"
            title="Couldn’t load this job"
            message="Check your connection and try again."
            actionLabel="Try again"
            onActionPress={loadJob}
          />
        </View>
      </Screen>
    )
  }

  const hasUnsyncedStatus = queue.some((item) => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)
  const photos: string[] = job.photos ?? []
  const status = jobStatusDisplay(job.status)
  const timing = [
    job.scheduledAt ? formatJobTime(new Date(job.scheduledAt)) : '',
    job.estimatedDurationMin ? formatDuration(job.estimatedDurationMin) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  // Keep the label clear of the moving handle on small displays with enlarged text.
  const shortSlide = (width - 128) / fontScale < (job.status === 'COMMUTING' ? 215 : 180)
  const compactLabel =
    job.status === 'IN_PROGRESS' ? 'Slide to finish' : job.status === 'COMMUTING' ? 'Arrive & start' : 'Start commute'
  const primaryAction = slideText ? (
    <SlideAction
      label={shortSlide ? compactLabel : slideText}
      accessibilityHint={shortSlide ? slideText + '. Double tap to confirm.' : undefined}
      onComplete={slideAction}
    />
  ) : job.status === 'COMPLETED' ? (
    <Button
      label="Generate invoice"
      wrapLabel
      size="sm"
      style={styles.action}
      onPress={() => navigation.navigate('Invoice', { jobId: job.id })}
    />
  ) : null

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <Screen
        scroll
        scrollRef={scrollRef}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        contentStyle={[
          styles.content,
          width < 360 && styles.narrow,
          !primaryAction && { paddingBottom: insets.bottom + 24 },
        ]}
        header={
          <NavHeader
            title={scrollHeader.compact ? job.title : 'Job'}
            divider="onScroll"
            scrolled={scrollHeader.scrolled}
            onLeadingPress={() => navigation.goBack()}
            onTitlePress={scrollHeader.compact ? () => scrollHeader.scrollToTop(scrollRef.current) : undefined}
            right={
              hasUnsyncedStatus ? (
                <View style={styles.unsyncedIcon} accessible accessibilityLabel="Status change waiting to sync">
                  <Icon name="wifiOff" size={20} color={colors.warnText} />
                </View>
              ) : undefined
            }
          />
        }
        footer={primaryAction ? <ScreenFooter divider>{primaryAction}</ScreenFooter> : undefined}
      >
        <View style={styles.summary}>
          <View style={styles.statusRow}>
            <AppText variant="label" style={styles.ink} weight="600">
              {status.label}
            </AppText>
            {timing ? (
              <AppText variant="label" style={styles.ink} tabular>
                {timing}
              </AppText>
            ) : null}
          </View>
          <AppText variant="heading" accessibilityRole="header" style={styles.ink}>
            {job.title}
          </AppText>
          {job.address ? (
            <View style={styles.address}>
              <Icon name="mapPin" size={16} color={ink} />
              <AppText variant="bodySm" style={[styles.flex, styles.ink]}>
                {job.address}
              </AppText>
            </View>
          ) : null}
          {hasUnsyncedStatus ? (
            <AppText variant="label" style={styles.ink}>
              Waiting to sync
            </AppText>
          ) : null}
        </View>

        {job.source === 'CUSTOMER_BOOKING' && job.enquiryId ? (
          <View style={styles.trackingCard}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              Customer request
            </AppText>
            <AppText>{job.description}</AppText>
            {job.status === 'DRAFT' ? (
              <RequestActions jobId={job.id} onRefresh={loadJob} />
            ) : job.status === 'UPCOMING' && !job.scheduledAt ? (
              <AppText tone="muted">Accepted. Contact the customer to agree on a time and address.</AppText>
            ) : null}
          </View>
        ) : null}

        <View style={[styles.contact, compact && styles.stacked]}>
          <View style={styles.identity}>
            <Avatar name={job.customerName || 'Customer'} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{job.customerName || 'No customer name'}</AppText>
              {job.customerPhone ? (
                <AppText variant="label" tone="muted">
                  {job.customerPhone}
                </AppText>
              ) : null}
            </View>
          </View>
          <View style={styles.contactButtons}>
            {(['Call', 'Message'] as const).map((label) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint={job.customerName || job.customerPhone || 'No phone number'}
                disabled={!job.customerPhone}
                accessibilityState={{ disabled: !job.customerPhone }}
                onPress={() => Linking.openURL((label === 'Call' ? 'tel:' : 'sms:') + job.customerPhone)}
                style={({ pressed }) => [
                  styles.contactButton,
                  compact && styles.wideButton,
                  (pressed || !job.customerPhone) && styles.dim,
                ]}
              >
                <Icon name={label === 'Call' ? 'phone' : 'message'} size={20} color={colors.ctaTintText} />
                {compact ? (
                  <AppText variant="label" style={styles.contactLabel}>
                    {label}
                  </AppText>
                ) : null}
              </Pressable>
            ))}
          </View>
        </View>

        {sharing ? <AppText accessibilityLiveRegion="polite">Preparing link…</AppText> : null}
        {job.status === 'COMPLETED' || job.status === 'INVOICED' ? (
          <View style={styles.trackingCard}>
            <SectionLabel label="Customer review" />
            <AppText tone="muted">After payment, send a single-use link valid for 14 days.</AppText>
            <Button label="Share review link" variant="secondary" disabled={sharing}
              style={styles.action} wrapLabel onPress={() => shareCustomerLink('review')} />
          </View>
        ) : null}
        {job.status === 'COMMUTING' ? (
          <View style={styles.trackingCard}>
            <SectionLabel label="Customer tracking link" />
            <AppText tone="muted">
              {smsSent === true
                ? 'Sent to your customer by text. You can share it again.'
                : smsSent === false
                ? 'Not sent by text. Share it with your customer so they can follow your arrival.'
                : 'Your customer can follow your arrival with this link.'}
            </AppText>
            <Button
              label="Share tracking link"
              icon="message"
              variant="secondary"
              size="sm"
              wrapLabel
              style={styles.action}
              disabled={sharing}
              onPress={() => shareCustomerLink('track')}
              accessibilityLabel="Share tracking link with customer"
            />
          </View>
        ) : null}

        <TradieMapView
          tradieCoords={tradieCoords}
          destinationCoords={destinationCoords}
          polyline={routePolyline}
          etaMins={etaMins}
          etaStatus={etaStatus}
        />

        <View style={styles.trackingCard}>
          <View style={styles.notesHeader}>
            <AppText variant="navTitle" accessibilityRole="header">
              Notes
            </AppText>
            {notesSaving && (
              <AppText variant="caption" tone="muted" style={styles.savingText}>
                Saving...
              </AppText>
            )}
          </View>
          <TextInput
            style={styles.notesInput}
            multiline
            placeholder="Add specific job issues, requirements, or list materials used..."
            value={notes}
            onChangeText={handleNotesChange}
            onEndEditing={saveNotes}
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel="Job notes"
          />
        </View>

        {photos.length > 0 ? (
          <View>
            <SectionLabel label="Photos" style={styles.sectionLabel} />
            <View style={styles.photoGrid}>
              {photos.map((uri, i) => (
                <Image
                  key={uri}
                  source={{ uri }}
                  style={styles.photoItem}
                  accessible
                  accessibilityLabel={`Job photo ${i + 1} of ${photos.length}`}
                />
              ))}
            </View>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skeletonWrap: {
    paddingTop: t.space.m,
    gap: t.space.ml,
  },
  content: { paddingTop: t.space.sm, paddingBottom: t.space.l, gap: t.space.sm },
  narrow: { paddingHorizontal: t.space.m },
  action: { minHeight: 48 },
  unsyncedIcon: {
    width: t.size.touch,
    height: t.size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
    borderRadius: t.radius.card,
    padding: t.space.m,
    gap: t.space.s,
  },
  ink: { color: t.scheme === 'dark' ? t.colors.text : t.colors.onInverse },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.space.xs,
  },
  address: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  contact: {
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    padding: t.space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  identity: { flexDirection: 'row', flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: t.space.s },
  contactButtons: { flexDirection: 'row', gap: t.space.s },
  contactButton: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: t.colors.ctaTint,
  },
  wideButton: { flex: 1, padding: t.space.xs, borderRadius: t.radius.control },
  contactLabel: { color: t.colors.ctaTintText },
  dim: { opacity: 0.55 },
  trackingCard: { gap: t.space.s, borderRadius: t.radius.card, backgroundColor: t.colors.surface, padding: t.space.m },
  sectionLabel: {
    marginBottom: t.space.s,
  },
  notesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  savingText: {
    fontStyle: 'italic',
  },
  notesInput: {
    backgroundColor: t.colors.fill,
    borderRadius: t.radius.control,
    padding: t.space.m,
    minHeight: 96,
    textAlignVertical: 'top',
    fontSize: t.type.bodySm.fontSize,
    color: t.colors.text,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space.sm,
  },
  photoItem: {
    width: 80,
    height: 80,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.fill,
  },
}))
