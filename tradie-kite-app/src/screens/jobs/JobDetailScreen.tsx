import { useJobNotes } from './useJobNotes'
import { RequestSchedule } from '../../components/jobs/RequestSchedule'
import { useJobFormScroll } from '../../components/jobs/JobForm'
import { RequestActions } from '../../components/jobs/RequestActions'
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import {
  View,
  Linking,
  Pressable,
  useWindowDimensions,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Share,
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
import { JobPhotos } from './JobPhotos'
import { localJob, pendingJobs } from '../../offline/jobs'
import { saveSnapshot, snapshotOwner } from '../../offline/snapshots'
import { useNetworkState } from '../../hooks/useNetworkState'
import { startTracking, stopTracking, getCurrentPosition } from '../../services/location'
import { useHaptics } from '@tradiemate/ui-native'
import { trackEvent } from '../../services/analytics'
import { isToday } from 'date-fns'
import { jobStatusDisplay, needsAppointment } from '../../utils/jobStatus'
import { formatClock, formatDuration, formatNextUp } from '../../utils/when'

/** JobDetail.dc.html status line: "Today 8:00 AM", "Tomorrow 9:00 AM", "Thu 17 Dec 9:00 AM". */
function formatJobTime(date: Date): string {
  return isToday(date) ? `Today ${formatClock(date)}` : formatNextUp(date)
}

export function JobDetailScreen({ route, navigation }: any) {
  const { addToQueue, queue, resolveId } = useOfflineQueue()
  const jobId = resolveId?.(route.params.jobId) ?? route.params.jobId
  const pending = useRef(queue)
  pending.current = queue
  const local = jobId.startsWith('local-job-')
  const { colors, scheme } = useTheme()
  const { width, fontScale } = useWindowDimensions()
  const ink = scheme === 'dark' ? colors.text : colors.onInverse
  const compact = width < 360 || fontScale > 1.25
  const transitioning = useRef(false)
  const form = useJobFormScroll()
  const scrollRef = form.scroll
  const scrollHeader = useScrollHeader({ compactThreshold: 64 })
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { isConnected } = useNetworkState()
  const { triggerLight, triggerSuccess } = useHaptics()

  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const queuedNotes = queue.some(item => item.action === 'UPDATE_NOTES' && item.payload.jobId === jobId)
  const { notes, notesSaving, saveFailed, loadNotes, handleNotesChange, saveNotes } = useJobNotes(
    jobId, !!isConnected && !local && !queuedNotes, text => addToQueue('UPDATE_NOTES', { jobId, notes: text }),
  )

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
    const owner = snapshotOwner()
    const cached = localJob(jobId)
    const display = (record?: typeof cached) => {
      if (owner !== snapshotOwner()) return
      const current = pendingJobs(record ? [record] : [], pending.current).find(row => row.id === jobId)
      setJob(current ?? null)
      loadNotes(current?.notes ?? '')
    }
    try {
      setLoading(true)
      if (local || (!isConnected && cached)) return display(cached)
      const res = (await api.get(`/jobs/${jobId}`)) as any
      if (res?.success && res.data?.id === jobId) {
        saveSnapshot(owner, 'job:' + jobId, res.data)
        display(res.data)
      }
    } catch {
      display(cached)
    } finally {
      setLoading(false)
    }
  }, [jobId, local, isConnected, loadNotes])

  // Refresh after creating, voiding or paying in either navigation stack.
  useEffect(() => navigation.addListener?.('focus', loadJob), [navigation, loadJob])

  useEffect(() => {
    loadJob()
    trackEvent('job_detail_opened', { jobId })
  }, [jobId, loadJob])

  // Resume GPS when a commute is already running (app restart, screen reopened).
  const jobStatus = job?.status
  const awaitingSchedule = needsAppointment(job)
  const canTrack = !awaitingSchedule && job?.canTrack === true && !!isConnected && !local
  const offerCommute = canTrack && isConnected && (jobStatus === 'UPCOMING' || jobStatus === 'PENDING')
  useEffect(() => {
    if (!canTrack || jobStatus !== 'COMMUTING') return
    startTracking(jobId).catch((err) => console.warn('Could not resume tracking:', err))
  }, [jobId, jobStatus, canTrack])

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

  const openInvoice = async () => {
    const owner = snapshotOwner()
    const open = () => {
      if (snapshotOwner() === owner) navigation.navigate('Invoice', { jobId })
    }
    if (await saveNotes()) open()
    else if (snapshotOwner() === owner) {
      Alert.alert('Latest notes not saved', 'Try again or enter invoice items manually. Your edits stay here.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Enter manually', onPress: open },
        { text: 'Retry', onPress: openInvoice },
      ])
    }
  }

  useEffect(() => {
    if (!canTrack || !destinationCoords || (!offerCommute && jobStatus !== 'COMMUTING')) return
    let cancelled = false
    getCurrentPosition(jobId)
      .then((coords) => {
        if (cancelled) return
        setTradieCoords({ latitude: coords.latitude, longitude: coords.longitude })
        setEtaStatus('LIVE')
      })
      .catch(() => {
        if (!cancelled) setEtaStatus('STALE')
      })
    return () => { cancelled = true }
  }, [jobId, canTrack, destinationCoords, offerCommute, jobStatus])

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

    if (!isConnected || local) {
      if (!addToQueue('UPDATE_STATUS', {
        jobId, status: newStatus, timestamp: new Date().toISOString(), expectedVersion: job.version,
      })) {
        Alert.alert('Status not saved', 'Open your organisation profile before updating a job offline.')
        return
      }
      setJob({ ...job, status: newStatus, version: job.version == null ? undefined : job.version + 1 })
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
            { text: 'Create Invoice', onPress: openInvoice },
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
    if (!job || awaitingSchedule) return { text: '', action: () => {} }
    switch (job.status) {
      case 'UPCOMING':
      case 'PENDING':
        return offerCommute
          ? { text: 'Slide to start commute', action: () => handleStatusTransition('COMMUTING') }
          : { text: 'Slide to start job', action: () => handleStatusTransition('IN_PROGRESS') }
      case 'COMMUTING':
        return { text: 'Slide to arrive and start job', action: () => handleStatusTransition('IN_PROGRESS') }
      case 'IN_PROGRESS':
        return { text: 'Slide to complete job', action: () => handleStatusTransition('COMPLETED') }
      default:
        return { text: '', action: () => {} }
    }
  }

  const { text: slideText, action: slideAction } = getSlideTextAndAction()
  // Newer iOS stacks recognise back swipes anywhere. Reserve just the slider's
  // footer, including its optional button and safe area, for the job action.
  const [footerTop, setFooterTop] = useState<number>()
  const swipeLimit = slideText ? footerTop : undefined
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'ios') return
    navigation.setOptions?.({
      gestureResponseDistance: swipeLimit === undefined ? undefined : { bottom: swipeLimit },
    })
  }, [navigation, swipeLimit])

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

  const hasUnsyncedStatus = local || queue.some(item =>
    (item.action === 'UPDATE_STATUS' || item.action === 'UPDATE_NOTES') && item.payload.jobId === jobId)
  const photos: string[] = job.photos ?? []
  const status = jobStatusDisplay(awaitingSchedule ? 'UNSCHEDULED' : job.status)
  const timing = [
    job.scheduledAt ? formatJobTime(new Date(job.scheduledAt)) : '',
    job.estimatedDurationMin ? formatDuration(job.estimatedDurationMin) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  // Keep the label clear of the moving handle on small displays with enlarged text.
  const shortSlide = (width - 128) / fontScale < (job.status === 'COMMUTING' ? 215 : 180)
  const compactLabel =
    job.status === 'IN_PROGRESS' ? 'Slide to finish' : job.status === 'COMMUTING' ? 'Arrive & start' : offerCommute ? 'Start commute' : 'Start job'
  const primaryAction = slideText ? (
    <SlideAction
      label={shortSlide ? compactLabel : slideText}
      accessibilityHint={shortSlide ? slideText + '. Double tap to confirm.' : undefined}
      onComplete={slideAction}
    />
  ) : job.invoice ? (
    <Button
      label={job.invoice.status === 'PAID' ? 'View paid invoice' : 'View invoice'}
      accessibilityHint={`Opens ${job.invoice.invoiceNumber}`}
      wrapLabel
      size="sm"
      style={styles.action}
      onPress={() => navigation.navigate('Invoices', {
        screen: 'InvoiceDetail',
        initial: false,
        params: { invoice: { ...job.invoice, jobTitle: job.title, customerName: job.customerName } },
      })}
    />
  ) : job.status === 'COMPLETED' ? (
    <Button
      label="Generate invoice"
      wrapLabel
      size="sm"
      style={styles.action}
      onPress={openInvoice}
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
        footer={primaryAction ? (
          <View onLayout={event => setFooterTop(event.nativeEvent.layout.y)}>
            <ScreenFooter divider>
              {primaryAction}
              {offerCommute ? (
                <Button label="Start without tracking" variant="text" size="sm" wrapLabel
                  onPress={() => handleStatusTransition('IN_PROGRESS')} />
              ) : null}
            </ScreenFooter>
          </View>
        ) : undefined}
      >
        <View ref={form.content} collapsable={false} style={styles.summary}>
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
            ) : awaitingSchedule ? (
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

        {awaitingSchedule ? (
          <View style={styles.trackingCard}>
            <RequestSchedule key={job.id} job={job} form={form} online={!!isConnected} onRefresh={loadJob} />
          </View>
        ) : null}

        {sharing ? <AppText accessibilityLiveRegion="polite">Preparing link…</AppText> : null}
        {job.invoice?.status === 'PAID' ? (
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

        {!awaitingSchedule && job.status !== 'DRAFT' ? (
          <TradieMapView
            tradieCoords={tradieCoords}
            destinationCoords={destinationCoords}
            polyline={routePolyline}
            etaMins={etaMins}
            etaStatus={etaStatus}
          />
        ) : null}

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
            maxLength={5000}
            placeholder="Add specific job issues, requirements, or list materials used..."
            value={notes}
            onChangeText={handleNotesChange}
            onEndEditing={saveNotes}
            placeholderTextColor={colors.textSubtle}
            accessibilityLabel="Job notes"
          />
          {saveFailed && (
            <Button label="Notes not saved · Retry" variant="text" wrapLabel onPress={saveNotes} />
          )}
        </View>

        <JobPhotos jobId={jobId} photos={photos} reload={loadJob} />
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
}))
