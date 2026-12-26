import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Pressable, RefreshControl, useWindowDimensions, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  StatusDot,
  NavHeader,
  Screen,
  SkeletonList,
  StatusText,
  type TextTone,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { useAuthStore } from '../../store/auth.store'
import api from '../../services/apiService'
import { RequestActions } from '../../components/jobs/RequestActions'

interface Notification {
  id: string
  type: string
  title: string
  body: string
  isRead: boolean
  createdAt: string
  data?: Record<string, unknown> | null
}

/** What a notification points at, from the ids Core puts in `data` (NotificationService.notifyTradie). */
type NotificationTarget = { kind: 'job'; jobId: string } | { kind: 'documents' } | null

const DOCUMENT_TYPES = new Set(['DOC_EXPIRING', 'DOC_EXPIRED'])
/** Job requests: Core creates a DRAFT job from a call and asks the tradie to confirm it. */
const JOB_REQUEST_TYPES = new Set(['CALL_JOB_CREATED'])
const JOB_TYPES = new Set(['CALL_JOB_CREATED', 'JOB_ASSIGNED', 'JOB_REMINDER'])

function idFrom(data: Record<string, unknown> | undefined, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = data?.[key]
    if (typeof value === 'string' && value) return value
  }
  return null
}

export function notificationTarget(item: { type: string; data?: Record<string, unknown> | null }): NotificationTarget {
  const data = item.data ?? undefined
  if (DOCUMENT_TYPES.has(item.type)) return { kind: 'documents' }
  const jobId = idFrom(data, 'jobId', 'job_id')
  if (jobId && JOB_TYPES.has(item.type)) return { kind: 'job', jobId }
  return null
}

function InlineAction({
  label,
  accessibilityLabel,
  tone = 'default',
  flush,
  onPress,
}: {
  label: string
  accessibilityLabel?: string
  tone?: TextTone
  /** First action in the row: lines up with the body text (board "Renew now") */
  flush?: boolean
  onPress: () => void
}) {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.inlineAction, flush && styles.flush, pressed && styles.pressed]}
    >
      <AppText variant="bodySm" weight="500" tone={tone}>
        {label}
      </AppText>
    </Pressable>
  )
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function formatNotificationTime(dateStr: string, now: Date): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  const diffMin = Math.floor((now.getTime() - date.getTime()) / 60000)
  if (isSameCalendarDay(date, now)) {
    if (diffMin < 1) return 'Just now'
    if (diffMin < 60) return `${diffMin} min`
    return date.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true })
  }
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (24 * 60 * 60 * 1000))
  if (diffDays < 7) {
    return date.toLocaleDateString('en-AU', { weekday: 'short' })
  }
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

export function NotificationsScreen({ navigation }: any) {
  const profile = useAuthStore((s) => s.profileContext?.activeProfile)
  return <Inbox key={profile?.id} navigation={navigation} orgId={profile?.orgId} />
}

function Inbox({ navigation, orgId }: { navigation: any; orgId?: string }) {
  const { width, fontScale } = useWindowDimensions()
  const narrow = width / fontScale < 350
  const request = useRef(0)
  const acceptingRef = useRef(false)
  const patching = useRef(new Set<string>())
  const [readError, setReadError] = useState(false)
  const styles = useStyles()
  const { colors } = useTheme()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accepting, setAccepting] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set())
  const [markingAll, setMarkingAll] = useState(false)
  const scrollHeader = useScrollHeader()

  const fetchNotifications = useCallback(async () => {
    const current = ++request.current
    try {
      const res = await api.get('/notifications')
      if (current !== request.current) return
      if (!Array.isArray(res.data?.notifications)) throw new Error('Could not load notifications.')
      setError(null)
      setNotifications(
        res.data.notifications.map((item: Notification) => {
          const data = item.data
          if (data?.kind !== 'PUBLIC_REQUEST' || (orgId && orgId === data.orgId)) return item
          return { ...item, body: 'Switch to your personal profile to review this request.', data: null }
        }),
      )
    } catch (err: any) {
      if (current !== request.current) return
      setError(err?.message || err?.response?.data?.error?.message || 'Failed to load notifications.')
    } finally {
      if (current === request.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [orgId])

  useEffect(() => {
    fetchNotifications()
    return navigation.addListener?.('focus', fetchNotifications)
  }, [fetchNotifications, navigation])

  const markRead = useCallback(async (id: string) => {
    if (patching.current.has(id) || patching.current.has('all')) return
    patching.current.add(id)
    setReadError(false)
    try {
      await api.patch(`/notifications/${id}/read`)
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)))
    } catch {
      setReadError(true)
    } finally {
      patching.current.delete(id)
    }
  }, [])

  const markAllRead = useCallback(async () => {
    if (patching.current.has('all')) return
    patching.current.add('all')
    setReadError(false)
    setMarkingAll(true)
    try {
      await api.patch('/notifications/read-all')
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    } catch {
      setReadError(true)
    } finally {
      patching.current.delete('all')
      setMarkingAll(false)
    }
  }, [])

  const openTarget = useCallback(
    (target: NotificationTarget) => {
      if (!target) return
      if (target.kind === 'job') {
        navigation.navigate('Jobs', { screen: 'JobDetail', initial: false, params: { jobId: target.jobId } })
      } else {
        navigation.navigate('Profile', { screen: 'Documents', initial: false })
      }
    },
    [navigation],
  )

  const openItem = useCallback(
    (item: Notification) => {
      if (!item.isRead) markRead(item.id)
      openTarget(notificationTarget(item))
    },
    [markRead, openTarget],
  )

  /** Confirms the DRAFT job Core made from a call (PATCH /jobs/:id/status → UPCOMING). */
  const acceptJob = useCallback(
    async (item: Notification, jobId: string) => {
      if (acceptingRef.current) return
      acceptingRef.current = true
      setAccepting(item.id)
      try {
        const res = (await api.patch(`/jobs/${jobId}/status`, { status: 'UPCOMING' })) as any
        if (res?.success === false) throw new Error(res?.error?.message || 'The job could not be accepted.')
        setAccepted((prev) => new Set(prev).add(item.id))
        if (!item.isRead) markRead(item.id)
      } catch (err: any) {
        Alert.alert(
          'Could not accept job',
          err?.code === 'INVALID_JOB_TRANSITION'
            ? 'This job is no longer waiting to be accepted. Open it to see where it is up to.'
            : err?.message || 'Please try again.',
        )
      } finally {
        acceptingRef.current = false
        setAccepting(null)
      }
    },
    [markRead],
  )

  const renderActions = (item: Notification, context: string) => {
    const target = notificationTarget(item)
    if (!target) return undefined
    if (target.kind === 'documents') {
      return (
        <InlineAction
          label="Renew now"
          accessibilityLabel={`Renew now, ${context}`}
          tone="warning"
          flush
          onPress={() => openItem(item)}
        />
      )
    }
    if (item.data?.kind === 'PUBLIC_REQUEST') {
      const decision = item.data.decision
      return (
        <View style={styles.requestActions}>
          <InlineAction
            label="View details"
            accessibilityLabel={`View details, ${context}`}
            flush
            onPress={() => openItem(item)}
          />
          {decision === 'PENDING' ? (
            <RequestActions contextLabel={context} jobId={target.jobId} onRefresh={fetchNotifications} />
          ) : decision === 'ACCEPTED' || decision === 'DECLINED' ? (
            <StatusText
              label={decision === 'ACCEPTED' ? 'Accepted' : 'Declined'}
              tone={decision === 'ACCEPTED' ? 'positive' : 'neutral'}
              emphasis="quiet"
            />
          ) : null}
        </View>
      )
    }
    const canAccept = JOB_REQUEST_TYPES.has(item.type)
    return (
      <>
        {canAccept && accepted.has(item.id) ? (
          <StatusText label="Accepted" tone="positive" emphasis="quiet" style={styles.accepted} />
        ) : canAccept ? (
          <Button
            label="Accept"
            accessibilityLabel={`Accept job, ${context}`}
            disabled={!!accepting}
            wrapLabel
            style={styles.acceptBtn}
            size="sm"
            fullWidth={false}
            loading={accepting === item.id}
            onPress={() => acceptJob(item, target.jobId)}
          />
        ) : null}
        <InlineAction
          label="View details"
          accessibilityLabel={`View details, ${context}`}
          flush={!canAccept}
          onPress={() => openItem(item)}
        />
      </>
    )
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchNotifications()
  }, [fetchNotifications])

  const unreadCount = notifications.filter((n) => !n.isRead).length

  const { todayItems, earlierItems } = useMemo(() => {
    const now = new Date()
    const today: Notification[] = []
    const earlier: Notification[] = []
    for (const item of notifications) {
      const created = new Date(item.createdAt)
      if (!Number.isNaN(created.getTime()) && isSameCalendarDay(created, now)) {
        today.push(item)
      } else {
        earlier.push(item)
      }
    }
    return { todayItems: today, earlierItems: earlier }
  }, [notifications])

  const header = (
    <NavHeader
      title="Notifications"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
      actionLabel={!narrow && unreadCount > 0 ? 'Mark all read' : undefined}
      actionDisabled={markingAll}
      actionLoading={markingAll}
      onActionPress={markAllRead}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <SkeletonList rows={5} trailing={false} accessibilityLabel="Loading notifications" style={styles.skeleton} />
      </Screen>
    )
  }

  const now = new Date()

  const renderSection = (label: string, items: Notification[]) => {
    if (!items.length) return null
    return (
      <View style={styles.section}>
        <AppText variant="headline" accessibilityRole="header">
          {label}
        </AppText>
        <View style={styles.list}>
          {items.map((item, index) => {
            const time = formatNotificationTime(item.createdAt, now)
            const spoken = [!item.isRead ? 'Unread' : null, item.title, item.body, time].filter(Boolean).join('. ')
            const actions = renderActions(
              item,
              [item.title, item.type === 'CALL_JOB_CREATED' ? item.body : time].filter(Boolean).join(', '),
            )
            const interactive = !!actions || !item.isRead
            const body = (
              <>
                <View style={styles.line}>
                  {!item.isRead && (
                    <View style={styles.line}>
                      <StatusDot tone="positive" />
                      <AppText variant="caption" tone="accent" weight="600">
                        Unread
                      </AppText>
                    </View>
                  )}
                  <AppText variant="caption" tone="muted">
                    {time}
                  </AppText>
                </View>
                <AppText variant="navTitle" weight={item.isRead ? '500' : '600'}>
                  {item.title}
                </AppText>
                <AppText variant="label" tone="muted">
                  {item.body}
                </AppText>
              </>
            )
            return (
              <View key={item.id} style={[styles.row, index > 0 && styles.divider]}>
                {interactive ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={spoken}
                    accessibilityHint={
                      actions
                        ? notificationTarget(item)?.kind === 'job'
                          ? 'Opens the job'
                          : 'Opens documents'
                        : 'Marks notification as read'
                    }
                    onPress={() => openItem(item)}
                    style={({ pressed }) => [styles.body, pressed && styles.pressed]}
                  >
                    {body}
                  </Pressable>
                ) : (
                  <View accessible accessibilityLabel={spoken} style={styles.body}>
                    {body}
                  </View>
                )}
                {actions && <View style={styles.actions}>{actions}</View>}
              </View>
            )
          })}
        </View>
      </View>
    )
  }

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      header={header}
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      {readError && (
        <AppText accessibilityRole="alert" tone="danger">
          Couldn’t mark as read. Please try again.
        </AppText>
      )}
      {error ? (
        <Banner
          tone="danger"
          title={notifications.length ? 'Showing saved notifications. They may be out of date.' : error}
          message="Tap to retry"
          onPress={refreshing ? undefined : onRefresh}
        />
      ) : null}
      {narrow && unreadCount > 0 && (
        <Button variant="text" wrapLabel label="Mark all read" loading={markingAll} onPress={markAllRead} />
      )}
      {!error && notifications.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="bell"
            title="You're all caught up"
            message="Job updates, payments, and reminders show up here."
          />
        </View>
      ) : (
        <>
          {renderSection('Today', todayItems)}
          {renderSection('Earlier', earlierItems)}
        </>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  skeleton: {
    marginTop: t.space.m,
  },
  content: { paddingVertical: t.space.m, gap: t.space.ml },
  narrow: { paddingHorizontal: t.space.m },
  emptyWrap: { paddingTop: t.space.xxl },
  section: { gap: t.space.s },
  list: { backgroundColor: t.colors.surface, borderRadius: t.radius.card, paddingHorizontal: t.space.m },
  row: { paddingVertical: t.space.sm },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  body: { minHeight: 48, gap: t.space.xs },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.s, marginTop: t.space.xs },
  pressed: { opacity: 0.72 },
  inlineAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: t.space.sm },
  flush: { paddingHorizontal: 0 },
  requestActions: { flex: 1, alignItems: 'flex-start' },
  accepted: { minHeight: 48, paddingHorizontal: t.space.sm },
  acceptBtn: { minHeight: 48 },
}))
