import React, { useRef } from 'react'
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
  StatStrip,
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
  IconButton,
  AppText,
  useScrollHeader,
} from '@tradiemate/ui-native'
import { useSheetFocus } from '../../components/shared/useSheetFocus'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { addDays, addMinutes, differenceInMinutes, format, isSameDay, isToday } from 'date-fns'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { readJobs, validJob } from '../../services/jobListRead'
import api from '../../services/apiService'
import { formatClock, formatDuration, formatJobWindow, formatNextUp } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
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

const readSchedule = () => readJobs(10)

async function readUnread() {
  const response = (await api.get('/notifications')) as any
  const list = response?.data?.notifications ?? response?.data?.data?.notifications
  return Array.isArray(list) ? list.filter((item) => !item.isRead).length : 0
}

// A running job may have no booking time. Never invent a duration or count from "now".
function inProgressTime(start: Date | null, minutes: number | null | undefined, today: Date) {
  if (!start) return null
  if (minutes && Number.isSafeInteger(minutes) && minutes > 0) {
    const end = addMinutes(start, minutes)
    if (Number.isFinite(end.getTime())) {
      return { label: 'Est. end', spoken: 'Estimated end', time: formatNextUp(end, today) }
    }
  }
  return { label: 'Scheduled', spoken: 'Scheduled', time: formatNextUp(start, today) }
}

/** Main.dc.html shows the day only when the next job is not today. */
function nextJobDay(date: Date, now: Date): string | null {
  if (isSameDay(date, now)) return null
  if (isSameDay(date, addDays(now, 1))) return 'Tomorrow'
  return format(date, 'EEE d MMM')
}

/** Header sync state as a dot plus words (Main.dc.html "● Online"). */
function syncState(
  status: 'online' | 'syncing' | 'offline' | null,
  queued: number,
): { label: string; tone: StatusTone } {
  if (status === null) return { label: 'Connecting…', tone: 'neutral' }
  if (status === 'syncing') return { label: 'Syncing…', tone: 'warning' }
  if (status === 'offline') return { label: queued > 0 ? `Offline · ${queued} to sync` : 'Offline', tone: 'warning' }
  return queued > 0 ? { label: `${queued} to sync`, tone: 'warning' } : { label: 'Online', tone: 'positive' }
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

function HeroButton({ style, ...props }: Omit<PressableProps, 'style'> & { style: StyleProp<ViewStyle> }) {
  const styles = useStyles()
  const [focused, setFocused] = React.useState(false)
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, focused && styles.heroFocus, pressed && styles.pressed]}
    />
  )
}

export function DashboardScreen({ navigation }: any) {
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
    const name = firstName ? `, ${firstName}` : ''
    if (hour < 12) return `Good morning${name}`
    if (hour < 17) return `Good afternoon${name}`
    return `Good evening${name}`
  }
  const { queue } = useOfflineQueue()
  const summary = useScreenRead(navigation, readStats)
  const schedule = useScreenRead(navigation, readSchedule)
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

  const todaySchedule = (schedule.data ?? []).filter((job) => !!job.scheduledAt && isToday(new Date(job.scheduledAt)))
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

  const nextAt = nextJob?.scheduledAt ? new Date(nextJob.scheduledAt) : null
  const nextDay = nextAt ? nextJobDay(nextAt, today) : null
  const inProgress = nextJob?.status === 'IN_PROGRESS'
  const stackActions = inProgress ? width < 320 || fontScale > 1.15 : compact
  // At 320 dp the three 48 dp shortcuts leave just enough room for the label.
  const showOpenArrow = inProgress && (stackActions || width >= 360 || !nextJob.customerPhone || !nextJob.address)
  const shortcutStyle = [styles.shortcut, inProgress && styles.progressShortcut]
  const progressTime = inProgress ? inProgressTime(nextAt, nextJob.estimatedDurationMin, today) : null
  const isActiveHero = !!nextJob && ACTIVE_STATUSES.has(nextJob.status)
  const isOnSiteHero = !!nextJob && ON_SITE_STATUSES.has(nextJob.status)
  const heroStatus = nextJob ? jobStatusDisplay(nextJob.status) : null

  const timingPill = (() => {
    if (!nextAt || isActiveHero || !isToday(nextAt)) return null
    const diffMin = differenceInMinutes(nextAt, today)
    if (diffMin >= 1) return { label: `In ${formatDuration(diffMin)}`, tone: 'cta' as const }
    if (diffMin >= -10) return { label: 'Starting now', tone: 'cta' as const }
    return { label: 'Past start', tone: 'warn' as const }
  })()

  // No API gives the drive time before the commute starts: dev builds show the board's sample.
  const travelMin = nextJob && !inProgress ? devSample(SAMPLE_NEXT_JOB_TRAVEL_MIN) : undefined
  const nextMeta = nextJob
    ? [
        nextJob.customerName,
        travelMin !== undefined ? `${travelMin} min away` : null,
        !inProgress && nextJob.estimatedDurationMin ? `${formatDuration(nextJob.estimatedDurationMin)} job` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  const sync = syncState(networkStatus, queue.length)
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
  const scheduleTitle = !stats || summary.failed ? 'Today’s jobs' : hasPastLaterJob ? 'More jobs today' : 'Later today'

  const progressSegments = buildProgressSegments(jobsTodayCount, completedTodayCount, isActiveHero)
  const allDoneToday =
    reliableSchedule && !nextJob && laterJobs.length === 0 && (jobsTodayCount > 0 || completedTodayCount > 0)

  const quickActions = (
    <View style={styles.iconActions}>
      <IconButton
        icon="calendar"
        appearance="soft"
        accessibilityLabel="Calendar"
        onPress={() => navigation.navigate('Calendar')}
      />
      <View>
        <IconButton
          icon="bell"
          appearance="soft"
          accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          onPress={() => navigation.navigate('Notifications')}
        />
        {unreadCount > 0 ? <View style={styles.unreadDot} pointerEvents="none" /> : null}
      </View>
    </View>
  )

  return (
    <Screen
      padded={false}
      overlay={
        <CompactHeaderBar
          testID="today-compact-header"
          title="Today"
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
              accessibilityLabel="Create job"
              accessibilityState={{ expanded: creating }}
              onPress={() => setCreating(true)}
              style={({ pressed }) => [styles.create, pressed && styles.pressed]}
            >
              <View style={styles.add}>
                <Icon name="plus" size={22} color={colors.onAccent} />
              </View>
            </Pressable>
          }
          eyebrow={format(today, 'EEEE d MMMM')}
          eyebrowRight={
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Sync status: ${sync.label}`}
                accessibilityHint="Opens offline and sync status"
                onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
                style={({ pressed }) => [
                  styles.syncPill,
                  sync.tone === 'positive'
                    ? styles.syncPillPositive
                    : sync.tone === 'warning'
                    ? styles.syncPillWarning
                    : styles.syncPillNeutral,
                  pressed && styles.pressed,
                ]}
              >
                <StatusText label={sync.label} tone={sync.tone} emphasis="quiet" size="sm" />
              </Pressable>
              {quickActions}
            </View>
          }
        />

        {networkStatus === 'offline' ? (
          <View style={styles.offlineBanner}>
            <Banner
              tone="warning"
              title="You're offline"
              message={
                queue.length > 0
                  ? `${queue.length} ${queue.length === 1 ? 'change' : 'changes'} will sync when you're back in range.`
                  : 'Reconnect to refresh your jobs and invoices.'
              }
              onPress={() => navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })}
            />
          </View>
        ) : null}

        {bothFailed ? (
          <ReadStatus label="today's work" read={combinedRead} />
        ) : (
          <>
            <ReadStatus
              label="today's summary"
              read={summary}
              saved={!!stats}
              skeleton={
                <View style={styles.summarySkeleton}>
                  <SkeletonCard variant="hero" accessibilityLabel="Loading next job" />
                  <SkeletonStatStrip columns={3} accessibilityLabel="Loading today's summary" />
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
                    <HeroButton
                      accessibilityLabel={[
                        isActiveHero
                          ? `Active job ${nextJob.title}${heroStatus ? `, ${heroStatus.label}` : ''}`
                          : `Next job ${nextJob.title}`,
                        inProgress
                          ? progressTime && progressTime.spoken + ' ' + progressTime.time
                          : nextAt && formatNextUp(nextAt, today),
                        timingPill?.label,
                        nextJob.address,
                        nextMeta,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      accessibilityHint="Opens the job"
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
                              <AppText variant="label" weight="500" style={[styles.ink, styles.secondary]}>
                                {progressTime.label}
                              </AppText>
                              <AppText variant="bodyStrong" weight="600" style={styles.ink}>
                                {progressTime.time}
                              </AppText>
                            </View>
                          ) : null}
                        </View>
                      ) : nextAt ? (
                        <>
                          <View style={styles.heroTopRow}>
                            <AppText variant="label" weight="600" style={styles.ink}>
                              {isActiveHero ? 'ACTIVE JOB' : nextDay ? 'Next job · ' + nextDay : 'Next job'}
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
                                {formatClock(nextAt)}
                              </AppText>
                              {nextJob.estimatedDurationMin ? (
                                <AppText variant="label" tabular style={styles.ink}>
                                  {formatJobWindow(nextAt, nextJob.estimatedDurationMin)}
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
                        variant={inProgress ? 'heading' : 'subtitle'}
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
                    </HeroButton>
                    {/* Keep the row together so Android Tab reaches the job summary before its actions. */}
                    <View collapsable={!inProgress} style={[styles.actions, stackActions && styles.wrapActions]}>
                      <HeroButton
                        accessibilityLabel={isOnSiteHero ? 'Open job' : 'Navigate'}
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
                          {isOnSiteHero ? 'Open job' : 'Navigate'}
                        </AppText>
                        {showOpenArrow ? (
                          <Icon name="arrowRight" size={22} color={styles.progressPrimaryText.color} />
                        ) : null}
                      </HeroButton>
                      {nextJob.customerPhone ? (
                        <>
                          <HeroButton
                            accessibilityLabel={'Call ' + (nextJob.customerName || 'customer')}
                            onPress={() => Linking.openURL('tel:' + nextJob.customerPhone)}
                            style={shortcutStyle}
                          >
                            <Icon name="phone" size={inProgress ? 22 : 20} color={ink} />
                          </HeroButton>
                          <HeroButton
                            accessibilityLabel={'Message ' + (nextJob.customerName || 'customer')}
                            onPress={() => Linking.openURL('sms:' + nextJob.customerPhone)}
                            style={shortcutStyle}
                          >
                            <Icon name="message" size={inProgress ? 22 : 20} color={ink} />
                          </HeroButton>
                        </>
                      ) : null}
                      {!isOnSiteHero || nextJob.address ? (
                        <HeroButton
                          accessibilityLabel={isOnSiteHero ? 'Navigate' : 'Open job'}
                          onPress={() => {
                            if (!isOnSiteHero) openJobDetail(nextJob.id)
                            else if (nextJob.address) openMaps(nextJob.address)
                          }}
                          style={shortcutStyle}
                        >
                          <View style={inProgress && styles.direction}>
                            <Icon name={isOnSiteHero ? 'navigate' : 'briefcase'} size={inProgress ? 22 : 20} color={ink} />
                          </View>
                        </HeroButton>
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
                          All done for today
                        </AppText>
                        <AppText variant="bodySm" style={styles.doneSub}>
                          {`${Math.max(completedTodayCount, jobsTodayCount)} ${
                            Math.max(completedTodayCount, jobsTodayCount) === 1 ? 'job' : 'jobs'
                          } completed today`}
                        </AppText>
                      </View>
                    </View>
                    <Button
                      label={stats.pending_invoices > 0 ? 'Review invoices' : 'Add a job'}
                      variant="primary"
                      size="md"
                      onPress={() => (stats.pending_invoices > 0 ? navigation.navigate('Invoices') : setCreating(true))}
                    />
                  </Card>
                ) : reliableSchedule && !laterJobs.length && jobsTodayCount === 0 ? (
                  <Card tone="fill" padding="lg" style={styles.emptyHeroCard}>
                    <AppText variant="label" tone="muted">
                      Next job
                    </AppText>
                    <View style={styles.noJobBody}>
                      <AppText tone="muted" align="center">
                        No jobs booked yet today
                      </AppText>
                      <Button
                        label="Add a quick job →"
                        variant="text"
                        size="sm"
                        style={styles.quickJobLink}
                        onPress={() => navigation.navigate('Jobs', { screen: 'QuickJob', initial: false })}
                      />
                    </View>
                  </Card>
                ) : null}
                <View style={styles.bentoCard}>
                  <StatStrip
                    style={styles.bentoStats}
                    items={[
                      {
                        value: String(jobsTodayCount),
                        label: 'Jobs',
                        onPress: () => navigation.navigate('Jobs'),
                        accessibilityHint: 'Opens jobs',
                      },
                      {
                        value: String(stats.pending_invoices),
                        label: 'To invoice',
                        tone: stats.pending_invoices > 0 ? 'accent' : 'default',
                        onPress: () => navigation.navigate('Invoices'),
                        accessibilityHint: 'Opens invoices',
                      },
                      {
                        value: formatCentsToAUD(stats.estimated_revenue_today_cents),
                        label: 'Expected',
                        onPress: () => navigation.navigate('Profile', { screen: 'Earnings', initial: false }),
                        accessibilityHint: 'Opens earnings',
                      },
                    ]}
                  />
                  {jobsTodayCount > 0 ? (
                    <View style={styles.progressFooter}>
                      <View style={styles.progressHeader}>
                        <AppText variant="caption" tone="muted">
                          Today’s progress
                        </AppText>
                        <AppText variant="caption" weight="600" tabular>
                          {`${completedTodayCount} of ${jobsTodayCount} ${jobsTodayCount === 1 ? 'job' : 'jobs'} done`}
                        </AppText>
                      </View>
                      <ProgressSegments
                        items={progressSegments}
                        accessibilityLabel={`${completedTodayCount} of ${jobsTodayCount} jobs done today`}
                      />
                    </View>
                  ) : null}
                </View>
              </>
            )}

            {/* Remaining Today Schedule (Unified 3-tier Flat Job Cards) */}
            <SectionLabel
              headingRef={schedule.headingRef}
              label={scheduleTitle}
              meta={laterJobs.length > 0 ? `${laterJobs.length} ${laterJobs.length === 1 ? 'job' : 'jobs'}` : undefined}
              actionLabel={laterJobs.length > 0 ? 'See all' : undefined}
              onActionPress={laterJobs.length > 0 ? () => navigation.navigate('Jobs') : undefined}
              style={styles.scheduleSectionLabel}
            />
            <ReadStatus
              label="today's schedule"
              read={schedule}
              saved={laterJobs.length > 0}
              skeleton={
                <SkeletonList
                  rows={3}
                  leadingWidth={72}
                  trailing={false}
                  accessibilityLabel="Loading today's schedule"
                />
              }
            />
            {laterJobs.length > 0 ? (
              <View style={styles.laterStack}>
                {laterJobs.map((job) => (
                  <ScheduleCard key={job.id} job={job} onPress={() => openJobDetail(job.id)} />
                ))}
              </View>
            ) : reliableSchedule && !allDoneToday ? (
              <Card tone="fill" padding="lg" style={[styles.noJobCard, styles.laterEmpty]}>
                <AppText tone="muted" align="center">
                  No other jobs scheduled for today
                </AppText>
              </Card>
            ) : null}
          </>
        )}

        {queue.length > 0 ? (
          <View style={styles.waitingSection}>
            <SectionLabel label="Waiting to sync" style={styles.sectionHeader} />
            {queue.slice(0, 3).map((item, idx) => {
              const info = formatQueueAction(item.action)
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
        title="Add a job"
        subtitle="Pick how much detail you want to enter now"
        options={[
          {
            label: 'Quick job',
            description: 'Just the basics — customer, address & time',
            icon: 'clock',
            onPress: () => startJob('QuickJob'),
          },
          {
            label: 'Full job details',
            description: 'Add description, duration, notes & schedule',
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
  create: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  add: {
    width: 40,
    height: 40,
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: t.space.s,
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
  },
  syncPill: {
    minHeight: 48,
    borderRadius: t.radius.pill,
    justifyContent: 'center',
    paddingHorizontal: t.space.sm,
  },
  syncPillPositive: { backgroundColor: t.colors.ctaTint },
  syncPillWarning: { backgroundColor: t.colors.warnTint },
  syncPillNeutral: { backgroundColor: t.colors.fill },
  unreadDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: t.colors.bg,
    backgroundColor: t.colors.accent,
  },
  offlineBanner: { marginTop: t.space.m },
  summarySkeleton: { gap: t.space.ml, marginTop: t.space.m },

  // Summary and daily progress
  bentoCard: {
    marginTop: t.space.m,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
    overflow: 'hidden',
  },
  bentoStats: {
    borderTopWidth: 0,
    borderBottomWidth: 0,
    paddingVertical: t.space.sm,
  },
  progressFooter: {
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.sm,
    gap: t.space.xs,
  },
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
  wideCard: { padding: t.space.ml, marginHorizontal: t.space.m - t.size.screenPadding },
  progressBadge: {
    paddingVertical: t.space.xs,
    paddingHorizontal: 10,
    borderRadius: t.radius.pill,
    maxWidth: '100%',
    backgroundColor: darkPalette.positiveDot + '33',
  },
  progressDot: { backgroundColor: darkPalette.positiveDot },
  badgeText: { flexShrink: 1, color: t.scheme === 'dark' ? t.colors.text : t.colors.ctaTint },
  progressTime: { flexDirection: 'row', alignItems: 'center', gap: t.space.s, flexWrap: 'wrap', maxWidth: '100%' },
  progressTitle: {
    marginTop: t.space.sm,
    marginBottom: t.space.s,
    fontSize: 25,
    lineHeight: 28,
    letterSpacing: -0.7,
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

  // Remaining schedule cards
  scheduleSectionLabel: {
    marginTop: t.space.l,
  },
  laterStack: {
    marginTop: t.space.s,
    gap: t.space.sm,
  },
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
