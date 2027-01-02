import { compareAppointments, dayStopNumbers } from '../../components/jobs/dayStops'
import React, { useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Calendar, LocaleConfig, type CalendarProps, type DateData } from 'react-native-calendars'
import { format, parseISO } from 'date-fns'
import { zhCN } from 'date-fns/locale/zh-CN'
import {
  AppText,
  Card,
  EmptyState,
  IconButton,
  NavHeader,
  Screen,
  SkeletonCard,
  SkeletonList,
  Banner,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useWorkDay } from '../../hooks/useWorkDay'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { pendingJobs } from '../../offline/jobs'
import { useAppTranslation } from '../../i18n'
import { trackEvent } from '../../services/analytics'
import { ScheduleCard } from '../../components/jobs/ScheduleCard'
import { readJobs, savedJobs } from '../../services/jobListRead'

// The library's default header groups both icon-only arrows into one adjustable view.
// Give each arrow a native target and keep the month adjustable for swipe users.
function MonthHeader({ month, addMonth }: Pick<CalendarProps, 'month' | 'addMonth'>) {
  const { t, isChinese } = useAppTranslation()
  const { colors } = useTheme()
  const styles = useStyles()
  const weekdays: string[] = isChinese
    ? ['日', '一', '二', '三', '四', '五', '六']
    : LocaleConfig.locales[LocaleConfig.defaultLocale].dayNamesShort
  const title = month?.toString(isChinese ? 'yyyy年M月' : 'MMMM yyyy')
  return (
    <View>
      <View style={styles.monthRow}>
        <IconButton
          icon="chevronLeft"
          color={colors.accentText}
          accessibilityLabel={t('calendar.previous')}
          onPress={() => addMonth?.(-1)}
        />
        <View
          accessible
          style={styles.month}
          accessibilityLabel={title}
          accessibilityRole="adjustable"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'increment') addMonth?.(1)
            if (nativeEvent.actionName === 'decrement') addMonth?.(-1)
          }}
        >
          <AppText variant="body" align="center" weight="600">{title}</AppText>
        </View>
        <IconButton
          icon="chevronRight"
          color={colors.accentText}
          accessibilityLabel={t('calendar.next')}
          onPress={() => addMonth?.(1)}
        />
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekdays.map(day => (
          <AppText key={day} style={styles.weekday} variant="caption" tone="muted" align="center">
            {day}
          </AppText>
        ))}
      </View>
    </View>
  )
}

interface DayProps {
  date?: DateData
  marking?: { selected?: boolean; marked?: boolean }
  onPress?: (date: DateData) => void
  accessibilityLabel?: string
  state?: string
}

function CalendarDay({ date, marking, onPress, accessibilityLabel, state }: DayProps) {
  const styles = useStyles()
  const { t, isChinese } = useAppTranslation()
  if (!date) return null
  const selected = !!marking?.selected
  const today = date.dateString === format(new Date(), 'yyyy-MM-dd')
  const spokenDate = isChinese
    ? [
        today && t('jobs.today'),
        format(parseISO(date.dateString), 'yyyy年M月d日 EEEE', { locale: zhCN }),
        marking?.marked && t('calendar.scheduled'),
      ].filter(Boolean).join('，')
    : accessibilityLabel
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={spokenDate}
      onPress={() => onPress?.(date)}
      style={({ pressed }) => [styles.day, pressed && styles.pressed]}
    >
      <View style={[styles.dayTile, today && styles.today, selected && styles.selected]}>
        <AppText
          variant="bodySm"
          weight={selected || today ? '600' : '400'}
          tabular
          tone={state === 'disabled' ? 'muted' : 'default'}
          style={selected && styles.selectedText}
        >
          {date.day}
        </AppText>
        {marking?.marked ? <View style={[styles.dot, selected && styles.selectedDot]} /> : null}
      </View>
    </Pressable>
  )
}

export function CalendarScreen({ navigation }: any) {
  const { t, isChinese } = useAppTranslation()
  const styles = useStyles()
  const { colors, scheme, space } = useTheme()
  const insets = useSafeAreaInsets()
  const scrollHeader = useScrollHeader()
  const { day: todayKey, zone, dayKey } = useWorkDay()

  const { width } = useWindowDimensions()
  const [month, setMonth] = useState(todayKey.slice(0, 7))
  const [calendarKey, resetCalendar] = useState(0)
  const read = useScreenRead(navigation, readJobs, savedJobs, todayKey + zone)
  const { queue } = useOfflineQueue()
  const statusReviews = queue.filter(item => item.statusConflict).map(item => item.id).join(',')
  useRefreshAfterSync(queue.length, read, statusReviews)
  const jobs = useMemo(() => pendingJobs(read.data ?? [], queue), [read.data, queue])
  const loading = read.pending && !read.data && !jobs.length
  const loadError = read.failed
  const [selectedDate, setSelectedDate] = useState(todayKey)

  const lastDay = React.useRef(todayKey)
  useEffect(() => {
    const previous = lastDay.current
    lastDay.current = todayKey
    if (previous !== todayKey && selectedDate === previous && month === previous.slice(0, 7)) {
      setSelectedDate(todayKey)
      setMonth(todayKey.slice(0, 7))
    }
  }, [month, selectedDate, todayKey])

  const away = selectedDate !== todayKey || month !== todayKey.slice(0, 7)
  useEffect(() => {
    trackEvent('calendar_viewed')
  }, [])

  const markedDates = useMemo(() => {
    const marks = jobs.reduce(
      (acc: Record<string, { marked?: boolean; selected?: boolean; accessibilityLabel?: string }>, job) => {
        if (!job.scheduledAt) return acc
        const key = dayKey(job.scheduledAt, job.appointmentTimeZone)
        acc[key] = { marked: true, accessibilityLabel: t('calendar.scheduled') }
        return acc
      },
      {},
    )

    marks[selectedDate] = { ...marks[selectedDate], selected: true }
    return marks
  }, [jobs, selectedDate, t, dayKey])

  const stops = useMemo(() => dayStopNumbers(jobs, dayKey), [jobs, dayKey])
  const dayJobs = useMemo(
    () =>
      jobs
        .filter((j) => j.scheduledAt && dayKey(j.scheduledAt, j.appointmentTimeZone) === selectedDate)
        .sort(compareAppointments),
    [jobs, selectedDate, dayKey],
  )

  const header = (
    <NavHeader
      title={t('calendar.title')}
      leadingLabel={t('auth.back')}
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
      actionLabel={away ? t('jobs.today') : undefined}
      actionAccessibilityLabel={t('calendar.jump')}
      onActionPress={
        away
          ? () => {
              setSelectedDate(todayKey)
              setMonth(todayKey.slice(0, 7))
              resetCalendar((key) => key + 1)
            }
          : undefined
      }
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="chart" accessibilityLabel={t('calendar.loading')} />
          <SkeletonList rows={3} trailing={false} accessibilityLabel={t('calendar.loadingJobs')} />
        </View>
      </Screen>
    )
  }

  if (loadError && jobs.length === 0) {
    return (
      <Screen header={header}>
        <View style={styles.center}>
          <EmptyState
            icon="alert"
            title={t('calendar.failed')}
            message={t('read.retryMessage')}
            actionLabel={t('read.retry')}
            onActionPress={read.retry}
          />
        </View>
      </Screen>
    )
  }

  const dayHeading = isChinese
    ? format(parseISO(selectedDate), 'M月d日 EEEE', { locale: zhCN })
    : format(parseISO(selectedDate), 'EEEE d MMMM')

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow, { paddingBottom: insets.bottom + space.m }]}
      header={header}
      refreshControl={
        <RefreshControl refreshing={read.refreshing} onRefresh={read.onRefresh} tintColor={colors.accent} />
      }
    >
      {loadError ? (
        <Banner
          tone="warning"
          title={t('read.showing', { label: t('jobs.list') })}
          message={t('calendar.refresh')}
          onPress={read.retry}
        />
      ) : null}
      <Card
        tone="surface"
        padding="sm"
        style={[styles.calendarCard, width < 394 && (width < 360 ? styles.fullCalendar : styles.wideCalendar)]}
      >
        <Calendar
          key={scheme + calendarKey + colors.accent + zone + todayKey}
          dayComponent={CalendarDay}
          onMonthChange={(date) => setMonth(date.dateString.slice(0, 7))}
          customHeader={MonthHeader}
          current={selectedDate}
          markedDates={markedDates}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          theme={{
            weekVerticalMargin: 0,
            backgroundColor: colors.surface,
            calendarBackground: colors.surface,
          }}
        />
      </Card>

      <View style={styles.sectionLabel}>
        <AppText variant="navTitle" accessibilityRole="header">
          {selectedDate === todayKey ? t('jobs.today') + ' · ' + dayHeading : dayHeading}
        </AppText>
        {dayJobs.length > 0 ? (
          <AppText variant="label" tone="muted">
            {t('jobs.count', { count: dayJobs.length })}
          </AppText>
        ) : null}
      </View>

      {dayJobs.length === 0 ? (
        loadError ? null : (
          <EmptyState
            icon="calendar"
            title={t('calendar.empty')}
            message={t('calendar.emptyHint')}
            actionLabel={t('calendar.add')}
            onActionPress={() => navigation.navigate('Jobs', { screen: 'NewJob', initial: false, params: { selectedDay: selectedDate } })}
          />
        )
      ) : (
        dayJobs.map((job) => (
          <ScheduleCard
            agenda
            stop={stops.get(job.id)}
            key={job.id}
            job={job}
            unsynced={queue.some(item => (item.action === 'CREATE_JOB' && item.payload.id === job.id) ||
              (['UPDATE_STATUS', 'UPDATE_NOTES'].includes(item.action) && item.payload.jobId === job.id))}
            onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
          />
        ))
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  monthRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.space.xs, marginTop: t.space.xs },
  month: { flex: 1, minHeight: t.size.touch, justifyContent: 'center' },
  week: { flexDirection: 'row', marginTop: t.space.s, marginBottom: t.space.xs },
  weekday: { flex: 1 },
  skeletonWrap: {
    paddingTop: t.space.m,
    gap: t.space.ml,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: t.space.xxl,
  },
  content: {
    paddingTop: t.space.m,
  },
  narrow: { paddingHorizontal: t.space.m },
  calendarCard: { overflow: 'hidden', paddingHorizontal: 0, paddingVertical: t.space.s, borderWidth: 1 },
  wideCalendar: { marginHorizontal: -t.space.s },
  fullCalendar: { marginHorizontal: -t.space.sm },
  day: { width: '100%', minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  dayTile: {
    width: '94%',
    minHeight: 40,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.control,
  },
  today: { backgroundColor: t.colors.ctaTint, borderColor: t.colors.accentText, borderWidth: 1 },
  selected: { backgroundColor: t.colors.accent, borderWidth: 0 },
  selectedText: { color: t.colors.onAccent },
  dot: { position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: t.colors.accentText },
  selectedDot: { backgroundColor: t.colors.onAccent },
  pressed: { opacity: 0.7 },
  sectionLabel: {
    marginTop: t.space.m,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: t.space.xs,
    marginBottom: t.space.s,
  },
}))
