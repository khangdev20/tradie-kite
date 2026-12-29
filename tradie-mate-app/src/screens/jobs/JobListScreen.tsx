import { i18n, useAppTranslation } from '../../i18n'
import React, { useRef, useState } from 'react'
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
import { differenceInMinutes, format, isToday, isTomorrow, startOfDay } from 'date-fns'
import {
  AppText,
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
import { useScreenRead } from '../../hooks/useScreenRead'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useDockLayout } from '../../hooks/useDockLayout'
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
export function jobDayLabel(date: Date, t: TFunction = i18n.t, language = i18n.language): string {
  const day = language === 'zh-Hans' ? format(date, 'M月d日 EEE', { locale: zhCN }) : format(date, 'EEE d MMM')
  if (isToday(date)) return `${t('jobs.today')} · ${day}`
  if (isTomorrow(date)) return `${t('jobs.tomorrow')} · ${day}`
  return day
}

const timeOf = (job: any) => (job.scheduledAt ? new Date(job.scheduledAt).getTime() : NaN)

/** Scheduled jobs by time; jobs with no time go last. */
function byTime(direction: 1 | -1) {
  return (a: any, b: any) => {
    const ta = timeOf(a)
    const tb = timeOf(b)
    if (Number.isNaN(ta) || Number.isNaN(tb)) return Number.isNaN(ta) ? (Number.isNaN(tb) ? 0 : 1) : -1
    return (ta - tb) * direction
  }
}

type JobSection = { key: string; title: string; data: any[] }

function groupByDay(jobList: any[], keyPrefix: string, t: TFunction, language: string): JobSection[] {
  const sections: JobSection[] = []
  for (const job of jobList) {
    const time = timeOf(job)
    const dayKey = Number.isNaN(time) ? 'none' : String(startOfDay(time).getTime())
    const last = sections[sections.length - 1]
    if (last && last.key === `${keyPrefix}-${dayKey}`) {
      last.data.push(job)
    } else {
      sections.push({
        key: `${keyPrefix}-${dayKey}`,
        title: Number.isNaN(time) ? t('jobs.noDate') : jobDayLabel(new Date(time), t, language),
        data: [job],
      })
    }
  }
  return sections
}

/** "Next, in 40 min" for a job later today; "Next" otherwise. */
function nextHint(job: any, now: Date, t: TFunction, language: string): string {
  const time = new Date(job.scheduledAt)
  if (!isToday(time)) return t('jobs.next')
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

export function JobListScreen({ navigation }: any) {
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
  const read = useScreenRead(navigation, readJobs, savedJobs)
  const [tab, setTab] = useState<JobTab>('upcoming')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { queue } = useOfflineQueue()
  useRefreshAfterSync(queue.length, read)

  const jobs = pendingJobs(read.data ?? [], queue)

  const isJobUnsynced = (jobId: string) =>
    queue.some(item => (item.action === 'CREATE_JOB' && item.payload.id === jobId) ||
      (['UPDATE_STATUS', 'UPDATE_NOTES'].includes(item.action) && item.payload.jobId === jobId))

  const q = search.trim().toLowerCase()
  const filtered = jobs.length > 0 || !!q
  const clearFilters = () => {
    setSearch('')
    setTab('all')
  }
  const matching = jobs.filter(
    (job) =>
      !q ||
      job.title?.toLowerCase().includes(q) ||
      job.customerName?.toLowerCase().includes(q) ||
      job.address?.toLowerCase().includes(q),
  )
  // Work still to do runs soonest first; finished work runs newest first (Jobs.dc.html).
  const toDo = matching.filter((job) => !DONE_STATUSES.has(job.status)).sort(byTime(1))
  const done = matching.filter((job) => DONE_STATUSES.has(job.status)).sort(byTime(-1))

  const now = new Date()
  const hasActiveJob = tab === 'upcoming' && toDo.some((job) => ACTIVE_STATUSES.has(job.status))
  const nextJob =
    tab === 'upcoming'
      ? toDo.find((job) => !ACTIVE_STATUSES.has(job.status) && timeOf(job) >= now.getTime())
      : undefined

  const jobSections =
    tab === 'upcoming'
      ? groupByDay(toDo, 'todo', t, language)
      : tab === 'done'
      ? groupByDay(done, 'done', t, language)
      : [...groupByDay(toDo, 'todo', t, language), ...groupByDay(done, 'done', t, language)]

  const visibleCount = jobSections.reduce((sum, section) => sum + section.data.length, 0)

  const renderCard = (job: any) => {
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
        agenda
        key={job.id}
        job={job}
        hint={hint}
        unsynced={unsynced}
        onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
      >
        {showQuickActions ? (
          <View style={[styles.quickActions, fontScale > 1.3 && styles.stacked]}>
            {job.address?.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('jobs.directionsTo', { address: jobSuburb(job) ?? job.title })}
                onPress={() => openDirections(job.address)}
                style={({ pressed }) => [styles.quickActionBtn, pressed && styles.quickActionPressed]}
              >
                <Icon name="navigate" size={16} color={colors.accentText} />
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
                style={({ pressed }) => [styles.quickActionBtn, pressed && styles.quickActionPressed]}
              >
                <Icon name="phone" size={16} color={colors.accentText} />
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
    <Screen padded={false} contentStyle={styles.screenContent}>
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
                  onPress={() => setTab(value)}
                  style={[styles.filter, value === 'upcoming' && styles.longFilter, tab === value && styles.selected]}
                >
                  <AppText variant="label" align="center" weight={tab === value ? '600' : '400'}>
                    {label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          ) : (
            <SegmentedControl accessibilityLabel={t('jobs.filter')} options={segments} value={tab} onChange={setTab} />
          )}
        </View>

        {q ? (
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
        }
        ListEmptyComponent={
          read.data && !read.failed ? (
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
        renderItem={({ item: section }) => (
          <View>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${section.title}, ${t('jobs.count', { count: section.data.length })}`}
              style={styles.dayHead}
            >
              <AppText variant="label" tone="muted" weight="600">{section.title}</AppText>
              <AppText variant="label" tone="muted">·</AppText>
              <AppText variant="label" tone="muted">
                {t('jobs.count', { count: section.data.length })}
              </AppText>
            </View>
            {section.data.map(renderCard)}
          </View>
        )}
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
  dayHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: t.space.xs,
    paddingTop: t.space.ml,
  },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.l },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  narrow: { paddingHorizontal: t.space.m },
  quickActionBtn: {
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickActionPressed: { opacity: 0.7 },
  quickActionText: { color: t.colors.accentText, flexShrink: 1 },
}))
