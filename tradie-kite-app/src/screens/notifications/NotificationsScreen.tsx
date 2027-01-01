import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, FlatList, Pressable, RefreshControl, useWindowDimensions, View } from 'react-native'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  Icon,
  NavHeader,
  Screen,
  SkeletonList,
  StatusText,
  type TextTone,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { format, isSameDay, isSameYear, startOfDay, subDays } from 'date-fns'
import { formatClock } from '../../utils/when'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useAppTranslation } from '../../i18n'
import type { InvoiceSummary } from '../invoices/InvoiceDetailScreen'
import { useAuthStore } from '../../store/auth.store'
import api from '../../services/apiService'
import { RequestButtons, useRequestDecisions } from '../../components/jobs/RequestActions'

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
type NotificationTarget = { kind: 'job'; jobId: string } | { kind: 'documents' } | { kind: 'invoice'; invoiceId: string } | null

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

export function notificationTarget(item: {
  type: string
  data?: Record<string, unknown> | null
}): NotificationTarget {
  const data = item.data ?? undefined
  if (item.type === 'PAYMENT_RECEIVED') {
    const invoiceId = idFrom(data, 'invoiceId')
    return invoiceId && /^[a-zA-Z0-9_-]{1,100}$/.test(invoiceId) ? { kind: 'invoice', invoiceId } : null
  }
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
  const [focused, setFocused] = useState(false)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.inlineAction,
        flush && styles.flush,
        focused && styles.focus,
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="bodySm" weight="500" tone={tone}>
        {label}
      </AppText>
    </Pressable>
  )
}

type DayHeading = { id: string; day: number; unread: number }
type InboxRow = DayHeading | Notification
const PAGE_SIZE = 30

function groupByDay(notifications: Notification[]) {
  const days = new Map<number, { heading: DayHeading; items: Notification[] }>()
  for (const item of notifications) {
    const date = new Date(item.createdAt)
    // Keep missing timestamps together after all dated groups.
    const day = item.createdAt && Number.isFinite(date.getTime()) ? startOfDay(date).getTime() : -Infinity
    let group = days.get(day)
    if (!group) {
      group = { heading: { id: 'day-' + day, day, unread: 0 }, items: [] }
      days.set(day, group)
    }
    group.items.push(item)
    if (!item.isRead) group.heading.unread++
  }
  // A busy day can span many screens. Virtualize individual messages, not whole days.
  return [...days.values()]
    .sort((a, b) => b.heading.day - a.heading.day)
    .flatMap<InboxRow>(({ heading, items }) => [heading, ...items])
}

function dayLabel(day: number, now: Date) {
  if (!Number.isFinite(day)) return 'Earlier'
  if (isSameDay(day, now)) return 'Today'
  if (isSameDay(day, subDays(now, 1))) return 'Yesterday'
  return format(day, isSameYear(day, now) ? 'EEE, d MMM' : 'EEE, d MMM yyyy')
}

const NotificationRow = React.memo(function NotificationRow({
  item, divider, narrow, lineHeight, openItem, renderActions,
}: {
  item: Notification
  divider: boolean
  narrow: boolean
  lineHeight: number
  openItem: (item: Notification) => void
  renderActions: (item: Notification, context: string) => React.ReactNode
}) {
  const styles = useStyles()
  const [focused, setFocused] = useState(false)
  const { colors } = useTheme()
  const date = new Date(item.createdAt)
  const time = item.createdAt && Number.isFinite(date.getTime()) ? formatClock(date) : ''
  const { t } = useAppTranslation()
  const stackTime = narrow || item.title.length > 36
  const timestamp = time ? `${format(date, 'd MMM yyyy')}, ${time}` : ''
  const noLink = item.type === 'PAYMENT_RECEIVED' && !notificationTarget(item) && !item.data?.orgId
  const spoken = [item.isRead ? 'Read' : 'Unread', item.title, item.body, timestamp]
    .filter(Boolean)
    .join('. ')
  const actions = renderActions(
    item,
    [item.title, item.type === 'CALL_JOB_CREATED' ? item.body : timestamp].filter(Boolean).join(', '),
  )
  const interactive = !!actions || !item.isRead
  const hint = item.type === 'PAYMENT_RECEIVED' && actions ? t('fieldDay.viewInvoice') : actions
    ? notificationTarget(item)?.kind === 'job'
      ? 'Opens the job'
      : 'Opens documents'
    : 'Marks notification as read'
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        accessible
        focusable={interactive}
        accessibilityRole={interactive ? 'button' : 'text'}
        accessibilityLabel={spoken}
        accessibilityHint={noLink
          ? [t('fieldDay.noInvoice'), interactive && hint].filter(Boolean).join(' ')
          : interactive ? hint : undefined}
        onPress={interactive ? () => openItem(item) : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          styles.body,
          interactive && focused && styles.focus,
          interactive && pressed && styles.pressed,
        ]}
      >
        <View
          style={[styles.gutter, { minHeight: lineHeight }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name={item.type === 'PAYMENT_RECEIVED' ? 'receipt' : notificationTarget(item)?.kind === 'job' ? 'briefcase' : 'bell'} size={19} color={colors.accentText} />
          {!item.isRead ? <View style={styles.dot} /> : null}
        </View>
        <View style={styles.copy}>
          <View style={stackTime ? styles.stacked : styles.titleLine}>
            <AppText
              variant="body"
              weight={item.isRead ? '500' : '600'}
              style={!stackTime && styles.title}
            >
              {item.title}
            </AppText>
            {time ? (
              <AppText variant="caption" tone="muted" tabular style={!stackTime && styles.time}>
                {time}
              </AppText>
            ) : null}
          </View>
          {item.body ? (
            <AppText variant="label" tone="muted">
              {item.body}
            </AppText>
          ) : null}
          {noLink ? (
            <AppText variant="caption" tone="muted">{t('fieldDay.noInvoice')}</AppText>
          ) : null}
        </View>
      </Pressable>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  )
})

export function NotificationsScreen({ navigation }: any) {
  const profile = useAuthStore((s) => s.profileContext?.activeProfile)
  const account = useAuthStore(s => s.tradieId)
  return <Inbox key={JSON.stringify([account, profile?.orgId, profile?.id, profile?.role])}
    navigation={navigation} orgId={profile?.orgId} />
}

function Inbox({ navigation, orgId }: { navigation: any; orgId?: string }) {
  const { width, fontScale } = useWindowDimensions()
  const narrow = width < 360 || fontScale > 1.15
  const request = useRef<{ readChanged: boolean } | null>(null)
  const page = useRef({ offset: 0, more: false })
  const { t } = useAppTranslation()
  const { isConnected } = useNetworkState()
  const opening = useRef<symbol | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const acceptingRef = useRef(false)
  const patching = useRef(new Set<string>())
  const [readError, setReadError] = useState(false)
  const styles = useStyles()
  const { colors, type } = useTheme()
  const [{ notifications, unreadCount }, setInbox] = useState({ notifications: [] as Notification[], unreadCount: 0 })
  const [pageError, setPageError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accepting, setAccepting] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set())
  const [markingAll, setMarkingAll] = useState(false)
  const scrollHeader = useScrollHeader()

  const fetchNotifications = useCallback(async (append = false) => {
    if (append && (request.current || !page.current.more)) return
    // A return from an older message should keep that message in the list.
    const offset = append ? page.current.offset : 0
    const limit = append ? PAGE_SIZE : Math.max(PAGE_SIZE, page.current.offset)
    const current = { readChanged: false }
    request.current = current
    try {
      // A read acknowledgement during this GET can make both the rows and the total stale.
      let data: { notifications: Notification[]; unreadCount?: number }
      do {
        current.readChanged = false
        const res = await api.get('/notifications', { params: { limit, offset } })
        if (current !== request.current) return
        data = res.data
      } while (current.readChanged)
      if (!Array.isArray(data?.notifications)) throw new Error('Could not load notifications.')
      const incoming = data.notifications.map(item => {
        const payload = item.data
        if (item.type === 'PAYMENT_RECEIVED' && payload?.orgId && payload.orgId !== orgId) {
          return { ...item, title: t('fieldDay.unavailable'), body: t('fieldDay.denied'), data: { orgId: payload.orgId } }
        }
        if (payload?.kind !== 'PUBLIC_REQUEST' || (orgId && orgId === payload.orgId)) return item
        return { ...item, body: 'Switch to your personal profile to review this request.', data: null }
      })
      page.current = { offset: offset + incoming.length, more: incoming.length === limit }
      setError(null)
      setPageError(false)
      setInbox(prev => {
        // A new alert arriving between offsets can repeat the last row of the previous page.
        const items = new Map((append ? prev.notifications : []).map(item => [item.id, item]))
        for (const item of incoming) items.set(item.id, item)
        const merged = Array.from(items.values())
        return { notifications: merged, unreadCount: data.unreadCount ?? merged.filter(item => !item.isRead).length }
      })
    } catch (err: any) {
      if (current !== request.current) return
      if (append) setPageError(true)
      else setError(err?.message || err?.response?.data?.error?.message || 'Failed to load notifications.')
    } finally {
      if (current === request.current) {
        request.current = null
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [orgId, t])

  useEffect(() => {
    // iOS can emit focus immediately after the already focused screen mounts.
    let focused = navigation.isFocused?.() ?? false
    if (focused || !navigation.isFocused) fetchNotifications()
    const onFocus = navigation.addListener?.('focus', () => {
      if (focused) return
      focused = true
      return fetchNotifications()
    })
    const onBlur = navigation.addListener?.('blur', () => {
      focused = false
      opening.current = null
      setOpeningId(null)
    })
    return () => {
      request.current = null
      opening.current = null
      onFocus?.()
      onBlur?.()
    }
  }, [fetchNotifications, navigation])

  const markRead = useCallback(async (id: string) => {
    if (patching.current.has(id) || patching.current.has('all')) return
    patching.current.add(id)
    setReadError(false)
    try {
      await api.patch(`/notifications/${id}/read`)
      if (request.current) request.current.readChanged = true
      setInbox(prev => {
        if (!prev.notifications.some(n => n.id === id && !n.isRead)) return prev
        return {
          notifications: prev.notifications.map(n => n.id === id ? { ...n, isRead: true } : n),
          unreadCount: Math.max(0, prev.unreadCount - 1),
        }
      })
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
      if (request.current) request.current.readChanged = true
      setInbox(prev => ({
        notifications: prev.notifications.map(n => n.isRead ? n : { ...n, isRead: true }),
        unreadCount: 0,
      }))
    } catch {
      setReadError(true)
    } finally {
      patching.current.delete('all')
      setMarkingAll(false)
    }
  }, [])

  const openInvoice = useCallback(async (invoiceId: string) => {
    if (opening.current) return
    const unavailable = (message: string) => Alert.alert(t('fieldDay.unavailable'), message)
    if (!isConnected) return unavailable(t('fieldDay.offline'))
    const auth = useAuthStore.getState?.()
    const profile = auth?.profileContext?.activeProfile
    if (!auth?.tradieId || !profile || !orgId || profile.orgId !== orgId || !auth.profileContextCurrent) {
      return unavailable(t('fieldDay.denied'))
    }
    const attempt = Symbol()
    const current = () => {
      const state = useAuthStore.getState()
      const active = state.profileContext?.activeProfile
      return opening.current === attempt && navigation.isFocused?.() !== false &&
        state.profileContextCurrent && state.tradieId === auth.tradieId && active?.id === profile.id &&
        active.orgId === orgId && active.role === profile.role
    }
    opening.current = attempt
    setOpeningId(invoiceId)
    try {
      const response = await api.get<unknown, { success: boolean; data?: InvoiceSummary }>(
        '/invoices/' + invoiceId, { headers: { 'X-Expected-Profile-Id': profile.id } },
      )
      if (!current()) return
      const invoice = response.data
      if (!response.success || invoice?.id !== invoiceId || typeof invoice.invoiceNumber !== 'string' ||
          !Number.isSafeInteger(invoice.totalCents) || invoice.status !== 'PAID') {
        return unavailable(t('fieldDay.denied'))
      }
      navigation.navigate('InvoiceDetail', { invoice })
    } catch (failure: any) {
      if (current()) unavailable(t([401, 403, 404].includes(failure?.status) ? 'fieldDay.denied' : 'fieldDay.failed'))
    } finally {
      if (opening.current === attempt) {
        opening.current = null
        setOpeningId(null)
      }
    }
  }, [isConnected, navigation, orgId, t])

  const openTarget = useCallback(
    (target: NotificationTarget) => {
      if (!target) return
      if (target.kind === 'invoice') return openInvoice(target.invoiceId)
      if (target.kind === 'job') {
        navigation.navigate('JobDetail', { jobId: target.jobId })
      } else {
        navigation.navigate('Profile', { screen: 'Documents', initial: false })
      }
    },
    [navigation, openInvoice],
  )

  const openItem = useCallback(
    (item: Notification) => {
      if (!item.isRead) markRead(item.id)
      return openTarget(notificationTarget(item))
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

  const { pending, respond } = useRequestDecisions(fetchNotifications)
  const renderActions = useCallback((item: Notification, context: string) => {
    const target = notificationTarget(item)
    if (!target) return undefined
    if (target.kind === 'invoice') {
      const label = t(openingId === target.invoiceId ? 'fieldDay.opening' : 'fieldDay.viewInvoice')
      return <InlineAction label={label} accessibilityLabel={[label, context].join(', ')}
        flush tone="accent" onPress={() => openItem(item)} />
    }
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
            <RequestButtons
              contextLabel={context}
              jobId={target.jobId}
              pending={pending.get(target.jobId)}
              respond={respond}
            />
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
  }, [acceptJob, accepted, accepting, openItem, pending, respond, styles, openingId, t])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchNotifications()
  }, [fetchNotifications])

  const rows = useMemo(() => groupByDay(notifications), [notifications])
  const lineHeight = type.body.lineHeight * fontScale
  const renderRow = useCallback(({ item, index }: { item: InboxRow; index: number }) => {
    if ('day' in item) {
      const { day, unread } = item
      const label = dayLabel(day, new Date())
      return (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={unread ? `${label}, ${unread} unread` : label}
          style={[styles.heading, index > 0 && styles.nextDay]}
        >
          <AppText variant="label" tone="muted" weight="600">
            {label}
          </AppText>
          {unread > 0 ? (
            <AppText variant="caption" tone="accent" weight="600">
              {unread} unread
            </AppText>
          ) : null}
        </View>
      )
    }

    return (
      <NotificationRow
        item={item}
        divider={index > 0 && !('day' in rows[index - 1])}
        narrow={narrow}
        lineHeight={lineHeight}
        openItem={openItem}
        renderActions={renderActions}
      />
    )
  }, [rows, styles, narrow, lineHeight, openItem, renderActions])

  const header = (
    <NavHeader
      title="Notifications"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
      actionLabel={unreadCount > 0 ? 'Mark all read' : undefined}
      actionDisabled={markingAll}
      actionLoading={markingAll}
      onActionPress={markAllRead}
    />
  )

  if (loading) {
    return (
      <Screen scroll={false} header={header}>
        <SkeletonList
          rows={5}
          trailing={false}
          accessibilityLabel="Loading notifications"
          style={styles.skeleton}
        />
      </Screen>
    )
  }

  const warnings = readError || error ? (
    <View style={styles.warnings}>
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
    </View>
  ) : null

  return (
    <Screen header={header} padded={false}>
      <FlatList
        data={rows}
        keyExtractor={item => item.id}
        renderItem={renderRow}
        windowSize={7}
        contentContainerStyle={[styles.content, width < 360 && styles.narrow]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        onEndReached={pageError || error ? undefined : () => fetchNotifications(true)}
        onEndReachedThreshold={0.5}
        ListFooterComponent={pageError ? (
          <Banner
            tone="danger"
            title="Couldn’t load older notifications."
            message="Tap to retry"
            onPress={() => fetchNotifications(true)}
          />
        ) : null}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
        ListHeaderComponent={warnings}
        ListEmptyComponent={!error ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="bell"
              title="You're all caught up"
              message="Job updates, payments, and reminders show up here."
            />
          </View>
        ) : null}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  skeleton: {
    marginTop: t.space.m,
  },
  content: { paddingHorizontal: t.size.screenPadding, paddingVertical: t.space.m },
  warnings: { gap: t.space.ml, paddingBottom: t.space.ml },
  nextDay: { paddingTop: t.space.ml },
  narrow: { paddingHorizontal: t.space.m },
  emptyWrap: { paddingTop: t.space.xxl },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: t.space.s,
    paddingBottom: t.space.xs,
  },
  row: { borderRadius: t.radius.card, padding: t.space.sm, borderColor: t.colors.hairline, borderWidth: 1, backgroundColor: t.colors.surface },
  body: { flexDirection: 'row', minHeight: 48 },
  focus: { outlineWidth: 2, outlineColor: t.colors.text, outlineOffset: 2 },
  gutter: { width: 36, height: 36, marginRight: t.space.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.ctaTint, borderRadius: t.radius.control },
  dot: { position: 'absolute', top: 0, right: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: t.colors.accentText },
  copy: { flex: 1, gap: t.space.xs },
  titleLine: { flexDirection: 'row', gap: t.space.sm },
  stacked: { gap: t.space.xs },
  title: { flex: 1 },
  time: { marginTop: 3 },
  divider: { marginTop: t.space.sm },
  actions: {
    marginLeft: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: t.space.s,
  },
  pressed: { opacity: 0.72 },
  inlineAction: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: t.space.sm },
  flush: { paddingHorizontal: 0 },
  requestActions: { flex: 1, alignItems: 'flex-start' },
  accepted: { minHeight: 48, paddingHorizontal: t.space.sm },
  acceptBtn: { minHeight: 48 },
}))
