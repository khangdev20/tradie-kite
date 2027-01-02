import { compareAppointments, dayStopNumbers } from '../../components/jobs/dayStops'
import { i18n, useAppTranslation } from '../../i18n'
import React, { useRef, useState } from 'react'
import { isDashboardJob, useWorkDay } from '../../hooks/useWorkDay'
import {
  AccessibilityInfo,
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  View,
  useWindowDimensions,
} from 'react-native'
import type { TFunction } from 'i18next'
import { zhCN } from 'date-fns/locale/zh-CN'
import { civilDay, visitToday, wallDate } from '../../utils/appointmentTime'
import { differenceInMinutes, format, isSameDay, addDays } from 'date-fns'
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  LargeTitle,
  Screen,
  SearchField,
  SegmentedControl,
  SkeletonCard,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { GroupHeading } from '../../components/shared/ActivityFilters'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useDockLayout } from '../../hooks/useDockLayout'
import { needsAppointment, needsResponse } from '../../utils/jobStatus'
import { useListShortcut } from '../../hooks/useListShortcut'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { readJobs, savedJobs } from '../../services/jobListRead'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { ScheduleCard, jobSuburb, ACTIVE_STATUSES } from '../../components/jobs/ScheduleCard'
import { formatDuration } from '../../utils/when'

type JobTab = 'upcoming' | 'done' | 'all'

const DONE_STATUSES = new Set(['COMPLETED', 'INVOICED', 'CANCELLED'])

const JOB_TABS: JobTab[] = ['upcoming', 'done', 'all']

export { jobSuburb, jobSubtitle } from '../../components/jobs/ScheduleCard'

/** "Today · Tue 24 Nov", "Tomorrow · Wed 25 Nov", "Thu 26 Nov". */
export function jobDayLabel(date: Date, t: TFunction = i18n.t, language = i18n.language, today = new Date()): string {
  const day = language === 'zh-Hans' ? format(date, 'M月d日 EEE', { locale: zhCN }) : format(date, 'EEE d MMM')
  if (isSameDay(date, today)) return `${t('jobs.today')} · ${day}`
  if (isSameDay(date, addDays(today, 1))) return `${t('jobs.tomorrow')} · ${day}`
  return day
}

const timeOf = (job: any) => (job.scheduledAt ? new Date(job.scheduledAt).getTime() : NaN)

/** Scheduled jobs by time; jobs with no time go last. */
function byTime(direction: 1 | -1) {
  return (a: any, b: any) => {
    const ta = timeOf(a)
    const tb = timeOf(b)
    if (Number.isNaN(ta) || Number.isNaN(tb)) return Number.isNaN(ta) ? (Number.isNaN(tb) ? 0 : 1) : -1
    return compareAppointments(a, b) * direction
  }
}

type JobSection = { key: string; title: string; data: any[] }

function groupByDay(jobList: any[], keyPrefix: string, t: TFunction, language: string): JobSection[] {
  const sections: JobSection[] = []
  for (const job of jobList) {
    const time = timeOf(job)
    const zone = job.appointmentTimeZone
    const now = wallDate(new Date(), zone)
    const dayKey = Number.isNaN(time) ? 'none' : civilDay(new Date(time), zone) + '-' + civilDay(now)
    const last = sections[sections.length - 1]
    if (last && last.key === `${keyPrefix}-${dayKey}-${sections.length - 1}`) {
      last.data.push(job)
    } else {
      sections.push({
        key: `${keyPrefix}-${dayKey}-${sections.length}`,
        title: Number.isNaN(time) ? t('jobs.noDate') : jobDayLabel(wallDate(new Date(time), zone), t, language, now),
        data: [job],
      })
    }
  }
  return sections
}

/** "Next, in 40 min" for a job later today; "Next" otherwise. */
function nextHint(job: any, now: Date, t: TFunction, language: string): string {
  const time = new Date(job.scheduledAt)
  if (!visitToday(job, now)) return t('jobs.next')
  const minutes = differenceInMinutes(time, now)
  return minutes >= 1 ? t('jobs.nextIn', { duration: formatDuration(minutes, language) }) : t('jobs.now')
}

function openDirections(address: string) {
  const encoded = encodeURIComponent(address)
  const url = Platform.OS === 'ios' ? `maps://?q=${encoded}` : `geo:0,0?q=${encoded}`
  Linking.openURL(url).catch(() => {
    Linking.openURL(`https://maps.google.com/?q=${encoded}`).catch(() => {})
  })
}

function callCustomer(phone: string) {
  Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() => {})
}

export { isDashboardJob } from '../../hooks/useWorkDay'

export function JobListScreen({ navigation, route }: any) {
  const { t, language } = useAppTranslation()
  const segments = JOB_TABS.map(value => ({ value, label: t(`jobs.${value}`) }))
  const { colors } = useTheme()
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const compact = width < 360
  const wideLabels = (width - (compact ? 32 : 48)) / fontScale < 260
  const searchButton = useRef<View>(null)
  const listRef = useRef<FlatList<JobSection>>(null)
  const scrollHeader = useScrollHeader()
  const { paddingBottom } = useDockLayout()
  useTabScrollToTop(navigation, listRef, scrollHeader.scrollToTop)
  const { zone, day, dayKey } = useWorkDay()
  const read = useScreenRead(navigation, readJobs, savedJobs, day + zone)
  const [tab, setTab] = useState<JobTab>('upcoming')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [todayOnly, setTodayOnly] = useState(false)
  const [fromInvoices, setFromInvoices] = useState(false)
  const selectTab = (value: JobTab) => {
    setTab(value)
    setTodayOnly(false)
    setFromInvoices(false)
  }
  const { queue } = useOfflineQueue()
  const statusReviews = queue.filter(item => item.statusConflict).map(item => item.id).join(',')
  useRefreshAfterSync(queue.length, read, statusReviews)

  const jobs = React.useMemo(() => pendingJobs(read.data ?? [], queue), [read.data, queue])
  const stops = React.useMemo(() => dayStopNumbers(jobs, dayKey), [jobs, dayKey])

  const isJobUnsynced = (jobId: string) =>
    queue.some(item => (item.action === 'CREATE_JOB' && item.payload.id === jobId) ||
      (['UPDATE_STATUS', 'UPDATE_NOTES'].includes(item.action) && item.payload.jobId === jobId))

  const q = search.trim().toLowerCase()
  const now = new Date()
  const filtered = jobs.length > 0 || !!q || todayOnly
  const clearFilters = () => {
    setSearch('')
    selectTab('all')
  }
  const matching = jobs.filter(
    (job) => (!todayOnly || isDashboardJob(job, now)) && (
      !q ||
      job.title?.toLowerCase().includes(q) ||
      job.customerName?.toLowerCase().includes(q) ||
      job.address?.toLowerCase().includes(q)),
  )
  // Work still to do runs soonest first; finished work runs newest first (Jobs.dc.html).
  const requests = matching.filter(needsResponse)
  const toDo = matching.filter(job => !DONE_STATUSES.has(job.status) && !needsResponse(job)).sort(byTime(1))
  const done = matching.filter((job) => DONE_STATUSES.has(job.status)).sort(byTime(-1))

  const hasActiveJob = tab === 'upcoming' && toDo.some((job) => ACTIVE_STATUSES.has(job.status))
  const nextJob =
    tab === 'upcoming'
      ? toDo.find((job) => !ACTIVE_STATUSES.has(job.status) && timeOf(job) >= now.getTime())
      : undefined

  const jobSections = tab === 'done' ? [] : groupByDay(toDo, 'todo', t, language)
  if (requests.length && tab !== 'done') {
    const future = jobSections.findIndex(section => {
      const time = timeOf(section.data[0])
      return !Number.isFinite(time) || civilDay(new Date(time), section.data[0].appointmentTimeZone) > civilDay(now, section.data[0].appointmentTimeZone)
    })
    jobSections.splice(future < 0 ? jobSections.length : future, 0, {
      key: 'requests', title: t('shortcuts.response'), data: requests,
    })
  }
  if (tab !== 'upcoming') jobSections.push(...groupByDay(done, 'done', t, language))
  const visibleCount = jobSections.reduce((sum, section) => sum + section.data.length, 0)
  const noCompleted = fromInvoices && !q && !read.pending && !read.failed && !!read.data &&
    !done.some(job => job.status === 'COMPLETED')
  useListShortcut<'today' | 'completed'>(navigation, route?.params, read, shortcut => {
    setSearch('')
    setSearchOpen(false)
    setTab(shortcut === 'today' ? 'all' : shortcut === 'completed' ? 'done' : 'upcoming')
    setTodayOnly(shortcut === 'today')
    setFromInvoices(shortcut === 'completed')
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
  }, [todayOnly ? t('shortcuts.today') : t(`jobs.${tab}`), t('jobs.count', { count: visibleCount })].join(', '))

  const quickActionStyle = ({ pressed }: { pressed: boolean }) => [
    styles.quickActionBtn,
    fontScale > 1.15 && styles.stackedAction,
    pressed && styles.quickActionPressed,
  ]

  const renderCard = (job: any, index: number, section: JobSection, confirmedInHeading: boolean) => {
    const stop = stops.get(job.id)
    // Never connect across dates, skipped visits, or gaps left by a filter.
    const connectedAbove = !!stop && stops.get(section.data[index - 1]?.id) === stop - 1
    const connectedBelow = !!stop && stops.get(section.data[index + 1]?.id) === stop + 1
    const unsynced = isJobUnsynced(job.id)
    const isActive = ACTIVE_STATUSES.has(job.status)
    const isNext = !isActive && job.id === nextJob?.id
    const hint = isNext ? nextHint(job, now, t, language) : null
    const showQuickActions =
      tab !== 'done' &&
      (isActive || (isNext && !hasActiveJob)) &&
      (Boolean(job.address?.trim()) || Boolean(job.customerPhone?.trim()))
    return (
      <ScheduleCard
        agenda="jobs"
        stop={stop}
        connectedAbove={connectedAbove}
        connectedBelow={connectedBelow}
        confirmedInHeading={confirmedInHeading}
        key={job.id}
        job={job}
        hint={hint}
        unsynced={unsynced}
        onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
      >
        {showQuickActions ? (
          <View style={styles.quickActions}>
            {job.address?.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('jobs.directionsTo', { address: jobSuburb(job) ?? job.title })}
                onPress={() => openDirections(job.address)}
                style={quickActionStyle}
              >
                <Icon name="navigate" size={18} color={colors.ctaTintText} />
                <AppText
                  variant="label"
                  weight="600"
                  style={styles.quickActionText}
                >
                  {t('jobs.directions')}
                </AppText>
              </Pressable>
            ) : null}
            {job.customerPhone?.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('jobs.callName', { name: job.customerName || t('jobs.customer') })}
                onPress={() => callCustomer(job.customerPhone)}
                style={quickActionStyle}
              >
                <Icon name="phone" size={18} color={colors.ctaTintText} />
                <AppText
                  variant="label"
                  weight="600"
                  style={styles.quickActionText}
                >
                  {t('jobs.call')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScheduleCard>
    )
  }

  return (
    <Screen key={fontScale} padded={false} contentStyle={styles.screenContent}>
      <View style={[styles.pinnedHeader, scrollHeader.scrolled && styles.pinnedHeaderScrolled]}>
        <View style={[styles.headerPad, compact && styles.narrow]}>
          <LargeTitle
            headingRef={read.headingRef}
            title={t('tabs.Jobs')}
            right={
              <View style={styles.tools}>
                <Pressable
                  ref={searchButton}
                  accessibilityRole="button"
                  accessibilityLabel={searchOpen ? t('jobs.closeSearch') : t('jobs.search')}
                  accessibilityState={{ expanded: searchOpen }}
                  onPress={() => {
                    if (searchOpen) {
                      setSearch('')
                      requestAnimationFrame(() => {
                        if (searchButton.current)
                          AccessibilityInfo.sendAccessibilityEvent(searchButton.current, 'focus')
                      })
                    }
                    setSearchOpen(!searchOpen)
                  }}
                  style={styles.tool}
                >
                  <Icon name={searchOpen ? 'close' : 'search'} size={22} color={colors.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('jobs.create')}
                  onPress={() => navigation.navigate('NewJob')}
                  style={({ pressed }) => [styles.tool, pressed && styles.quickActionPressed]}
                >
                  <View style={styles.add}>
                    <Icon name="plus" size={22} color={colors.onAccent} />
                  </View>
                </Pressable>
              </View>
            }
          />
        </View>

        {searchOpen ? (
          <View style={[styles.searchBar, compact && styles.narrow]}>
            <SearchField
              accessibilityLabel={t('jobs.search')}
              placeholder={t('jobs.search')}
              value={search}
              onChangeText={setSearch}
              autoFocus
            />
          </View>
        ) : null}

        <View style={[styles.segmentWrap, compact && styles.narrow]}>
          {wideLabels ? (
            <View accessibilityRole="tablist" accessibilityLabel={t('jobs.filter')} style={styles.filters}>
              {segments.map(({ label, value }) => (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: tab === value }}
                  onPress={() => selectTab(value)}
                  style={[styles.filter, value === 'upcoming' && styles.longFilter, tab === value && styles.selected]}
                >
                  <AppText variant="label" align="center" weight={tab === value ? '600' : '400'}>
                    {label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          ) : (
            <SegmentedControl accessibilityLabel={t('jobs.filter')} options={segments} value={tab} onChange={selectTab} />
          )}
        </View>

        {todayOnly ? (
          <View style={[styles.searchMeta, compact && styles.narrow]}>
            <Button variant="text" size="sm" wrapLabel icon="close"
              label={t('shortcuts.today') + ' · ' + t('jobs.count', { count: visibleCount })}
              accessibilityLabel={t('shortcuts.clearToday') + ', ' + t('jobs.count', { count: visibleCount })}
              style={styles.clearToday} onPress={() => setTodayOnly(false)} />
          </View>
        ) : q ? (
          <View style={[styles.searchMeta, compact && styles.narrow]}>
            <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {t('jobs.found', { count: visibleCount })}
            </AppText>
          </View>
        ) : null}
      </View>
      <FlatList
        ref={listRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        ListHeaderComponent={
          <>
          <ReadStatus
            label={t('jobs.list')}
            read={read}
            saved={jobs.length > 0}
            skeleton={
              <View
                accessible
                accessibilityLabel={t('jobs.loading')}
                accessibilityState={{ busy: true }}
                style={styles.skeletonStack}
              >
                <SkeletonCard variant="detail" />
                <SkeletonCard variant="detail" />
                <SkeletonCard variant="detail" />
              </View>
            }
          />
          {noCompleted ? (
            <EmptyState icon="briefcase" title={t('shortcuts.noCompleted')} message={t('shortcuts.finish')}
              actionLabel={jobs.length ? t('invoices.viewJobs') : t('jobs.first')}
              onActionPress={jobs.length ? clearFilters : () => navigation.navigate('NewJob')} />
          ) : null}
          </>
        }
        ListEmptyComponent={
          read.data && !read.failed && !read.pending && !noCompleted ? (
            <EmptyState
              title={t('jobs.empty')}
              message={filtered ? t('jobs.tryFilter') : t('jobs.start')}
              icon="briefcase"
              actionLabel={filtered ? t('jobs.clear') : t('jobs.first')}
              onActionPress={filtered ? clearFilters : () => navigation.navigate('NewJob')}
            />
          ) : null
        }
        data={jobSections}
        keyExtractor={(item) => item.key}
        refreshControl={
          <RefreshControl refreshing={read.refreshing} onRefresh={read.onRefresh} tintColor={colors.accent} />
        }
        renderItem={({ item: section }) => {
          const confirmed = section.data.every(job =>
            (job.status === 'UPCOMING' || job.status === 'PENDING') &&
            stops.has(job.id) && !needsAppointment(job) && !isJobUnsynced(job.id),
          )
          return (
            <View>
              <GroupHeading
                compact
                item={{ id: section.key, heading: section.title, count: section.data.length }}
                countLabel={t('jobs.count', { count: section.data.length })}
                confirmedLabel={confirmed ? t('jobStatus.confirmed') : undefined}
              />
              {section.data.map((job, index) => renderCard(job, index, section, confirmed))}
            </View>
          )
        }}
        contentContainerStyle={[styles.listContent, compact && styles.narrow, { paddingBottom }]}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  screenContent: {
    paddingTop: t.space.s,
  },
  pinnedHeader: {
    backgroundColor: t.colors.bg,
    paddingBottom: t.space.xs,
  },
  pinnedHeaderScrolled: {
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  tools: { flexDirection: 'row', alignItems: 'center' },
  tool: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  add: {
    width: 40,
    height: 40,
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPad: {
    paddingHorizontal: t.size.screenPadding,
  },
  searchBar: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.s,
  },
  clearToday: { minHeight: 48 },
  filters: {
    flexDirection: 'row',
    padding: t.space.xs,
    backgroundColor: t.colors.fillSoft,
    borderRadius: t.radius.control,
  },
  filter: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: t.radius.segment },
  longFilter: { flex: 1.85 },
  selected: { backgroundColor: t.colors.segmentSelected },
  segmentWrap: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.m,
  },
  searchMeta: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.xs,
  },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
  skeletonStack: {
    gap: t.space.sm,
    paddingTop: t.space.m,
  },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s, marginTop: t.space.s },
  stackedAction: { flexBasis: '100%' },
  narrow: { paddingHorizontal: t.space.m },
  quickActionBtn: {
    flexBasis: 0,
    flexGrow: 1,
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.s,
    padding: t.space.s,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
  },
  quickActionPressed: { opacity: 0.7 },
  quickActionText: { color: t.colors.ctaTintText, flexShrink: 1, textAlign: 'center' },
}))
