import { beginJobCommand, pendingTrip } from '../../offline/jobCommand'
import { Group, SectionIcon } from '../../components/shared/Group'
import { useJobNotes, useJobNotesExit } from './useJobNotes'
import { JobStatusReview } from './JobStatusReview'
import { JobNotesConflict } from './JobNotesConflict'
import { useAppTranslation } from '../../i18n'
import { RescheduleJob } from '../../components/jobs/RescheduleJob'
import { RequestSchedule } from '../../components/jobs/RequestSchedule'
import { useJobFormScroll } from '../../components/jobs/JobForm'
import { useFieldVisibility } from '../../components/shared/FormField'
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
  StatusText,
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
import type { LocalJobInput } from '../../offline/repositories/jobRepository'
import { saveSnapshot, snapshot, snapshotOwner } from '../../offline/snapshots'
import { useNetworkState } from '../../hooks/useNetworkState'
import { startTracking, stopTracking, getCurrentPosition } from '../../services/location'
import { useHaptics } from '@tradiemate/ui-native'
import { trackEvent } from '../../services/analytics'
import { formatAUD } from '../../utils/gst'
import { readInvoiceQuotes } from '../invoices/AcceptedQuote'
import { invoiceDisplayAmount } from '../invoices/invoiceBalance'
import { useAuthStore } from '../../store/auth.store'
import { appointmentLabel } from '../../utils/appointmentTime'
import { jobStatusDisplay, needsAppointment, needsResponse } from '../../utils/jobStatus'
import { formatDuration } from '../../utils/when'

// Only show the builder's saved, validated proposal. The job response does not
// contain a quote and multiple proposals must never be treated as a single bill.
function SavedJobQuote({ jobId }: { jobId: string }) {
  const styles = useStyles()
  const profile = useAuthStore(state => state.profileContextCurrent ? state.profileContext?.activeProfile : undefined)
  const quote = useMemo(() => {
    if (!profile?.id || (profile.role !== 'owner' && profile.role !== 'manager')) return
    try {
      const choices = readInvoiceQuotes(snapshot(`invoice-quotes:${profile.role}:${jobId}`))
      return choices.length === 1 ? choices[0] : undefined
    } catch {
      // An incomplete cache does not prevent working on the job.
      return
    }
  }, [jobId, profile])
  if (!quote) return null
  return (
    <View style={styles.section}>
      <View style={styles.statusRow}>
        <AppText variant="navTitle" accessibilityRole="header">Accepted quote</AppText>
        <AppText variant="label" tone="muted">Saved copy</AppText>
      </View>
      {quote.items.map((item, index) => (
        <View key={index} style={styles.statusRow}>
          <View style={styles.lineItem}>
            <AppText variant="bodyStrong">{item.description}</AppText>
            <AppText variant="label" tone="muted">{item.quantity} × {formatAUD(item.unitPriceCents)}</AppText>
          </View>
          <AppText variant="bodyStrong" tabular>{formatAUD(item.lineTotalCents)}</AppText>
        </View>
      ))}
      <View style={styles.statusRow}>
        <AppText variant="label" tone="muted">
          {quote.gstCents ? `Incl. ${formatAUD(quote.gstCents)} GST` : 'No GST'}
        </AppText>
        <AppText variant="subtitle" tabular>{formatAUD(quote.totalCents)}</AppText>
      </View>
    </View>
  )
}

// Only the frame observes scroll thresholds. The map, notes, photos and footer
// remain the same React elements throughout the gesture.
function JobDetailFrame({ form, title, onBack, right, statusLine, afterTitle, children, ...screen }: {
  form: ReturnType<typeof useJobFormScroll>
  title: string
  onBack: () => void
  right?: React.ReactNode
  statusLine: React.ReactNode
  afterTitle: React.ReactNode
} & Pick<React.ComponentProps<typeof Screen>, 'contentStyle' | 'footer' | 'children'>) {
  const styles = useStyles()
  const { space } = useTheme()
  const { fontScale } = useWindowDimensions()
  const [titleBottom, setTitleBottom] = useState(64)
  const { compact, scrolled, onScroll, scrollEventThrottle, scrollToTop } =
    useScrollHeader({ compactThreshold: titleBottom })
  return (
    <Screen {...screen} scroll scrollRef={form.scroll} onScroll={onScroll} scrollEventThrottle={scrollEventThrottle}
      header={
        <NavHeader title="Job" onLeadingPress={onBack} right={right} divider="onScroll" scrolled={scrolled}
          compactTitle={{ title, visible: compact, onPress: () => scrollToTop(form.scroll.current) }} />
      }
    >
      <View ref={form.content} collapsable={false} style={styles.summary}>
        <AppText key={fontScale} variant="heading" accessibilityRole="header"
          accessibilityElementsHidden={compact}
          importantForAccessibility={compact ? 'no-hide-descendants' : 'auto'}
          onLayout={({ nativeEvent: { layout } }) => {
            // The summary follows the scroll container's top padding. Either row can wrap.
            setTitleBottom(space.sm + layout.y + layout.height)
          }}
        >
          {title}
        </AppText>
        {statusLine}
        {afterTitle}
      </View>
      {children}
    </Screen>
  )
}

export function JobDetailScreen({ route, navigation }: any) {
  const { addToQueue, queue, resolveId, reviewStatus, syncing, syncQueue } = useOfflineQueue()
  const jobId = resolveId?.(route.params.jobId) ?? route.params.jobId
  const pending = useRef(queue)
  pending.current = queue
  const local = jobId.startsWith('local-job-')
  const { colors, size, space } = useTheme()
  const { t, language } = useAppTranslation()
  const { width, height, fontScale } = useWindowDimensions()
  const compact = width / fontScale < 370
  const transitioning = useRef(false)
  const [rescheduling, setRescheduling] = useState(false)
  const form = useJobFormScroll()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { isConnected } = useNetworkState()
  const { triggerLight, triggerSuccess } = useHaptics()

  const [job, setJob] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const displayedOwner = useRef<string | undefined>(undefined)
  const latestLoad = useRef(0)
  const statusItem = queue.find(item => item.action === 'UPDATE_STATUS' && item.payload.jobId === jobId)
  const reviewItem = statusItem?.statusConflict ? statusItem : queue.find(item =>
    item.requiresCompletion && item.payload.jobId === jobId)
  const [verified, setVerified] = useState<{ id: string; record: typeof job }>()
  const queuedNotes = queue.find(item => item.action === 'UPDATE_NOTES' && item.payload.jobId === jobId)
  const [review, setReview] = useState<{ id: string; notes: string }>()
  const rememberNotes = (text: string) => {
    const cached = snapshot<LocalJobInput>('job:' + jobId)
    if (cached?.id === jobId) saveSnapshot(snapshotOwner(), 'job:' + jobId, { ...cached, notes: text })
  }
  const noteState = useJobNotes(
    jobId, !!isConnected && !local && !queuedNotes,
    (text, baseNotes, conflict) => addToQueue('UPDATE_NOTES', { jobId, notes: text, baseNotes }, undefined, conflict),
    rememberNotes,
  )
  const { notes, notesSaving, saveFailed, loadNotes, handleNotesChange, saveNotes } = noteState
  useJobNotesExit(navigation, noteState)
  const conflict = queuedNotes?.noteConflict && !noteState.dirty ? queuedNotes : undefined
  const conflictId = conflict?.id

  // Map Routing parameters
  const [tradieCoords, setTradieCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [routePolyline, setRoutePolyline] = useState<string | null>(null)
  const [etaMins, setEtaMins] = useState<number | null>(null)
  const [etaStatus, setEtaStatus] = useState<'LIVE' | 'STALE' | 'NO SIGNAL' | 'ROUTE UNAVAILABLE'>('LIVE')
  const { row: notesRow, focused: notesFocused, setFocused: setNotesFocused } = useFieldVisibility(form)
  const notesRef = useRef<TextInput>(null)
  const [sharing, setSharing] = useState(false)
  const [smsSent, setSmsSent] = useState<boolean | null>(null)

  const destinationCoords = useMemo(() => {
    const latitude = parseFloat(job?.lat)
    const longitude = parseFloat(job?.lng)
    // The API saves 0,0 when it could not find the address, so that is "no location" too
    const found = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0)
    return found ? { latitude, longitude } : null
  }, [job?.lat, job?.lng])

  const tripProfile = useAuthStore(state => state.profileContextCurrent && state.profileNotice !== 'writePaused'
    ? state.profileContext?.activeProfile?.id : undefined)
  const loadJob = useCallback(async () => {
    // Reconnecting and finishing a queued upload can request the same job at
    // once. Only the newest read may replace the photo list or its snapshot.
    const load = ++latestLoad.current
    const owner = snapshotOwner()
    const cached = localJob(jobId)
    const display = (record?: typeof cached) => {
      if (load !== latestLoad.current || owner !== snapshotOwner()) return
      const current = pendingJobs(record ? [record] : [], pending.current).find(row => row.id === jobId)
      displayedOwner.current = owner
      setJob(current ?? null)
      loadNotes(local ? current?.notes ?? '' : current?.notes)
    }
    try {
      setLoading(true)
      setReview(undefined)
      setVerified(undefined)
      if (local || (!isConnected && cached)) return display(cached)
      const trip = tripProfile && pendingTrip(owner, jobId)
      const path = '/jobs/' + jobId
      const res = (trip && tripProfile ? await api.get(path, {
        headers: { 'X-Expected-Profile-Id': tripProfile, 'X-Trip-Command-Key': trip.key },
      }) : await api.get(path)) as any
      if (load === latestLoad.current && owner === snapshotOwner() && res?.success && res.data?.id === jobId) {
        if (trip && res.tripReceipt?.appliedVersion === trip.version + 1 &&
            res.data.version >= res.tripReceipt.appliedVersion) {
          const command = pendingTrip(owner, jobId)
          if (command?.key === trip.key) {
            if (res.tripReceipt.active && res.data.status === 'COMMUTING') {
              setSmsSent(typeof res.tripReceipt.smsSent === 'boolean' ? res.tripReceipt.smsSent : null)
            }
            if (typeof res.tripReceipt.smsSent === 'boolean' || !res.tripReceipt.active) {
              beginJobCommand(owner, jobId, trip.version, 'COMMUTING')?.confirmed()
            }
          }
        }
        // Compare only with an online read for this conflict, never the local projection.
        if (conflictId && (res.data.notes === null || typeof res.data.notes === 'string')) {
          setReview({ id: conflictId, notes: res.data.notes ?? '' })
        }
        if (reviewItem && !reviewStatus(reviewItem, res.data, 'refresh')) {
          setVerified({ id: reviewItem.id, record: res.data })
        }
        saveSnapshot(owner, 'job:' + jobId, res.data)
        display(res.data)
      }
    } catch {
      display(cached)
    } finally {
      if (load === latestLoad.current) setLoading(false)
    }
  }, [jobId, local, isConnected, loadNotes, conflictId, reviewItem, reviewStatus, tripProfile])

  // Refresh after creating, voiding or paying in either navigation stack.
  useEffect(() => navigation.addListener?.('focus', loadJob), [navigation, loadJob])

  useEffect(() => { loadJob() }, [loadJob, statusItem?.id])
  useEffect(() => { trackEvent('job_detail_opened', { jobId }) }, [jobId])
  useEffect(() => {
    if (conflictId) setNotesFocused(false)
  }, [conflictId, setNotesFocused])

  // Resume GPS when a commute is already running (app restart, screen reopened).
  const jobStatus = job?.status
  const awaitingSchedule = needsAppointment(job)
  const canTrack = !awaitingSchedule && job?.canTrack === true && !!isConnected && !local
  const offerCommute = canTrack && jobStatus === 'UPCOMING'
  const tripPreview = useRef<typeof job>(null)
  React.useLayoutEffect(() => {
    tripPreview.current = offerCommute ? job : null
    return () => { tripPreview.current = null }
  }, [offerCommute, job])
  const phone = (value?: string | null) => value?.replace(/\D/g, '') ?? ''
  const digits = phone(job?.customerPhone).slice(-4)
  const tripNotice = t(digits ? 'fieldEditor.preview' : 'fieldEditor.noPhone', {
    name: job?.customerName || t('fieldEditor.customer'), digits,
  })
  // Large text must never trap the form behind a tall sticky footer.
  const inlineTrip = offerCommute && (height < 600 || fontScale > 1.4)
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
      if (snapshotOwner() === owner) navigation.navigate('Invoice', {
        jobId, jobTitle: job.title, customerName: job.customerName ?? undefined,
      })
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
    if (!job || statusItem?.statusConflict || (statusItem && isConnected && !local) || transitioning.current || noteState.owner !== snapshotOwner()) return
    if (newStatus === 'COMMUTING' && !offerCommute) return

    if (!Number.isSafeInteger(job.version) || job.version < 1 ||
        ((!local && isConnected) && !tripProfile)) {
      Alert.alert(t('fieldEditor.reviewTitle'), t('fieldEditor.reviewProfile'))
      return
    }
    const reserve = () => beginJobCommand(noteState.owner, jobId, job.version, newStatus)
    const cannotResume = () => Alert.alert(t('fieldEditor.reviewTitle'), t('fieldEditor.reviewVersion'))
    triggerLight()

    if (!isConnected || local) {
      if (newStatus === 'COMMUTING' || newStatus === 'UPCOMING') return
      const command = reserve()
      if (!command) return cannotResume()
      if (!addToQueue('UPDATE_STATUS', {
        jobId, status: newStatus, timestamp: new Date().toISOString(), expectedVersion: job.version,
        ...(job.scheduledAt && { previousSchedule: job.scheduledAt, previousZone: job.appointmentTimeZone }),
      }, command.key)) {
        Alert.alert('Status not saved', 'Open your organisation profile before updating a job offline.')
        return
      }
      command.confirmed() // responsibility for the key has passed to the queue
      setJob({ ...job, status: newStatus, version: job.version + 1 })
      Alert.alert('Offline status updated', `Waiting to sync · ${jobStatusDisplay(newStatus).label}`)
      return
    }

    transitioning.current = true
    let command: ReturnType<typeof reserve>
    try {
      if (newStatus === 'COMMUTING') {
        // The server looks up the linked customer's latest phone when it sends the SMS.
        // Recheck the full recipient even when two numbers share their last four digits.
        const current = () => tripPreview.current === job && noteState.owner === snapshotOwner() &&
          navigation.isFocused?.() !== false
        if (!current()) return
        const unavailable = () => Alert.alert(t('fieldEditor.tripNotStarted'), t('fieldEditor.tripUnavailable'))
        if (!tripProfile) return unavailable()
        const options = { headers: { 'X-Expected-Profile-Id': tripProfile } }
        const check = await api.get<unknown, { success: boolean; data: typeof job }>('/jobs/' + jobId, options).catch(() => null)
        if (!current()) return
        if (!check?.success || check.data?.id !== jobId) return unavailable()
        const fresh = check.data
        if (fresh.version !== job.version || fresh.status !== 'UPCOMING' || fresh.canTrack !== true || needsAppointment(fresh) ||
            fresh.customerId !== job.customerId || phone(fresh.customerPhone) !== phone(job.customerPhone) ||
            fresh.customerName?.trim() !== job.customerName?.trim()) {
          saveSnapshot(noteState.owner, 'job:' + jobId, fresh)
          setJob(pendingJobs([fresh], pending.current).find(row => row.id === jobId) ?? fresh)
          Alert.alert(t('fieldEditor.tripNotStarted'), t('fieldEditor.tripReview'))
          return
        }
        command = reserve()
        if (!command) return cannotResume()
        const res = (await api.post(`/jobs/${jobId}/start-commute`, { expectedVersion: job.version }, {
          headers: { ...options.headers, 'Idempotency-Key': command.key },
        })) as any
        if (noteState.owner !== snapshotOwner()) return
        if (!res?.success) throw new Error('Trip status unknown')
        if (typeof res.data?.smsSent === 'boolean') command.confirmed()
        if (res.replay && (!res.data?.active || res.data.status !== 'COMMUTING')) return loadJob()
        triggerSuccess()
        trackEvent('job_status_changed', { jobId, status: 'COMMUTING' })
        setSmsSent(typeof res.data?.smsSent === 'boolean' ? res.data.smsSent : null)
        // The COMMUTING effect starts or resumes GPS exactly once.
        setJob({ ...job, status: 'COMMUTING', version: res.data?.version })
        return
      }

      command = reserve()
      if (!command) return cannotResume()
      if (job.status === 'COMMUTING') {
        await stopTracking()
        await api.post(`/jobs/${jobId}/end-commute`, {}, { headers: { 'X-Expected-Profile-Id': tripProfile } }).catch(() => undefined)
        setSmsSent(null)
      }

      if (noteState.owner !== snapshotOwner()) return
      const res = (await api.patch(`/jobs/${jobId}/status`,
        { status: newStatus, expectedVersion: job.version },
        { headers: { 'X-Expected-Profile-Id': tripProfile, 'Idempotency-Key': command.key } })) as any
      if (noteState.owner !== snapshotOwner()) return
      if (res?.success) {
        command.confirmed()
        if (res.replay) return loadJob()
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
      if (noteState.owner !== snapshotOwner()) return
      if (err.status === 400 || err.status === 422 || err.code === 'JOB_VERSION_CONFLICT') command?.confirmed()
      if (err.code === 'JOB_VERSION_CONFLICT') {
        if (command && (newStatus === 'IN_PROGRESS' || newStatus === 'COMPLETED')) {
          addToQueue('UPDATE_STATUS', { jobId, status: newStatus, expectedVersion: job.version,
            previousSchedule: job.scheduledAt, previousZone: job.appointmentTimeZone, reviewRequired: true }, command.key)
        }
        Alert.alert(t('fieldEditor.reviewTitle'), t('fieldEditor.reviewVersion'))
      } else if (newStatus === 'COMMUTING') {
        setSmsSent(null)
        Alert.alert(t('fieldEditor.checkTrip'), t('fieldEditor.checkMessage'))
      } else if (command && (!err.status || err.status >= 500 || err.status === 408) &&
          (newStatus === 'IN_PROGRESS' || newStatus === 'COMPLETED')) {
        // The server may have committed before the transport failed. Retain exactly the same intent.
        if (addToQueue('UPDATE_STATUS', { jobId, status: newStatus, expectedVersion: job.version,
          previousSchedule: job.scheduledAt, previousZone: job.appointmentTimeZone }, command.key)) command.confirmed()
      } else Alert.alert('Transition Error', err.message || 'Status transition blocked.')
      await loadJob()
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
          ? { text: t(digits ? 'fieldEditor.slideShare' : 'fieldEditor.slideTrip'), action: () => handleStatusTransition('COMMUTING') }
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
  const swipeLimit = slideText && !inlineTrip && !rescheduling ? footerTop : undefined
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'ios') return
    navigation.setOptions?.({
      gestureResponseDistance: swipeLimit === undefined ? undefined : { bottom: swipeLimit },
    })
  }, [navigation, swipeLimit])

  const plainHeader = <NavHeader title="Job" onLeadingPress={() => navigation.goBack()} />

  // Keep the picker and its pending-photo observer mounted during a refresh.
  if ((loading || job) && (job?.id !== jobId || displayedOwner.current !== noteState.owner)) {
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

  // A note waiting for review cannot change the appointment or its version.
  const hasUnsyncedStatus = local || queue.some(item => item.payload.jobId === jobId &&
    (item.action === 'UPDATE_STATUS' || (item.action === 'UPDATE_NOTES' && !item.noteConflict)))
  const photos: string[] = job.photos ?? []
  const isClosed = ['COMPLETED', 'INVOICED', 'CANCELLED'].includes(job.status)
  const status = jobStatusDisplay(awaitingSchedule ? 'UNSCHEDULED' : job.status)
  const timing = [
    job.scheduledAt ? appointmentLabel(job.scheduledAt, job.appointmentTimeZone, language, t('appointment.unconfirmed')) : '',
    job.estimatedDurationMin ? formatDuration(job.estimatedDurationMin).replace(/ /g, '\u00a0') : '',
  ]
    .filter(Boolean)
    .join(' · ')

  // The centred label reserves a 64 pt handle lane at each end of the track.
  const trackWidth = width - 2 * (width < 360 ? space.m : size.screenPadding)
  const shortSlide = !offerCommute && (trackWidth - 128) / fontScale < (job.status === 'COMMUTING' ? 215 : 180)
  const compactLabel =
    job.status === 'IN_PROGRESS' ? 'Slide to finish' : job.status === 'COMMUTING' ? 'Arrive & start' : 'Start job'
  const confirmTrip = () => {
    if (transitioning.current || tripPreview.current !== job) return
    Alert.alert(t('fieldEditor.tripQuestion'), tripNotice, [
      { text: t('auth.cancel'), style: 'cancel' },
      { text: t('fieldEditor.shareTrip'), onPress: slideAction },
    ], { cancelable: true })
  }
  const primaryAction = slideText ? (
    <SlideAction
      label={shortSlide ? compactLabel : slideText}
      tapAlternative={offerCommute ? { label: t('fieldEditor.tapTrip'), onPress: confirmTrip } : undefined}
      accessibilityHint={offerCommute ? t('fieldEditor.tripHint', { preview: tripNotice }) :
        shortSlide ? slideText + '. Double tap to confirm.' : undefined}
      onComplete={slideAction}
    />
  ) : job.status === 'DRAFT' && job.source === 'PHONE_CALL' ? (
    <Button label={t('fieldEditor.acceptCall')} wrapLabel disabled={!isConnected || !tripProfile}
      onPress={() => handleStatusTransition('UPCOMING')} />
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

  const jobActions = statusItem && (statusItem.statusConflict || (isConnected && !local)) ? null : offerCommute ? (
    <View style={styles.trip}>
      <AppText variant="label">{tripNotice}</AppText>
      {primaryAction}
      <View>
        <Button label={t('fieldEditor.startWork')} size="sm" wrapLabel fullWidth style={styles.action} variant="text"
          accessibilityHint={t('fieldEditor.workHint')} onPress={() => handleStatusTransition('IN_PROGRESS')} />
        <AppText variant="caption" tone="muted" style={styles.tripCaption}>{t('fieldEditor.workLabel')}</AppText>
      </View>
    </View>
  ) : primaryAction

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <JobDetailFrame
        form={form}
        title={job.title}
        onBack={() => navigation.goBack()}
        contentStyle={[
          styles.content,
          width < 360 && styles.narrow,
          (!primaryAction || inlineTrip || rescheduling) && { paddingBottom: insets.bottom + 24 },
        ]}
        right={hasUnsyncedStatus ? (
          <View style={styles.unsyncedIcon} accessible accessibilityLabel="Status change waiting to sync">
            <Icon name="wifiOff" size={20} color={colors.warnText} />
          </View>
        ) : undefined}
        footer={primaryAction && !inlineTrip && !rescheduling ? (
          <View onLayout={event => setFooterTop(event.nativeEvent.layout.y)}>
            <ScreenFooter divider>
              {jobActions}
            </ScreenFooter>
          </View>
        ) : undefined}
        statusLine={
          <View key={`status-${fontScale}`} style={styles.statusRow}>
            <View style={styles.statusBadge}>
              <StatusText {...status} emphasis={job.status === 'IN_PROGRESS' ? 'strong' : status.emphasis} />
            </View>
            {timing ? <SectionIcon name="clock"><AppText variant="bodySm" weight="600" tabular>{timing}</AppText></SectionIcon> : null}
          </View>
        }
        afterTitle={<>
          {!awaitingSchedule && !hasUnsyncedStatus && job.status === 'UPCOMING' && job.scheduledAt ? (
            <RescheduleJob key={job.id} job={job} form={form} online={!!isConnected} onRefresh={loadJob}
              transitioning={transitioning} onEditing={setRescheduling}
              onUpdated={updated => {
                if (noteState.owner !== snapshotOwner() || updated.id !== jobId) return
                saveSnapshot(noteState.owner, 'job:' + jobId, updated)
                setJob((current: typeof job) => current?.id === jobId
                  ? { ...current, scheduledAt: updated.scheduledAt, appointmentTimeZone: updated.appointmentTimeZone, estimatedDurationMin: updated.estimatedDurationMin, version: updated.version }
                  : current)
              }} />
          ) : null}
          {inlineTrip && !rescheduling ? jobActions : null}
          {reviewItem?.statusConflict ? (
            <JobStatusReview item={reviewItem} busy={loading || !!syncing} refresh={loadJob}
              latest={tripProfile && isConnected && verified?.id === reviewItem.id ? verified.record : undefined}
              decide={choice => {
                if (!verified || noteState.owner !== snapshotOwner() || verified.id !== reviewItem.id ||
                    navigation.isFocused?.() === false || !reviewStatus(reviewItem, verified.record, choice)) return
                if (choice === 'apply') syncQueue().then(loadJob)
                else loadJob()
              }} />
          ) : reviewItem?.requiresCompletion ? (
            <AppText variant="label" tone="warning">{t('statusReview.blocked')}</AppText>
          ) : hasUnsyncedStatus ? (
            <AppText variant="label" tone="warning">
              {t('statusReview.pending')}
            </AppText>
          ) : null}
        </>}
      >
        {job.source === 'CUSTOMER_BOOKING' && job.enquiryId ? (
          <View style={styles.section}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              Customer request
            </AppText>
            <AppText>{job.description}</AppText>
            {needsResponse(job) ? (
              <RequestActions jobId={job.id} onRefresh={loadJob} />
            ) : awaitingSchedule ? (
              <AppText tone="muted">Accepted. Contact the customer to agree on a time and address.</AppText>
            ) : null}
          </View>
        ) : null}

        <Group spaced>
          <View style={[styles.contact, compact && styles.stacked]}>
            <View style={[styles.identity, !compact && styles.flex]}>
              <AppText variant="navTitle">{job.customerName || 'No customer name'}</AppText>
              {job.customerPhone ? <AppText variant="label" tone="muted">{job.customerPhone}</AppText> : null}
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
              {job.address && !awaitingSchedule ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Navigate"
                  accessibilityHint={job.address}
                  onPress={() => Linking.openURL('https://www.google.com/maps/dir/?api=1&destination=' +
                    encodeURIComponent(job.address)).catch(() => Alert.alert('Could not open maps', job.address))}
                  style={({ pressed }) => [styles.contactButton, compact && styles.wideButton, pressed && styles.dim]}
                >
                  <Icon name="navigate" size={20} color={colors.ctaTintText} />
                  {compact && <AppText variant="label" style={styles.contactLabel}>Maps</AppText>}
                </Pressable>
              ) : null}
            </View>
          </View>
          {job.address ? (
            <View style={styles.section}>
              <SectionIcon name="mapPin"><AppText variant="bodySm">{job.address}</AppText></SectionIcon>
            </View>
          ) : null}
          {!awaitingSchedule && job.status !== 'DRAFT' && !isClosed ? (
            <TradieMapView
              key={destinationCoords ? 'map' : fontScale}
              tradieCoords={tradieCoords}
              destinationCoords={destinationCoords}
              polyline={routePolyline}
              etaMins={etaMins}
              etaStatus={etaStatus}
            />
          ) : null}
        </Group>

        {awaitingSchedule ? (
          <View style={styles.section}>
            <RequestSchedule key={job.id} job={job} form={form} online={!!isConnected} onRefresh={loadJob} />
          </View>
        ) : null}

        {sharing ? <AppText accessibilityLiveRegion="polite">Preparing link…</AppText> : null}
        {job.invoice?.status === 'PAID' ? (
          <View style={styles.section}>
            <SectionLabel label="Customer review" />
            <AppText tone="muted">After payment, send a single-use link valid for 14 days.</AppText>
            <Button label="Share review link" variant="secondary" disabled={sharing}
              style={styles.action} wrapLabel onPress={() => shareCustomerLink('review')} />
          </View>
        ) : null}
        {job.status === 'COMMUTING' ? (
          <View style={styles.section}>
            <SectionLabel label="Customer tracking link" />
            <AppText tone="muted" accessibilityLiveRegion="polite">
              {t(smsSent === true ? 'fieldEditor.sent' : smsSent === false ? 'fieldEditor.notSent' : 'fieldEditor.unconfirmed')}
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

        <Group spaced>
          <View ref={notesRow} collapsable={false} style={styles.notes}>
            <View key={fontScale} style={styles.notesHeader}>
              <SectionIcon name="document">
                <AppText variant="navTitle" accessibilityRole="header">
                  Notes
                </AppText>
              </SectionIcon>
              {notesSaving ? (
                <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">Saving…</AppText>
              ) : !notesFocused && !conflict ? (
                <Button label="Edit" variant="text" size="sm" style={styles.edit}
                  accessibilityLabel="Edit job notes" onPress={() => notesRef.current?.focus()} />
              ) : null}
            </View>
            {conflict ? (
              <JobNotesConflict key={conflict.id} item={conflict} owner={noteState.owner}
                saved={isConnected && !loading && review?.id === conflict.id ? review.notes : undefined}
                loading={loading} refresh={loadJob}
                onConfirmed={text => {
                  rememberNotes(text)
                  loadNotes(text)
                }} />
            ) : (
              <TextInput
                ref={notesRef}
                style={[styles.notesInput, notesFocused && styles.notesFocused]}
                onFocus={() => setNotesFocused(true)}
                onBlur={() => setNotesFocused(false)}
                multiline
                maxLength={5000}
                placeholder="Add specific job issues, requirements, or list materials used..."
                value={notes}
                onChangeText={handleNotesChange}
                onEndEditing={saveFailed ? undefined : saveNotes}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Job notes"
              />
            )}
            {saveFailed && (
              <View>
                {(!isConnected || local || queuedNotes) && (
                  <AppText variant="label" tone="danger" accessibilityRole="alert">{t('fieldEditor.writeFailed')}</AppText>
                )}
                <Button label={t('fieldEditor.retry')} variant="text" wrapLabel onPress={saveNotes} />
              </View>
            )}
          </View>

          {job.invoice?.invoiceNumber ? (
            <View style={[styles.section, styles.statusRow]}>
              <AppText variant="navTitle" accessibilityRole="header">{job.invoice.invoiceNumber}</AppText>
              {Number.isSafeInteger(job.invoice.totalCents) ? (
                <AppText variant="subtitle" tabular>{formatAUD(invoiceDisplayAmount(job.invoice))}</AppText>
              ) : null}
            </View>
          ) : !job.invoice && !local && (job.status === 'IN_PROGRESS' || job.status === 'COMPLETED') ? (
            <SavedJobQuote jobId={jobId} />
          ) : null}

          <JobPhotos key={`${jobId}:${noteState.owner}`} jobId={jobId} photos={photos} reload={loadJob}
            onRemoved={key => {
              if (noteState.owner !== snapshotOwner()) return
              setJob((current: typeof job) => current?.id === jobId
                ? { ...current, photos: current.photos?.filter((photo: string) => photo !== key) } : current)
              loadJob()
            }} />
        </Group>
      </JobDetailFrame>
    </KeyboardAvoidingView>
  )
}

const useStyles = makeStyles((t) => ({
  notes: { gap: t.space.xs },
  edit: { minWidth: 48, minHeight: 48, alignItems: 'flex-end', paddingHorizontal: 0 },
  statusBadge: { backgroundColor: t.colors.ctaTint, borderRadius: t.radius.pill, paddingHorizontal: t.space.s, paddingVertical: t.space.xs, maxWidth: '100%' },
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
  trip: { gap: t.space.xs },
  tripCaption: { textAlign: 'center' },
  unsyncedIcon: {
    width: t.size.touch,
    height: t.size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: { gap: t.space.s },
  lineItem: { flexBasis: 156, flexGrow: 1, flexShrink: 1 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.space.xs,
  },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    paddingVertical: t.space.xs,
  },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  identity: { gap: t.space.xxs },
  contactButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s },
  contactButton: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
  },
  wideButton: { width: 'auto', minWidth: 92, flexGrow: 1, padding: t.space.xs },
  contactLabel: { color: t.colors.ctaTintText, textAlign: 'center' },
  dim: { opacity: 0.55 },
  section: {
    gap: t.space.s,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingTop: t.space.sm,
  },
  notesHeader: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  notesFocused: { borderBottomColor: t.colors.accentText },
  notesInput: {
    paddingHorizontal: 0,
    paddingVertical: t.space.xs,
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: 'transparent',
    textAlignVertical: 'top',
    fontSize: t.type.body.fontSize,
    lineHeight: t.type.body.lineHeight,
    color: t.colors.text,
  },
}))
