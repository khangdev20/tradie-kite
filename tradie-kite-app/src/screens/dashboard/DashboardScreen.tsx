import { useAppTranslation } from '../../i18n'
import React, { useRef } from 'react'
import Svg, { Line } from 'react-native-svg'
import {
  View, ScrollView, Linking, Pressable, RefreshControl, useWindowDimensions,
  type PressableProps, type StyleProp, type ViewStyle,
} from 'react-native'
import {
  BRAND_01A,
  darkPalette,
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
import { addDays, addMinutes, differenceInMinutes, format, isSameDay, isToday } from 'date-fns'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { readJobs, savedJobs, validJob } from '../../services/jobListRead'
import api from '../../services/apiService'
import type { TFunction } from 'i18next'
import { zhCN } from 'date-fns/locale/zh-CN'
import { formatClock, formatDuration, formatJobWindow } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { devSample } from '../../sample/devSample'
import { SAMPLE_NEXT_JOB_TRAVEL_MIN } from '../../sample/jobs'
import { ScheduleCard, ACTIVE_STATUSES } from '../../components/jobs/ScheduleCard'
import { RoofFrame } from '../../components/shared/RoofFrame'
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

async function readUnread() {
  const response = (await api.get('/notifications')) as any
  const list = response?.data?.notifications ?? response?.data?.data?.notifications
  return Array.isArray(list) ? list.filter((item) => !item.isRead).length : 0
}

// A running job may have no booking time. Never invent a duration or count from "now".
function inProgressTime(start: Date | null, minutes: number | null | undefined, today: Date, t: TFunction, language: string) {
  if (!start) return null
  const end = minutes && Number.isSafeInteger(minutes) && minutes > 0 ? addMinutes(start, minutes) : null
  const estimate = end && Number.isFinite(end.getTime()) ? end : null
  const at = estimate ?? start
  return {
    label: estimate ? t('today.estimated') : t('today.scheduled'),
    spoken: estimate ? t('today.end') : t('today.scheduled'),
    day: nextJobDay(at, today, t, language),
    time: formatClock(at, language),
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

function DashboardButton({ style, onHero = true, ...props }: Omit<PressableProps, 'style'> & {
  style: StyleProp<ViewStyle>
  onHero?: boolean
}) {
  const styles = useStyles()
  const [focused, setFocused] = React.useState(false)
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, focused && (onHero ? styles.heroFocus : styles.summaryFocus), pressed && styles.pressed]}
    />
  )
}

function MoneyRow({ label, value, hint, onPress, primary = false }: {
  label: string
  value: string | null
  hint: string
  onPress: () => void
  primary?: boolean
}) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <DashboardButton
      onHero={false}
      style={styles.moneyRow}
      accessibilityLabel={`${label}, ${value === null ? t('today.unavailable') : value + ' AUD'}`}
      accessibilityHint={hint}
      onPress={onPress}
    >
      <View style={styles.moneyContent}>
        <AppText variant="bodySm" weight="500" tone={primary ? 'default' : 'muted'}>
          {label}
        </AppText>
        <AppText
          variant={primary ? 'stat' : 'navTitle'}
          tabular
          align="right"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.moneyValue}
        >
          {value ?? '—'}
        </AppText>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </View>
    </DashboardButton>
  )
}

export function DashboardScreen({ navigation }: any) {
  const { t, language } = useAppTranslation()
  const today = new Date()
  const { colors, scheme } = useTheme()
  const ink = scheme === 'dark' ? colors.text : colors.onInverse
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const showFrame = width >= 360 && fontScale <= 1.15
  const compact = width < 360 || fontScale > 1.2
  const { status, isConnected } = useNetworkState()
  const scrollRef = useRef<ScrollView>(null)
  const scrollHeader = useScrollHeader({ compactThreshold: 60 })
  const { paddingBottom } = useDockLayout()
  useTabScrollToTop(navigation, scrollRef, scrollHeader.scrollToTop)
  const networkStatus = isConnected === null ? null : status
  const { firstName } = useAuthStore()

  const getGreeting = () => {
    const hour = today.getHours()
    const greeting = t(hour < 12 ? 'today.morning' : hour < 17 ? 'today.afternoon' : 'today.evening')
    return firstName ? t('today.greeting', { greeting, name: firstName }) : greeting
  }
  const { queue } = useOfflineQueue()
  const summary = useScreenRead(navigation, readStats)
  const schedule = useScreenRead(navigation, readJobs, savedJobs)
  useRefreshAfterSync(queue.length, schedule)
  useRefreshAfterSync(queue.length, summary)
  const notifications = useScreenRead(navigation, readUnread)
  const unreadCount = notifications.data ?? 0
  const stats = summary.data
  const { visible: creating, trigger: createButton, setVisible: setCreating, dismiss: closeSheet } = useSheetFocus()

  const refreshing = summary.refreshing || schedule.refreshing
  const reload = (action: 'retry' | 'onRefresh') => {
    summary[action]()
    schedule[action]()
    notifications[action]()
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
    navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId } })
  }

  const openMaps = (address: string) => {
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`)
  }

  const todaySchedule = pendingJobs(schedule.data ?? [], queue)
    .filter((job) => !!job.scheduledAt && isToday(new Date(job.scheduledAt)))
  const activeTodayJobs = todaySchedule
    .filter((job) => !DONE_STATUSES.includes(job.status))
    .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime())
  const completedFromSchedule = todaySchedule.filter((job) => COMPLETED_WORK_STATUSES.has(job.status)).length

  // A live job takes priority over the dashboard's next appointment.
  // If the summary is unavailable, leave the independent schedule intact.
  const scheduledFocus = schedule.failed ? undefined : activeTodayJobs.find((job) => ACTIVE_STATUSES.has(job.status))
  const nextJob =
    summary.failed || !stats
      ? null
      : stats.next_job && ACTIVE_STATUSES.has(stats.next_job.status)
      ? stats.next_job
      : scheduledFocus ?? stats.next_job ?? (!schedule.failed ? activeTodayJobs[0] : null)
  const laterJobs = activeTodayJobs.filter((job) => job.id !== nextJob?.id)
  const reliableSchedule = !!stats && !!schedule.data && !summary.failed && !schedule.failed
  const jobsTodayCount = stats
    ? reliableSchedule
      ? Math.max(stats.jobs_today, activeTodayJobs.length + completedFromSchedule)
      : stats.jobs_today
    : 0
  const completedTodayCount =
    typeof stats?.completed_today === 'number'
      ? Math.max(stats.completed_today, completedFromSchedule)
      : completedFromSchedule

  const jobProgress = jobsTodayCount ? t('today.progress', { done: completedTodayCount, total: jobsTodayCount }) : '0'
  // Older APIs supply a pending invoice count, which includes drafts and is not an amount.
  const outstanding = typeof stats?.outstanding_cents === 'number' && Number.isSafeInteger(stats.outstanding_cents)
    ? formatCentsToAUD(stats.outstanding_cents)
    : null
  const collected = stats ? formatCentsToAUD(stats.estimated_revenue_today_cents) : null

  const nextAt = nextJob?.scheduledAt ? new Date(nextJob.scheduledAt) : null
  const nextDay = nextAt ? nextJobDay(nextAt, today, t, language) : null
  const inProgress = nextJob?.status === 'IN_PROGRESS'
  const stackActions = inProgress ? width < 320 || fontScale > 1.15 : compact
  // At 320 dp the three 48 dp shortcuts leave just enough room for the label.
  const showOpenArrow = inProgress && (stackActions || width >= 360 || !nextJob.customerPhone || !nextJob.address)
  const shortcutStyle = [styles.shortcut, inProgress && styles.progressShortcut]
  const progressTime = inProgress ? inProgressTime(nextAt, nextJob.estimatedDurationMin, today, t, language) : null
  const isActiveHero = !!nextJob && ACTIVE_STATUSES.has(nextJob.status)
  const isOnSiteHero = !!nextJob && ON_SITE_STATUSES.has(nextJob.status)
  const heroStatus = nextJob ? jobStatusDisplay(nextJob.status, t) : null

  const timingPill = (() => {
    if (!nextAt || isActiveHero || !isToday(nextAt)) return null
    const diffMin = differenceInMinutes(nextAt, today)
    if (diffMin >= 1) return { label: t('today.in', { duration: formatDuration(diffMin, language) }), tone: 'cta' as const }
    if (diffMin >= -10) return { label: t('today.now'), tone: 'cta' as const }
    return { label: t('today.past'), tone: 'warn' as const }
  })()

  // No API gives the drive time before the commute starts: dev builds show the board's sample.
  const travelMin = nextJob && !inProgress ? devSample(SAMPLE_NEXT_JOB_TRAVEL_MIN) : undefined
  const nextMeta = nextJob
    ? [
        nextJob.customerName,
        travelMin !== undefined ? t('today.away', { minutes: travelMin }) : null,
        !inProgress && nextJob.estimatedDurationMin ? t('today.length', { duration: formatDuration(nextJob.estimatedDurationMin, language) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const sync = syncState(networkStatus, queue.length, t)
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

  const quickActions = (
    <View style={styles.iconActions}>
      <DashboardButton
        onHero={false}
        style={styles.headerButton}
        accessibilityLabel={t('today.calendar')}
        onPress={() => navigation.navigate('Calendar')}
      >
        <Icon name="calendar" size={20} color={colors.text} />
      </DashboardButton>
      <DashboardButton
        onHero={false}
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
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => reload('onRefresh')} tintColor={colors.accent} />
        }
      >
        {/* Header */}
        <LargeTitle
          headingRef={summary.headingRef}
          title={getGreeting()}
          right={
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
          }
          eyebrow={language === 'zh-Hans' ? format(today, 'M月d日 EEEE', { locale: zhCN }) : format(today, 'EEEE d MMMM')}
          wrapEyebrow
          eyebrowRight={
            <View style={[styles.headerActions, (width < 360 || fontScale >= 1.3) && styles.fullActions]}>
              <DashboardButton
                onHero={false}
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
              {quickActions}
            </View>
          }
        />

        {networkStatus === 'offline' ? (
          <View style={styles.offlineBanner}>
            <Banner
              tone="warning"
              title={t('read.offline')}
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
          <ReadStatus label={t('today.work')} read={combinedRead} />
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
              <>
                {nextJob && (nextAt || inProgress) ? (
                  <View
                    collapsable={!inProgress}
                    style={[
                      styles.heroCard,
                      inProgress && styles.progressCard,
                      inProgress && width >= 360 && styles.wideCard,
                    ]}
                  >
                    <DashboardButton
                      accessibilityLabel={[
                        isActiveHero
                          ? `${t('today.active')} ${nextJob.title}${heroStatus ? `, ${heroStatus.label}` : ''}`
                          : `${t('today.next')} ${nextJob.title}`,
                        inProgress
                          ? progressTime && [progressTime.spoken, progressTime.day, progressTime.time].filter(Boolean).join(' ')
                          : nextAt && [nextDay, formatClock(nextAt, language)].filter(Boolean).join(' '),
                        timingPill?.label,
                        nextJob.address,
                        nextMeta,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      accessibilityHint={t('today.openHint')}
                      onPress={() => openJobDetail(nextJob.id)}
                      style={styles.heroBody}
                    >
                      {inProgress ? (
                        <View style={styles.heroTopRow}>
                          <View style={[styles.heroStatus, styles.progressBadge]}>
                            <View style={[styles.dot, styles.progressDot]} />
                            <AppText variant="caption" weight="600" style={[styles.ink, styles.badgeText]}>
                              {heroStatus?.label}
                            </AppText>
                          </View>
                          {progressTime ? (
                            <View style={styles.progressTime}>
                              <AppText variant="caption" style={[styles.ink, styles.secondary]}>
                                {progressTime.label}
                              </AppText>
                              {progressTime.day && (
                                <AppText variant="caption" style={[styles.ink, styles.secondary]}>
                                  {progressTime.day}
                                </AppText>
                              )}
                              <AppText variant="label" weight="600" style={styles.ink}>
                                {progressTime.time}
                              </AppText>
                            </View>
                          ) : null}
                        </View>
                      ) : nextAt ? (
                        <>
                          <View style={styles.heroTopRow}>
                            <AppText variant="label" weight="600" style={styles.ink}>
                              {isActiveHero ? t('today.activeJob') : nextDay ? `${t('today.next')} · ${nextDay}` : t('today.next')}
                            </AppText>
                            {isActiveHero && heroStatus ? (
                              <View style={styles.heroStatus}>
                                <View style={styles.dot} />
                                <AppText variant="caption" weight="500" style={styles.ink}>
                                  {heroStatus.label}
                                </AppText>
                              </View>
                            ) : timingPill ? (
                              <AppText
                                variant="caption"
                                weight="600"
                                style={[styles.timing, timingPill.tone === 'warn' && styles.warn]}
                              >
                                {timingPill.label}
                              </AppText>
                            ) : null}
                          </View>
                          <View style={styles.timeRow}>
                            <View style={styles.time}>
                              <AppText variant={compact ? 'title' : 'titleLg'} tabular style={styles.ink}>
                                {formatClock(nextAt, language)}
                              </AppText>
                              {nextJob.estimatedDurationMin ? (
                                <AppText variant="label" tabular style={styles.ink}>
                                  {formatJobWindow(nextAt, nextJob.estimatedDurationMin, language)}
                                </AppText>
                              ) : null}
                            </View>
                            {showFrame ? <RoofFrame ink={ink} /> : null}
                          </View>
                        </>
                      ) : null}
                      <AppText
                        textBreakStrategy={inProgress ? 'balanced' : undefined}
                        lineBreakStrategyIOS={inProgress ? 'standard' : undefined}
                        variant="subtitle"
                        style={[styles.ink, inProgress && styles.progressTitle]}
                      >
                        {nextJob.title}
                      </AppText>
                      {nextJob.address ? (
                        <View style={styles.detail}>
                          <Icon name="mapPin" size={inProgress ? 18 : 16} color={inProgress ? ink + 'B3' : ink} />
                          <AppText
                            variant={inProgress ? 'label' : 'bodySm'}
                            style={[styles.ink, styles.flex, inProgress && styles.secondary]}
                          >
                            {nextJob.address}
                          </AppText>
                        </View>
                      ) : null}
                      {nextMeta ? (
                        <View style={styles.detail}>
                          <Icon name="user" size={inProgress ? 18 : 16} color={inProgress ? ink + 'B3' : ink} />
                          <AppText
                            variant={inProgress ? 'label' : 'bodySm'}
                            style={[styles.ink, styles.flex, inProgress && styles.secondary]}
                          >
                            {nextMeta}
                          </AppText>
                        </View>
                      ) : null}
                    </DashboardButton>
                    {/* Keep the row together so Android Tab reaches the job summary before its actions. */}
                    <View collapsable={!inProgress} style={[styles.actions, stackActions && styles.wrapActions]}>
                      <DashboardButton
                        accessibilityLabel={isOnSiteHero ? t('today.open') : t('today.navigate')}
                        disabled={!isOnSiteHero && !nextJob.address}
                        accessibilityState={{ disabled: !isOnSiteHero && !nextJob.address }}
                        onPress={() => {
                          if (isOnSiteHero) openJobDetail(nextJob.id)
                          else if (nextJob.address) openMaps(nextJob.address)
                        }}
                        style={[
                          styles.primary,
                          inProgress && styles.progressPrimary,
                          stackActions && styles.full,
                          !isOnSiteHero && !nextJob.address && styles.disabled,
                        ]}
                      >
                        <AppText
                          variant="bodyStrong"
                          align="center"
                          style={[styles.primaryText, inProgress && styles.progressPrimaryText]}
                        >
                          {isOnSiteHero ? t('today.open') : t('today.navigate')}
                        </AppText>
                        {showOpenArrow ? (
                          <Icon name="arrowRight" size={22} color={styles.progressPrimaryText.color} />
                        ) : null}
                      </DashboardButton>
                      {nextJob.customerPhone ? (
                        <>
                          <DashboardButton
                            accessibilityLabel={t('jobs.callName', { name: nextJob.customerName || t('jobs.customer') })}
                            onPress={() => Linking.openURL('tel:' + nextJob.customerPhone)}
                            style={shortcutStyle}
                          >
                            <Icon name="phone" size={inProgress ? 22 : 20} color={ink} />
                          </DashboardButton>
                          <DashboardButton
                            accessibilityLabel={t('today.message', { name: nextJob.customerName || t('jobs.customer') })}
                            onPress={() => Linking.openURL('sms:' + nextJob.customerPhone)}
                            style={shortcutStyle}
                          >
                            <Icon name="message" size={inProgress ? 22 : 20} color={ink} />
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
                          style={shortcutStyle}
                        >
                          <View style={inProgress && styles.direction}>
                            <Icon name={isOnSiteHero ? 'navigate' : 'briefcase'} size={inProgress ? 22 : 20} color={ink} />
                          </View>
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
                      label={stats.pending_invoices > 0 ? t('today.review') : t('today.add')}
                      variant="primary"
                      size="md"
                      onPress={() => (stats.pending_invoices > 0 ? navigation.navigate('Invoices') : setCreating(true))}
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
                <View style={styles.summary}>
                  <View style={styles.moneySlip}>
                    <MoneyRow
                      primary
                      label={t('today.outstanding')}
                      value={outstanding}
                      hint={t('today.invoicesHint')}
                      onPress={() => navigation.navigate('Invoices')}
                    />
                    <View
                      style={styles.moneyDivider}
                      pointerEvents="none"
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <Svg width="100%" height={1}>
                        <Line x1="0" x2="100%" y1={0.5} y2={0.5} stroke={colors.textMuted} strokeOpacity={0.45} strokeDasharray="5 4" />
                      </Svg>
                    </View>
                    <MoneyRow
                      label={t('today.collected')}
                      value={collected}
                      hint={t('today.earningsHint')}
                      onPress={() => navigation.navigate('Profile', { screen: 'Earnings', initial: false })}
                    />
                  </View>
                  <DashboardButton
                    onHero={false}
                    style={styles.progressFooter}
                    accessibilityLabel={`${t('today.jobs')}, ${jobProgress}`}
                    accessibilityHint={t('today.jobsHint')}
                    onPress={() => navigation.navigate('Jobs')}
                  >
                    <View style={styles.progressHeader}>
                      <AppText variant="bodySm" weight="500">{t('today.jobs')}</AppText>
                      <AppText variant="bodySm" tabular>{jobProgress}</AppText>
                    </View>
                    {jobsTodayCount > 0 ? (
                      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <ProgressSegments items={progressSegments} accessibilityLabel={jobProgress} />
                      </View>
                    ) : null}
                  </DashboardButton>
                </View>
              </>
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
                  onActionPress={laterJobs.length > 0 ? () => navigation.navigate('Jobs') : undefined}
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
                  laterJobs.map((job) => (
                    <ScheduleCard key={job.id} agenda job={job} onPress={() => openJobDetail(job.id)} />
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
                  subtitle={info.subtitle}
                  divider={idx < Math.min(queue.length, 3) - 1}
                  onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
                />
              )
            })}
          </View>
        ) : null}
      </ScrollView>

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
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  narrow: { paddingHorizontal: t.space.m },
  scrollContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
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
  summary: { marginTop: t.space.m },
  summaryFocus: { outlineWidth: 2, outlineOffset: 2, outlineColor: t.colors.text },
  moneySlip: {
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.card,
    borderWidth: 1,
    borderColor: t.colors.hairline,
  },
  moneyRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.m,
    borderRadius: t.radius.card,
  },
  moneyContent: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  moneyValue: { marginLeft: 'auto', maxWidth: '100%' },
  moneyDivider: { marginHorizontal: t.space.m },
  progressFooter: { minHeight: 48, justifyContent: 'center', paddingVertical: t.space.sm, gap: t.space.s },
  progressHeader: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },

  heroCard: {
    marginTop: t.space.sm,
    padding: t.space.m,
    gap: t.space.sm,
    backgroundColor: t.scheme === 'dark' ? t.colors.surface : t.colors.inverse,
    borderRadius: t.radius.card,
  },
  heroFocus: { outlineWidth: 2, outlineOffset: 2, outlineColor: t.scheme === 'dark' ? t.colors.text : t.colors.onInverse },
  progressCard: { gap: t.space.l, borderRadius: t.radius.panel },
  wideCard: { padding: t.space.ml },
  progressBadge: {
    paddingVertical: t.space.xs,
    paddingHorizontal: 10,
    borderRadius: t.radius.pill,
    maxWidth: '100%',
    backgroundColor: darkPalette.positiveDot + '33',
  },
  progressDot: { backgroundColor: darkPalette.positiveDot },
  badgeText: { flexShrink: 1, color: t.scheme === 'dark' ? t.colors.text : t.colors.ctaTint },
  progressTime: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, flexWrap: 'wrap', maxWidth: '100%' },
  progressTitle: {
    marginTop: t.space.sm,
    marginBottom: t.space.s,
  },
  secondary: { opacity: 0.84 },
  progressPrimary: {
    flexDirection: 'row',
    flexBasis: 0,
    paddingHorizontal: t.space.xs,
    gap: t.space.sm,
    backgroundColor: BRAND_01A.gold,
  },
  progressPrimaryText: { color: BRAND_01A.forest, fontWeight: '600', flexShrink: 1 },
  progressShortcut: {
    borderWidth: 0,
    borderRadius: t.radius.control,
    backgroundColor: (t.scheme === 'dark' ? t.colors.text : t.colors.onInverse) + '1A',
  },
  direction: { transform: [{ rotate: '45deg' }] },
  heroBody: { gap: t.space.xs },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.space.s,
  },
  heroStatus: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: {
    height: 7,
    width: 7,
    borderRadius: 4,
    backgroundColor: t.scheme === 'dark' ? t.colors.positiveDot : t.colors.ctaTint,
  },
  timing: {
    color: t.colors.ctaTintText,
    backgroundColor: t.colors.ctaTint,
    borderRadius: t.radius.segment,
    paddingHorizontal: t.space.s,
    paddingVertical: t.space.xs,
    overflow: 'hidden',
  },
  warn: { color: t.colors.warnText, backgroundColor: t.colors.warnTint },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  time: { flexShrink: 1, gap: t.space.xxs },
  ink: { color: t.scheme === 'dark' ? t.colors.text : t.colors.onInverse },
  detail: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  wrapActions: { flexWrap: 'wrap', justifyContent: 'space-evenly' },
  primary: {
    flexGrow: 1,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: t.colors.ctaTint,
    borderRadius: t.radius.control,
    padding: t.space.s,
  },
  full: { width: '100%', flexBasis: 'auto' },
  primaryText: { color: t.colors.ctaTintText },
  disabled: { opacity: 0.5 },
  shortcut: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: t.scheme === 'dark' ? t.colors.textMuted : t.colors.onInverse,
    borderWidth: 1,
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
  scheduleWithAction: { marginTop: t.space.sm },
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
