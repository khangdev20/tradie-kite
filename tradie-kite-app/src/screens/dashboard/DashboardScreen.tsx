import { SectionIcon } from '../../components/shared/Group'
import { useAppTranslation } from '../../i18n'
import React, { useRef } from 'react'
import {
  View, ScrollView, Linking, Pressable, RefreshControl, useWindowDimensions,
  type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native'
import {
  useTheme,
  makeStyles,
  Screen,
  Banner,
  Card,
  Button,
  CompactHeaderBar,
  Icon,
  LargeTitle,
  ListRow,
  ProgressSegments,
  SectionLabel,
  SkeletonCard,
  SkeletonList,
  SkeletonStatStrip,
  StatusDot,
  StatusText,
  type StatusTone,
  AppText,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { useSheetFocus } from '../../components/shared/useSheetFocus'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { visitClock, visitToday, wallDate, zoneNote } from '../../utils/appointmentTime'
import { addDays, addMinutes, differenceInMinutes, format, isSameDay } from 'date-fns'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { isDashboardJob, useWorkDay } from '../../hooks/useWorkDay'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { readJobs, savedJobs, validJob } from '../../services/jobListRead'
import api from '../../services/apiService'
import type { TFunction } from 'i18next'
import { zhCN } from 'date-fns/locale/zh-CN'
import { formatDuration } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { StopNumber } from '../../components/jobs/StopNumber'
import { DayMap } from '../../components/maps/DayMap'
import { compareAppointments, dayStopNumbers, visitPins } from '../../components/jobs/dayStops'
import { ScheduleCard, ACTIVE_STATUSES } from '../../components/jobs/ScheduleCard'
import { jobStatusDisplay } from '../../utils/jobStatus'
import { formatQueueAction } from '../../utils/queueLabels'

const DONE_STATUSES = ['COMPLETED', 'INVOICED', 'CANCELLED']
const COMPLETED_WORK_STATUSES = new Set(['COMPLETED', 'INVOICED'])
const ON_SITE_STATUSES = new Set(['ARRIVED', 'IN_PROGRESS'])

interface DashboardStats {
  jobs_today: number
  completed_today?: number
  pending_invoices: number
  outstanding_cents?: number
  estimated_revenue_today_cents: number
  next_job: {
    id: string
    title: string
    address: string
    suburb?: string | null
    status: string
    scheduledAt: string | null
    appointmentTimeZone?: string | null
    estimatedDurationMin?: number | null
    customerPhone?: string | null
    customerName?: string | null
  } | null
}

async function readStats(): Promise<DashboardStats> {
  const response = (await api.get('/tradies/dashboard')) as any
  const data = response?.data
  if (
    response?.success !== true ||
    !data ||
    ![data.jobs_today, data.pending_invoices, data.estimated_revenue_today_cents].every(Number.isSafeInteger) ||
    (data.next_job !== null &&
      (!validJob(data.next_job) || (!data.next_job.scheduledAt && data.next_job.status !== 'IN_PROGRESS')))
  ) {
    throw new Error('Invalid dashboard')
  }
  return data
}

type NotificationSummary = { unreadCount?: number; notifications?: { isRead: boolean }[] }

async function readUnread() {
  const response = await api.get<unknown, { data: NotificationSummary & { data?: NotificationSummary } }>(
    '/notifications', { params: { limit: 0 } },
  )
  const data = response?.data
  const count = data?.unreadCount ?? data?.data?.unreadCount
  if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) return count
  // Older responses only included the notification list.
  const list = data?.notifications ?? data?.data?.notifications
  return Array.isArray(list) ? list.filter((item) => !item.isRead).length : 0
}

// A running job may have no booking time. Never invent a duration or count from "now".
function inProgressTime(start: Date | null, minutes: number | null | undefined, today: Date, t: TFunction, language: string, zone?: string | null) {
  if (!start) return null
  const end = minutes && Number.isSafeInteger(minutes) && minutes > 0 ? addMinutes(start, minutes) : null
  const estimate = end && Number.isFinite(end.getTime()) ? end : null
  const at = estimate ?? start
  return {
    label: estimate ? t('today.estimated') : t('today.scheduled'),
    spoken: estimate ? t('today.end') : t('today.scheduled'),
    day: nextJobDay(wallDate(at, zone), wallDate(today, zone), t, language),
    time: visitClock(at, zone, language),
  }
}

/** Main.dc.html shows the day only when the next job is not today. */
function nextJobDay(date: Date, now: Date, t: TFunction, language: string): string | null {
  if (isSameDay(date, now)) return null
  if (isSameDay(date, addDays(now, 1))) return t('jobs.tomorrow')
  return language === 'zh-Hans' ? format(date, 'M月d日 EEE', { locale: zhCN }) : format(date, 'EEE d MMM')
}

/** Header sync state as a dot plus words (Main.dc.html "● Online"). */
function syncState(
  status: 'online' | 'syncing' | 'offline' | null,
  queued: number,
  t: TFunction,
): { label: string; tone: StatusTone } {
  if (status === null) return { label: t('today.connecting'), tone: 'neutral' }
  if (status === 'syncing') return { label: t('today.syncing'), tone: 'warning' }
  if (status === 'offline') return { label: queued > 0 ? t('today.offlinePending', { count: queued }) : t('today.offline'), tone: 'warning' }
  return queued > 0 ? { label: t('today.pending', { count: queued }), tone: 'warning' } : { label: t('today.online'), tone: 'positive' }
}

function buildProgressSegments(total: number, completed: number, hasActive: boolean): Array<StatusTone | 'todo'> {
  if (total <= 0) return []
  const count = Math.min(total, 8)
  const doneCount = total <= 8 ? Math.min(completed, count) : Math.round((completed / total) * count)
  const activeCount = hasActive && doneCount < count ? 1 : 0
  return Array.from({ length: count }, (_, idx) => {
    if (idx < doneCount) return 'positive'
    if (idx < doneCount + activeCount) return 'warning'
    return 'todo'
  })
}

function DashboardButton({ style, ...props }: Omit<PressableProps, 'style'> & {
  style: StyleProp<ViewStyle>
}) {
  const styles = useStyles()
  const [focused, setFocused] = React.useState(false)
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, focused && styles.summaryFocus, pressed && styles.pressed]}
    />
  )
}

function MoneyRow({ label, value, hint, onPress, stacked }: {
  label: string
  value: string | null
  hint: string
  onPress: () => void
  stacked: boolean
}) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <DashboardButton
      style={[styles.moneyRow, !stacked && styles.column]}
      accessibilityLabel={`${label}, ${value === null ? t('today.unavailable') : value + ' AUD'}`}
      accessibilityHint={hint}
      onPress={onPress}
    >
      <View style={styles.moneyContent}>
        <AppText variant="label" tone="muted">{label}</AppText>
        <AppText variant="subtitle" tabular>{value ?? '—'}</AppText>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </View>
    </DashboardButton>
  )
}

// Scroll thresholds belong to the header. Keep the schedule, map and sheet as stable children.
function TodayFrame({ navigation, children, quickActions, sheet, refreshing, onRefresh }: {
  navigation: Parameters<typeof useTabScrollToTop>[0]
  children: React.ReactNode
  quickActions: React.ReactElement
  sheet: React.ReactElement
  refreshing: boolean
  onRefresh: () => void
}) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const { colors } = useTheme()
  const scrollRef = useRef<ScrollView>(null)
  const scrollHeader = useScrollHeader({ compactThreshold: 60, dividerThreshold: Infinity })
  const { paddingBottom } = useDockLayout()
  useTabScrollToTop(navigation, scrollRef, scrollHeader.scrollToTop)

  return (
    <Screen
      padded={false}
      overlay={
        <CompactHeaderBar
          testID="today-compact-header"
          title={t('tabs.Today')}
          titlePressLabel={t('profile.top', { title: t('tabs.Today') })}
          visible={scrollHeader.compact}
          right={quickActions}
          onTitlePress={() => scrollHeader.scrollToTop(scrollRef.current)}
        />
      }
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, width < 360 && styles.narrow, { paddingBottom }]}
        showsVerticalScrollIndicator={false}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {children}
      </ScrollView>
      {sheet}
    </Screen>
  )
}

export function DashboardScreen({ navigation }: any) {
  const { t, language } = useAppTranslation()
  const today = new Date()
  const { zone, report, day, now: localDate, dayKey } = useWorkDay()
  const workDayKey = day + zone
  const { colors } = useTheme()
  const styles = useStyles()
  const { width, height, fontScale } = useWindowDimensions()
  const { status, isConnected } = useNetworkState()
  const networkStatus = isConnected === null ? null : status
  const { firstName, isAuthenticated, profileContextCurrent } = useAuthStore()

  const getGreeting = () => {
    const hour = today.getHours()
    const greeting = t(hour < 12 ? 'today.morning' : hour < 17 ? 'today.afternoon' : 'today.evening')
    return firstName ? t('today.greeting', { greeting, name: firstName }) : greeting
  }
  const { queue } = useOfflineQueue()
  const summary = useScreenRead(navigation, readStats, undefined, report + workDayKey)
  const schedule = useScreenRead(navigation, readJobs, savedJobs, workDayKey)
  const statusReviews = queue.filter(item => item.statusConflict).map(item => item.id).join(',')
  useRefreshAfterSync(queue.length, schedule, statusReviews)
  useRefreshAfterSync(queue.length, summary, statusReviews)
  const notifications = useScreenRead(navigation, readUnread)
  const unreadCount = notifications.data ?? 0
  const stats = summary.data
  const { visible: creating, trigger: createButton, setVisible: setCreating, dismiss: closeSheet } = useSheetFocus()

  const [routeRefresh, setRouteRefresh] = React.useState(0)
  const refreshing = summary.refreshing || schedule.refreshing
  const reload = (action: 'retry' | 'onRefresh') => {
    summary[action]()
    const refreshed = schedule[action]()
    notifications[action]()
    if (action === 'onRefresh') {
      Promise.resolve(refreshed).then(() => setRouteRefresh(version => version + 1))
    }
  }

  const formatCentsToAUD = (cents: number) => {
    const hasCents = cents % 100 !== 0
    return new Intl.NumberFormat('en-AU', {
      style: 'currency',
      currency: 'AUD',
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(cents / 100)
  }

  const startJob = (screen: 'QuickJob' | 'NewJob') => {
    setCreating(false)
    navigation.navigate('Jobs', { screen, initial: false })
  }

  const openJobDetail = (jobId: string) => {
    navigation.navigate('JobDetail', { jobId })
  }

  const openMaps = (address: string) => {
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`)
  }

  const { todaySchedule, activeTodayJobs, stops } = React.useMemo(() => {
    const rows = schedule.data ?? []
    const jobs = queue.length ? pendingJobs(rows, queue) : rows
    const todayRows = jobs.filter(job => visitToday(job, localDate))
    const visits = todayRows.filter(job => isDashboardJob(job, localDate))
    const active = visits.filter(job => !DONE_STATUSES.includes(job.status)).sort(compareAppointments)
    return { todaySchedule: visits, activeTodayJobs: active, stops: dayStopNumbers(todayRows, dayKey) }
  }, [schedule.data, queue, localDate, dayKey])
  const completedFromSchedule = todaySchedule.filter((job) => COMPLETED_WORK_STATUSES.has(job.status)).length

  // A live job takes priority over the dashboard's next appointment.
  // If the summary is unavailable, leave the independent schedule intact.
  const scheduledFocus = schedule.failed ? undefined : activeTodayJobs.find((job) => ACTIVE_STATUSES.has(job.status))
  const candidate = stats?.next_job
  const projected = React.useMemo(() => {
    if (!candidate) return undefined
    return pendingJobs([candidate], queue).find(job => job.id === candidate.id)
  }, [candidate, queue])
  const available = projected && !DONE_STATUSES.includes(projected.status) &&
    (ACTIVE_STATUSES.has(projected.status) || (projected.scheduledAt &&
      (isDashboardJob(projected, today) || new Date(projected.scheduledAt) > today))) ? projected : null
  const nextJob = summary.failed || !stats
    ? null
    : available && ACTIVE_STATUSES.has(available.status)
      ? available
      : scheduledFocus ?? (available && isDashboardJob(available, today) ? available : null) ??
        (!schedule.failed ? activeTodayJobs[0] : null) ?? available
  const laterJobs = activeTodayJobs.filter(job => job.id !== nextJob?.id)
  const currentStop = nextJob && visitToday(nextJob, today) ? stops.get(nextJob.id) : undefined
  const pins = React.useMemo(() => {
    // Pending changes and a newer summary can invalidate the location on the cached job.
    const edited = new Set<string>()
    for (const { payload } of queue) {
      if (payload?.address !== undefined) edited.add(payload.jobId ?? payload.id)
    }
    if (nextJob && activeTodayJobs.find(job => job.id === nextJob.id)?.address !== nextJob.address) {
      edited.add(nextJob.id)
    }
    return visitPins(activeTodayJobs, stops, edited)
  }, [activeTodayJobs, stops, queue, nextJob])
  // Keep visits with missing coordinates in the sequence so routes cannot skip over them.
  const remaining = React.useMemo(() => {
    if (!isAuthenticated || !profileContextCurrent) return []
    return activeTodayJobs.flatMap(job => stops.get(job.id) ?? [])
  }, [isAuthenticated, profileContextCurrent, activeTodayJobs, stops])
  const reliableSchedule = !!stats && !!schedule.data && !summary.failed && !schedule.failed && !schedule.pending
  const jobsTodayCount = todaySchedule.length
  const completedTodayCount = completedFromSchedule
  const reviewInvoices = (stats?.pending_invoices ?? 0) > 0 || queue.some(item => item.action === 'CREATE_INVOICE')
  const jobProgress = !schedule.data || schedule.failed
    ? t('today.unavailable')
    : jobsTodayCount ? t('today.progress', { done: completedTodayCount, total: jobsTodayCount }) : '0'
  // Older APIs supply a pending invoice count, which includes drafts and is not an amount.
  const outstanding = typeof stats?.outstanding_cents === 'number' && Number.isSafeInteger(stats.outstanding_cents)
    ? formatCentsToAUD(stats.outstanding_cents)
    : null
  const collected = stats ? formatCentsToAUD(stats.estimated_revenue_today_cents) : null

  const stackMoney = width < 360 || fontScale > 1.1 || Math.max(outstanding?.length ?? 0, collected?.length ?? 0) > 9
  const nextAt = nextJob?.scheduledAt ? new Date(nextJob.scheduledAt) : null
  const visitZone = nextJob?.appointmentTimeZone
  const zoneLabel = nextAt && zoneNote(visitZone, t('appointment.unconfirmed'))
  const nextDay = nextAt ? nextJobDay(wallDate(nextAt, visitZone), wallDate(today, visitZone), t, language) : null
  const inProgress = nextJob?.status === 'IN_PROGRESS'
  const stackActions = width < 350 || fontScale > 1.15
  const showOpenArrow = stackActions || width >= 380 || !nextJob?.customerPhone || !nextJob.address
  const progressTime = inProgress ? inProgressTime(nextAt, nextJob.estimatedDurationMin, today, t, language, visitZone) : null
  const isActiveHero = !!nextJob && ACTIVE_STATUSES.has(nextJob.status)
  const isOnSiteHero = !!nextJob && ON_SITE_STATUSES.has(nextJob.status)
  const heroStatus = nextJob ? jobStatusDisplay(nextJob.status, t) : null

  const timingPill = (() => {
    if (!nextAt || isActiveHero || !nextJob || !visitToday(nextJob, today)) return null
    const diffMin = differenceInMinutes(nextAt, today)
    if (diffMin >= 1) return { label: t('today.in', { duration: formatDuration(diffMin, language) }), tone: 'cta' as const }
    if (diffMin >= -10) return { label: t('today.now'), tone: 'cta' as const }
    return { label: t('today.past'), tone: 'warn' as const }
  })()

  const nextMeta = [
    nextJob?.customerName,
    !inProgress && nextJob?.estimatedDurationMin && nextJob.estimatedDurationMin > 0
      ? t('today.length', { duration: formatDuration(nextJob.estimatedDurationMin, language) })
      : null,
  ].filter(Boolean).join(' · ')
  const sync = syncState(networkStatus, queue.length, t)
  // Nested wrapping can under-measure the header when the date and status compete for width.
  const singleHeader = width >= 380 && fontScale <= 1.05 && sync.tone !== 'warning'
  const stackEyebrow = sync.tone === 'warning' || width < 390 * fontScale
  const bothFailed = summary.failed && !stats && schedule.failed && laterJobs.length === 0
  const combinedRead = {
    headingRef: summary.headingRef,
    failed: true,
    pending: summary.pending || schedule.pending,
    retry: () => reload('retry'),
  }

  const hasPastLaterJob = laterJobs.some(
    (job) => job.scheduledAt && new Date(job.scheduledAt).getTime() < today.getTime(),
  )
  const scheduleTitle = !stats || summary.failed ? t('today.scheduleTitle') : hasPastLaterJob ? t('today.more') : t('today.later')

  const progressSegments = buildProgressSegments(jobsTodayCount, completedTodayCount, isActiveHero)
  const allDoneToday =
    reliableSchedule && !nextJob && laterJobs.length === 0 && (jobsTodayCount > 0 || completedTodayCount > 0)

  // Empty and completed days already have a primary message and action.
  const daySummarised = reliableSchedule && !nextJob && laterJobs.length === 0

  const addButton = (
    <Pressable
      ref={createButton}
      accessibilityRole="button"
      accessibilityLabel={t('today.create')}
      accessibilityState={{ expanded: creating }}
      onPress={() => setCreating(true)}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <View style={styles.add}>
        <Icon name="plus" size={22} color={colors.onAccent} />
      </View>
    </Pressable>
  )
  const syncButton = (
    <DashboardButton
      style={styles.syncButton}
      accessibilityLabel={t('today.syncStatus', { label: sync.label })}
      accessibilityHint={t('today.syncHint')}
      onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
    >
      <StatusText
        label={sync.label}
        tone={sync.tone}
        emphasis="quiet"
        size="sm"
        style={sync.tone === 'warning' ? styles.syncWarning : undefined}
      />
    </DashboardButton>
  )
  const [expandedDay, setExpandedDay] = React.useState('')
  const scope = `${schedule.owner}/${day}`
  const showPreview = reliableSchedule && laterJobs.length > 2 && expandedDay !== scope
  const visibleJobs = showPreview ? laterJobs.slice(0, 2) : laterJobs
  const quickActions = (
    <View style={styles.iconActions}>
      <DashboardButton
        style={styles.headerButton}
        accessibilityLabel={t('today.calendar')}
        onPress={() => navigation.navigate('Calendar')}
      >
        <Icon name="calendar" size={20} color={colors.text} />
      </DashboardButton>
      <DashboardButton
        style={styles.headerButton}
        accessibilityLabel={unreadCount > 0 ? t('today.unread', { count: unreadCount }) : t('today.notifications')}
        onPress={() => navigation.navigate('Notifications')}
      >
        <Icon name="bell" size={20} color={colors.text} />
        {unreadCount > 0 ? <View style={styles.unreadDot} pointerEvents="none" /> : null}
      </DashboardButton>
    </View>
  )

  return (
    <TodayFrame
      key={fontScale}
      navigation={navigation}
      quickActions={quickActions}
      refreshing={refreshing}
      onRefresh={() => reload('onRefresh')}
      sheet={
        <ActionSheet
          visible={creating}
          title={t('today.add')}
          subtitle={t('today.choose')}
          options={[
            {
              label: t('today.quick'),
              description: t('today.quickDetail'),
              icon: 'clock',
              onPress: () => startJob('QuickJob'),
            },
            {
              label: t('today.full'),
              description: t('today.fullDetail'),
              icon: 'briefcase',
              onPress: () => startJob('NewJob'),
            },
          ]}
          onClose={closeSheet}
        />
      }
    >
      {singleHeader ? (
        <View style={styles.topLine}>
          <View style={styles.dayInfo}>
            <View style={styles.dateLine}>
              <AppText variant="caption" tone="muted">
                {language === 'zh-Hans' ? format(today, 'M月d日 EEE', { locale: zhCN }) : format(today, 'EEE, d MMM')}
              </AppText>
              {syncButton}
            </View>
            <AppText variant="subtitle" ref={summary.headingRef} accessibilityRole="header">{getGreeting()}</AppText>
          </View>
          {quickActions}
          {addButton}
        </View>
      ) : (
        <LargeTitle
          headingRef={summary.headingRef}
          title={getGreeting()}
          right={addButton}
          eyebrow={language === 'zh-Hans' ? format(today, 'M月d日 EEEE', { locale: zhCN }) : format(today, 'EEEE d MMMM')}
          wrapEyebrow
          stackEyebrow={stackEyebrow}
          eyebrowRight={
            <View style={[styles.headerActions, stackEyebrow && styles.fullActions]}>
              {syncButton}
              {quickActions}
            </View>
          }
        />
      )}

      {networkStatus === 'offline' ? (
        <View style={styles.offlineBanner}>
          <Banner
            tone="warning"
            title={t(!bothFailed && (summary.failed || schedule.failed) ? 'profile.sync' : 'read.offline')}
            message={
              queue.length > 0
                ? t('today.offline', { count: queue.length })
                : t('today.offlineRefresh')
            }
            onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
          />
        </View>
      ) : null}

      {bothFailed ? (
        <ReadStatus label={t('today.work')} read={combinedRead} retryOnly={networkStatus === 'offline'} />
      ) : (
        <>
          <ReadStatus
            label={t('today.summary')}
            read={summary}
            saved={!!stats}
            skeleton={
              <View style={styles.summarySkeleton}>
                <SkeletonCard variant="hero" accessibilityLabel={t('today.loadNext')} />
                <SkeletonStatStrip columns={2} accessibilityLabel={t('today.loadSummary')} />
              </View>
            }
          />
          {stats && (
            <View style={nextJob && (nextAt || inProgress) ? styles.work : undefined}>
              {isConnected && !schedule.failed && height >= 660 && fontScale <= 1.3 ? (
                <DayMap
                  scope={JSON.stringify([schedule.owner, day])}
                  pins={pins}
                  remaining={remaining}
                  refreshVersion={routeRefresh}
                  current={currentStop}
                  height={Math.min(204, Math.max(132, height - 710))}
                  inset={0}
                />
              ) : null}
              {nextJob && (nextAt || inProgress) ? (
                <View style={[styles.heroCard, height < 700 && styles.compactHero]}>
                  <DashboardButton
                    accessibilityLabel={[
                      isActiveHero
                        ? `${t('today.active')} ${nextJob.title}${heroStatus ? `, ${heroStatus.label}` : ''}`
                        : `${t('today.next')} ${nextJob.title}`,
                      inProgress
                        ? progressTime && [progressTime.spoken, progressTime.day, progressTime.time].filter(Boolean).join(' ')
                        : nextAt && [nextDay, visitClock(nextAt, visitZone, language)].filter(Boolean).join(' '),
                      zoneLabel,
                      timingPill?.label,
                      currentStop && t('jobs.stopNumber', { number: currentStop }),
                      nextJob.address,
                      nextMeta,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    accessibilityHint={t('today.openHint')}
                    onPress={() => openJobDetail(nextJob.id)}
                    style={styles.heroBody}
                  >
                    <View style={styles.heroTopRow}>
                      <AppText variant="label" weight="600" tone="accent" style={styles.heroStatus}>
                        {inProgress ? heroStatus?.label : isActiveHero ? t('today.activeJob') : nextDay ? `${t('today.next')} · ${nextDay}` : t('today.next')}
                      </AppText>
                      {inProgress && progressTime ? (
                        <View style={styles.timeRow}>
                            <Icon name="clock" size={15} color={colors.textMuted} />
                          <AppText variant="caption" tone="muted">{progressTime.label}</AppText>
                          {progressTime.day ? <AppText variant="caption">{progressTime.day}</AppText> : null}
                          <AppText variant="label" weight="600" tabular>{progressTime.time}</AppText>
                        </View>
                      ) : nextAt ? (
                        <>
                          {isActiveHero && heroStatus ? <AppText variant="caption">{heroStatus.label}</AppText> : null}
                          {nextDay && isActiveHero ? <AppText variant="label">{nextDay}</AppText> : null}
                          <AppText variant="label" weight="600" tabular>
                            {visitClock(nextAt, visitZone, language)}
                          </AppText>
                          {timingPill ? (
                            <AppText variant="caption" weight="600" tone={timingPill.tone === 'warn' ? 'warning' : 'accent'}>
                              {timingPill.label}
                            </AppText>
                          ) : null}
                        </>
                      ) : null}
                    </View>
                    {zoneLabel ? <AppText variant="caption" tone="muted">{zoneLabel}</AppText> : null}
                    <View style={styles.jobHeading}>
                      {currentStop ? <StopNumber current number={currentStop} /> : null}
                      <View style={styles.jobDescription}>
                      <AppText variant="subtitle">{nextJob.title}</AppText>
                      {nextJob.address ? <SectionIcon name="mapPin"><AppText variant="label" tone="muted">{nextJob.address}</AppText></SectionIcon> : null}
                      {nextMeta ? <SectionIcon name="user"><AppText variant="label" tone="muted">{nextMeta}</AppText></SectionIcon> : null}
                      </View>
                    </View>
                  </DashboardButton>
                  {/* Keep the row together so Android Tab reaches the job summary before its actions. */}
                  <View collapsable={!inProgress} style={[styles.actions, stackActions && styles.wrapActions]}>
                    <DashboardButton
                      accessibilityLabel={isOnSiteHero ? t('today.open') : t('today.navigate')}
                      accessibilityState={{ disabled: !isOnSiteHero && !nextJob.address }}
                      disabled={!isOnSiteHero && !nextJob.address}
                      onPress={() => {
                        if (isOnSiteHero) openJobDetail(nextJob.id)
                        else if (nextJob.address) openMaps(nextJob.address)
                      }}
                      style={[styles.primary, stackActions && styles.full, !isOnSiteHero && !nextJob.address && styles.disabled]}
                    >
                      <AppText variant="bodyStrong" align="center" style={styles.primaryText}>
                        {isOnSiteHero ? t('today.open') : t('today.navigate')}
                      </AppText>
                      {showOpenArrow ? <Icon name="arrowRight" size={20} color={colors.onAccent} /> : null}
                    </DashboardButton>
                    {nextJob.customerPhone ? (
                      <>
                        <DashboardButton
                          accessibilityLabel={t('jobs.callName', { name: nextJob.customerName || t('jobs.customer') })}
                          onPress={() => Linking.openURL('tel:' + nextJob.customerPhone)}
                          style={styles.shortcut}
                        >
                          <Icon name="phone" size={20} color={colors.ctaTintText} />
                        </DashboardButton>
                        <DashboardButton
                          accessibilityLabel={t('today.message', { name: nextJob.customerName || t('jobs.customer') })}
                          onPress={() => Linking.openURL('sms:' + nextJob.customerPhone)}
                          style={styles.shortcut}
                        >
                          <Icon name="message" size={20} color={colors.ctaTintText} />
                        </DashboardButton>
                      </>
                    ) : null}
                    {!isOnSiteHero || nextJob.address ? (
                      <DashboardButton
                        accessibilityLabel={isOnSiteHero ? t('today.navigate') : t('today.open')}
                        onPress={() => {
                          if (!isOnSiteHero) openJobDetail(nextJob.id)
                          else if (nextJob.address) openMaps(nextJob.address)
                        }}
                        style={styles.shortcut}
                      >
                        <Icon name={isOnSiteHero ? 'navigate' : 'briefcase'} size={20} color={colors.ctaTintText} />
                      </DashboardButton>
                    ) : null}
                  </View>
                </View>
              ) : allDoneToday ? (
                <Card tone="ctaTint" padding="lg" style={styles.doneCard}>
                  <View style={styles.doneHeader}>
                    <View
                      style={styles.doneIconWrap}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Icon name="checkCircle" size={22} color={colors.ctaTintText} />
                    </View>
                    <View style={styles.doneCopy}>
                      <AppText variant="navTitle" style={styles.doneTitle}>
                        {t('today.done')}
                      </AppText>
                      <AppText variant="bodySm" style={styles.doneSub}>
                        {t('today.done', { count: Math.max(completedTodayCount, jobsTodayCount) })}
                      </AppText>
                    </View>
                  </View>
                  <Button
                    wrapLabel
                    label={reviewInvoices ? t('today.review') : t('today.add')}
                    variant="primary"
                    size="md"
                    onPress={() => reviewInvoices ? navigation.navigate('Invoices', {
                      screen: 'InvoiceList', initial: false, pop: true, params: { shortcut: 'review', owner: summary.owner },
                    }) : setCreating(true)}
                  />
                </Card>
              ) : reliableSchedule && !laterJobs.length && jobsTodayCount === 0 ? (
                <Card tone="fill" padding="lg" style={styles.emptyHeroCard}>
                  <AppText variant="label" tone="muted">
                    {t('today.next')}
                  </AppText>
                  <View style={styles.noJobBody}>
                    <AppText tone="muted" align="center">
                      {t('today.none')}
                    </AppText>
                    <Button
                      label={t('today.quickAdd')}
                      wrapLabel
                      variant="text"
                      size="sm"
                      style={styles.quickJobLink}
                      onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob', initial: false })}
                    />
                  </View>
                </Card>
              ) : null}
            </View>
          )}

          {/* Remaining schedule */}
          {!daySummarised && (
            <>
              <SectionLabel
                headingRef={schedule.headingRef}
                label={scheduleTitle}
                meta={laterJobs.length > 0 ? t('jobs.count', { count: laterJobs.length }) : undefined}
                actionLabel={laterJobs.length > 0 ? t('today.all') : undefined}
                actionAccessibilityLabel={t('today.allJobs')}
                onActionPress={laterJobs.length > 0
                  ? () => showPreview ? setExpandedDay(scope) : navigation.navigate('Jobs')
                  : undefined}
                style={laterJobs.length > 0 ? styles.scheduleWithAction : styles.scheduleSectionLabel}
              />
              <ReadStatus
                label={t('today.schedule')}
                read={schedule}
                saved={laterJobs.length > 0}
                skeleton={
                  <SkeletonList
                    rows={3}
                    leadingWidth={72}
                    trailing={false}
                    accessibilityLabel={t('today.loadSchedule')}
                  />
                }
              />
              {laterJobs.length > 0 ? (
                visibleJobs.map((job) => (
                  <ScheduleCard key={job.id} agenda preview stop={stops.get(job.id)} job={job} onPress={() => openJobDetail(job.id)} />
                ))
              ) : reliableSchedule ? (
                <Card tone="fill" padding="lg" style={[styles.noJobCard, styles.laterEmpty]}>
                  <AppText tone="muted" align="center">
                    {t('today.noMore')}
                  </AppText>
                </Card>
              ) : null}
            </>
          )}
          {stats && (
              <View style={styles.summary}>
                <View style={[styles.moneySlip, !stackMoney && styles.columns]}>
                  <MoneyRow
                    stacked={stackMoney}
                    label={t('today.outstanding')}
                    value={outstanding}
                    hint={t('today.invoicesHint')}
                    onPress={() => navigation.navigate('Invoices', {
                      screen: 'InvoiceList', initial: false, pop: true, params: { shortcut: 'outstanding', owner: summary.owner },
                    })}
                  />
                  <View style={stackMoney ? styles.horizontalDivider : styles.verticalDivider} />
                  <MoneyRow
                    stacked={stackMoney}
                    label={t('today.collected')}
                    value={collected}
                    hint={t('today.earningsHint')}
                    onPress={() => navigation.navigate('Profile', { screen: 'Earnings', initial: false })}
                  />
                </View>
                <DashboardButton
                  style={styles.progressFooter}
                  accessibilityLabel={`${t('today.jobs')}, ${jobProgress}`}
                  accessibilityHint={t('today.jobsHint')}
                  onPress={() => navigation.navigate('Jobs', {
                    screen: 'JobList', initial: false, pop: true, params: { shortcut: 'today', owner: summary.owner },
                  })}
                >
                  <View style={styles.progressHeader}>
                    <AppText variant="bodySm" weight="500">{t('today.jobs')}</AppText>
                    <AppText variant="bodySm" tabular>{jobProgress}</AppText>
                  </View>
                  {jobsTodayCount > 0 && !schedule.failed ? (
                    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <ProgressSegments items={progressSegments} accessibilityLabel={jobProgress} />
                    </View>
                  ) : null}
                </DashboardButton>
                {zone && zone !== 'Australia/Sydney' ? (
                  <AppText variant="caption" tone="muted">
                    {t('fieldDay.zones', { city: zone.split('/').pop()?.replace(/_/g, ' ') })}
                  </AppText>
                ) : null}
              </View>
          )}
        </>
      )}

      {queue.length > 0 ? (
        <View style={styles.waitingSection}>
          <SectionLabel label={t('jobs.sync')} style={styles.sectionHeader} />
          {queue.slice(0, 3).map((item, idx) => {
            const info = formatQueueAction(item.action, t)
            return (
              <ListRow
                key={item.id ?? `${item.action}-${idx}`}
                leading={<StatusDot tone="warning" />}
                title={info.title}
                subtitle={item.cashTimeReview ? t('cashTime.title') : item.noteConflict ? t('noteConflict.review') : info.subtitle}
                divider={idx < Math.min(queue.length, 3) - 1}
                onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
              />
            )
          })}
        </View>
      ) : null}
    </TodayFrame>
  )
}

const useStyles = makeStyles((t) => ({
  work: {
    borderRadius: t.radius.card, borderColor: t.colors.hairline, borderWidth: 1,
    backgroundColor: t.colors.surface, marginTop: t.space.m, marginHorizontal: -t.space.s, overflow: 'hidden',
  },
  jobHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.s },
  heroStatus: {
    backgroundColor: t.colors.ctaTint, paddingHorizontal: t.space.s, paddingVertical: t.space.xxs,
    borderRadius: t.radius.pill, overflow: 'hidden', flexShrink: 1,
  },
  narrow: { paddingHorizontal: t.space.m },
  scrollContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
  topLine: { flexDirection: 'row', alignItems: 'center' },
  dayInfo: { flex: 1, paddingRight: t.space.xs },
  dateLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: t.space.s },
  headerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  add: {
    width: 40,
    height: 40,
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: t.space.s,
  },
  fullActions: { width: '100%', justifyContent: 'space-between' },
  iconActions: { flexDirection: 'row' },
  syncButton: { minWidth: 48, minHeight: 48, maxWidth: '100%', justifyContent: 'center' },
  syncWarning: {
    backgroundColor: t.colors.warnTint,
    borderRadius: t.radius.pill,
    paddingHorizontal: t.space.s,
    paddingVertical: t.space.xs,
  },
  unreadDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: t.colors.bg,
    backgroundColor: t.colors.warnDot,
  },
  offlineBanner: { marginTop: t.space.m },
  summarySkeleton: { gap: t.space.ml, marginTop: t.space.m },

  // Summary and daily progress
  summary: { marginTop: t.space.ml },
  summaryFocus: { outlineWidth: 2, outlineOffset: 2, outlineColor: t.colors.text },
  moneySlip: { backgroundColor: t.colors.ctaTint, borderRadius: t.radius.control },
  columns: { flexDirection: 'row' },
  column: { flex: 1 },
  moneyRow: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: t.space.xs,
    padding: t.space.sm, borderRadius: t.radius.control,
  },
  moneyContent: { flex: 1, gap: t.space.xxs },
  verticalDivider: { marginVertical: t.space.sm, width: 1, backgroundColor: t.colors.hairline },
  horizontalDivider: { marginHorizontal: t.space.sm, height: 1, backgroundColor: t.colors.hairline },
  progressFooter: { minHeight: 48, justifyContent: 'center', paddingVertical: t.space.m, gap: t.space.s },
  progressHeader: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },

  heroCard: {
    paddingHorizontal: t.space.sm, paddingVertical: t.space.m, gap: t.space.m,
  },
  compactHero: { paddingVertical: t.space.sm, gap: t.space.sm },
  heroBody: { gap: t.space.sm, minHeight: 48 },
  jobDescription: { flex: 1, gap: t.space.s },
  heroTopRow: { justifyContent: 'space-between', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space.s },
  timeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space.xs, maxWidth: '100%' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  wrapActions: { flexWrap: 'wrap', justifyContent: 'space-evenly' },
  primary: {
    flexGrow: 1, flexBasis: 0, flexDirection: 'row', gap: t.space.s,
    minHeight: 48, justifyContent: 'center', alignItems: 'center',
    backgroundColor: t.colors.accent, borderRadius: t.radius.control, padding: t.space.s,
  },
  full: { width: '100%', flexBasis: 'auto' },
  primaryText: { color: t.colors.onAccent, flexShrink: 1 },
  disabled: { opacity: 0.5 },
  shortcut: {
    width: 48, height: 48, borderRadius: t.radius.control, alignItems: 'center',
    justifyContent: 'center', backgroundColor: t.colors.ctaTint,
  },

  // All done for today card
  doneCard: {
    marginTop: t.space.m,
    gap: t.space.m,
  },
  doneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
  },
  doneIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: t.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneCopy: { flex: 1, gap: 2 },
  doneTitle: { color: t.colors.ctaTintText },
  doneSub: { color: t.colors.ctaTintText, opacity: 0.85 },

  emptyHeroCard: {
    marginTop: t.space.m,
  },
  noJobBody: {
    alignItems: 'center',
    marginTop: t.space.sm,
  },
  quickJobLink: {
    marginTop: t.space.sm,
    alignSelf: 'center',
  },

  // Remaining schedule
  scheduleSectionLabel: {
    marginTop: t.space.l,
  },
  scheduleWithAction: { marginTop: t.space.s },
  noJobCard: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xl,
  },
  laterEmpty: { marginTop: t.space.s },

  waitingSection: { marginTop: t.space.sm },
  sectionHeader: { marginBottom: t.space.m, marginTop: t.space.sm },
  pressed: { opacity: 0.72 },
}))
