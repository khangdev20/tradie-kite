import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Calendar, type DateData } from 'react-native-calendars'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  Card,
  EmptyState,
  Icon,
  NavHeader,
  Screen,
  SkeletonCard,
  SkeletonList,
  Banner,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import api from '../../services/apiService'
import { trackEvent } from '../../services/analytics'
import { ScheduleCard } from '../../components/jobs/ScheduleCard'
import { validJob, type ListedJob } from '../../services/jobListRead'

interface DayProps {
  date?: DateData
  marking?: { selected?: boolean; marked?: boolean }
  onPress?: (date: DateData) => void
  accessibilityLabel?: string
  state?: string
}

function CalendarDay({ date, marking, onPress, accessibilityLabel, state }: DayProps) {
  const styles = useStyles()
  if (!date) return null
  const selected = !!marking?.selected
  const today = date.dateString === format(new Date(), 'yyyy-MM-dd')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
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
  const styles = useStyles()
  const { colors, scheme, space } = useTheme()
  const insets = useSafeAreaInsets()
  const scrollHeader = useScrollHeader()
  const todayKey = format(new Date(), 'yyyy-MM-dd')

  const { width } = useWindowDimensions()
  const [month, setMonth] = useState(todayKey.slice(0, 7))
  const [calendarKey, resetCalendar] = useState(0)
  const [jobs, setJobs] = useState<ListedJob[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [selectedDate, setSelectedDate] = useState(todayKey)

  const away = selectedDate !== todayKey || month !== todayKey.slice(0, 7)
  const loadJobs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    try {
      const res = (await api.get('/jobs')) as any
      const rows = res?.data?.jobs ?? res?.data
      if (res?.success === false || !Array.isArray(rows) || !rows.every(validJob)) throw new Error('Invalid jobs')
      setJobs(rows)
      setLoadError(false)
    } catch {
      setLoadError(true)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    loadJobs(false)
    trackEvent('calendar_viewed')
  }, [loadJobs])

  const markedDates = useMemo(() => {
    const marks = jobs.reduce(
      (acc: Record<string, { marked?: boolean; selected?: boolean; accessibilityLabel?: string }>, job) => {
        if (!job.scheduledAt) return acc
        const key = format(new Date(job.scheduledAt), 'yyyy-MM-dd')
        acc[key] = { marked: true, accessibilityLabel: 'Jobs scheduled' }
        return acc
      },
      {},
    )

    marks[selectedDate] = { ...marks[selectedDate], selected: true }
    return marks
  }, [jobs, selectedDate])

  const dayJobs = useMemo(
    () =>
      jobs
        .filter((j) => j.scheduledAt && format(new Date(j.scheduledAt), 'yyyy-MM-dd') === selectedDate)
        .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime()),
    [jobs, selectedDate],
  )

  const header = (
    <NavHeader
      title="Schedule"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
      actionLabel={away ? 'Today' : undefined}
      actionAccessibilityLabel="Jump to today"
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
          <SkeletonCard variant="chart" accessibilityLabel="Loading calendar" />
          <SkeletonList rows={3} trailing={false} accessibilityLabel="Loading scheduled jobs" />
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
            title="Couldn’t load schedule"
            message="Check your connection and try again."
            actionLabel="Try again"
            onActionPress={() => {
              setLoading(true)
              loadJobs(false)
            }}
          />
        </View>
      </Screen>
    )
  }

  const dayHeading = format(parseISO(selectedDate), 'EEEE d MMMM')

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow, { paddingBottom: insets.bottom + space.m }]}
      header={header}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadJobs(true)} tintColor={colors.accent} />
      }
    >
      {loadError ? (
        <Banner
          tone="warning"
          title="Showing saved jobs"
          message="Couldn’t refresh the schedule. Tap to try again."
          onPress={() => loadJobs(true)}
        />
      ) : null}
      <Card
        tone="surface"
        padding="sm"
        style={[styles.calendarCard, width < 394 && (width < 360 ? styles.fullCalendar : styles.wideCalendar)]}
      >
        <Calendar
          key={scheme + calendarKey + colors.accent}
          dayComponent={CalendarDay}
          onMonthChange={(date) => setMonth(date.dateString.slice(0, 7))}
          renderArrow={(direction) => (
            <Icon name={direction === 'left' ? 'chevronLeft' : 'chevronRight'} size={20} color={colors.accentText} />
          )}
          current={selectedDate}
          markedDates={markedDates}
          onDayPress={(day) => setSelectedDate(day.dateString)}
          theme={{
            weekVerticalMargin: 0,
            textMonthFontWeight: '600',
            backgroundColor: colors.surface,
            calendarBackground: colors.surface,
            textSectionTitleColor: colors.textMuted,
            monthTextColor: colors.text,
            arrowColor: colors.accentText,
          }}
        />
      </Card>

      <View style={styles.sectionLabel}>
        <AppText variant="navTitle" accessibilityRole="header">
          {selectedDate === todayKey ? 'Today · ' + dayHeading : dayHeading}
        </AppText>
        {dayJobs.length > 0 ? (
          <AppText variant="label" tone="muted">
            {dayJobs.length + (dayJobs.length === 1 ? ' job' : ' jobs')}
          </AppText>
        ) : null}
      </View>

      {dayJobs.length === 0 ? (
        loadError ? null : (
          <EmptyState
            icon="calendar"
            title="No jobs scheduled"
            message="Tap another date or add a new job for this day."
            actionLabel="Add job"
            onActionPress={() => navigation.navigate('Jobs', { screen: 'NewJob', initial: false })}
          />
        )
      ) : (
        <View style={styles.cardStack}>
          {dayJobs.map((job) => (
            <ScheduleCard
              key={job.id}
              job={job}
              onPress={() =>
                navigation.navigate('Jobs', {
                  screen: 'JobDetail',
                  initial: false,
                  params: { jobId: job.id },
                })
              }
            />
          ))}
        </View>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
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
  calendarCard: { overflow: 'hidden', paddingHorizontal: 0, paddingVertical: t.space.s, borderWidth: 0 },
  wideCalendar: { marginHorizontal: -t.space.sm },
  fullCalendar: { marginHorizontal: -t.space.m },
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
  cardStack: { gap: t.space.sm },
}))
