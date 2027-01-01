import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import { format } from 'date-fns'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  Icon,
  ListRow,
  NavHeader,
  Screen,
  SectionLabel,
  SegmentedControl,
  SkeletonCard,
  SkeletonList,
  SkeletonStatStrip,
  StatStrip,
  makeStyles,
  useScrollHeader,
  useTheme,
  type StatusTone,
} from '@tradiemate/ui-native'
import { MoneyTotal } from '../../components/shared/MoneyTotal'
import api from '../../services/apiService'
import { readInvoices } from '../../services/invoiceListRead'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useWorkDay } from '../../hooks/useWorkDay'
import { formatAEST } from '../../utils/dates'
import { formatAUD } from '../../utils/gst'
import { invoiceStatusDisplay, type InvoiceSummary } from '../invoices/InvoiceDetailScreen'
import { invoiceDate } from '../invoices/invoiceDateLine'
import { invoiceDisplayAmount } from '../invoices/invoiceBalance'
import { EarningsChart } from './EarningsChart'
import type { EarningsPeriod as Period, EarningsPoint } from './earningsSeries'

interface EarningsData {
  period: Period
  totalEarned: number
  netEarned?: number
  gstCollected?: number
  jobsCount: number
  avgJobValue: number
  pendingPayout: number
  chartData: EarningsPoint[]
  sydneyDay: string
}

interface PayoutItem {
  id: string
  amountCents: number
  currency?: string
  status: string
  createdAt: string
  expectedArrivalAt?: string | null
  paidAt?: string | null
}

const PERIOD_OPTIONS: Array<{ value: Period; label: string }> = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

const HERO_LABELS: Record<Period, string> = {
  week: 'Earned this week, incl. GST',
  month: 'Earned this month, incl. GST',
  year: 'Earned this year, incl. GST',
}

const PAYOUT_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  processing: { label: 'Processing', tone: 'warning' },
  paid: { label: 'Paid', tone: 'positive' },
  failed: { label: 'Failed', tone: 'danger' },
}

const payoutStatus = (raw: string): { label: string; tone: StatusTone } =>
  PAYOUT_STATUS[raw.toLowerCase()] ?? { label: raw, tone: 'neutral' }

const day = (iso: string) => format(new Date(iso), 'd MMM yyyy')

/** Board "Recent" shows three rows. */
const RECENT_COUNT = 3

/** Newest paid or still-unpaid issued invoices (drafts and voids are not money in or owed). */
function recentInvoices(list: InvoiceSummary[]): InvoiceSummary[] {
  const when = (inv: InvoiceSummary) =>
    Date.parse(inv.status === 'PAID' && inv.paidAt ? inv.paidAt : inv.sentAt ?? inv.createdAt)
  return list
    .filter((inv) => inv.status === 'PAID' || inv.status === 'SENT' || inv.status === 'OVERDUE')
    .sort((a, b) => when(b) - when(a) || b.id.localeCompare(a.id))
    .slice(0, RECENT_COUNT)
}

type MoneyRowProps = {
  title: string
  amount: string
  detail: string
  tone?: StatusTone
  divider: boolean
  onPress?: () => void
}

function MoneyRow({ title, amount, detail, tone, divider, onPress }: MoneyRowProps) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const [focused, setFocused] = useState(false)
  const stacked = width / fontScale < 360 || amount.length > 11
  const label = [title, amount, detail].filter(Boolean).join(', ')
  const content = (
    <>
      <View style={stacked ? styles.moneyStack : styles.moneyLine}>
        <AppText
          variant="bodyStrong"
          tone={!onPress && tone === 'danger' ? 'danger' : 'default'}
          style={!stacked && styles.moneyTitle}
        >
          {title}
        </AppText>
        <AppText variant="navTitle" tabular>{amount}</AppText>
      </View>
      <AppText variant="caption" tone={onPress && tone === 'danger' ? 'danger' : 'muted'}>{detail}</AppText>
    </>
  )
  const row = [styles.moneyRow, divider && styles.divider]
  if (!onPress) {
    return <View accessible accessibilityLabel={label} style={row}>{content}</View>
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens invoice details"
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [row, focused && styles.focus, pressed && styles.shortcutPressed]}
    >
      {content}
    </Pressable>
  )
}

export function EarningsScreen({ navigation }: any) {
  const styles = useStyles()
  const { colors } = useTheme()
  const scrollHeader = useScrollHeader()
  const { fontScale, width } = useWindowDimensions()
  const stackShortcuts = fontScale > 1.15 || width < 360
  const role = useActiveRole()
  const ownerAllowed = role === 'owner' || role === null
  const bookkeeperAllowed = role === 'owner' || role === 'manager' || role === null

  const [period, setPeriod] = useState<Period>('month')
  const [data, setData] = useState<EarningsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payouts, setPayouts] = useState<PayoutItem[]>([])
  const [payoutsState, setPayoutsState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')
  const [recent, setRecent] = useState<InvoiceSummary[]>([])
  const statsReqId = useRef(0)
  const recentReqId = useRef(0)
  const { report } = useWorkDay()

  const fetchStats = useCallback(async (p: Period) => {
    const reqId = ++statsReqId.current
    try {
      const res = (await api.get(`/earnings/stats?period=${p}`)) as any
      if (reqId !== statsReqId.current) return
      if (res?.data && (!res.data.period || res.data.period === p) && typeof res.data.totalEarned === 'number') {
        setData({ ...res.data, sydneyDay: formatAEST(new Date(), 'yyyy-MM-dd') })
        setStatsError(null)
      } else {
        setStatsError('Couldn’t load earnings. Check your connection and try again.')
      }
    } catch (err: any) {
      if (reqId !== statsReqId.current) return
      setStatsError(
        err?.message ||
          err?.response?.data?.error?.message ||
          'Couldn’t load earnings. Check your connection and try again.',
      )
    } finally {
      if (reqId === statsReqId.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  const fetchPayouts = useCallback(async (announceOnError = false) => {
    setPayoutsState('loading')
    try {
      const res = (await api.get('/earnings/payouts')) as any
      const list = Array.isArray(res?.data?.payouts) ? res.data.payouts : []
      setPayouts(list)
      setPayoutsState('ready')
    } catch (err: any) {
      if (err?.status === 403) {
        setPayoutsState('forbidden')
      } else {
        setPayoutsState('error')
        if (announceOnError) {
          AccessibilityInfo.announceForAccessibility('Couldn’t load payouts.')
        }
      }
    }
  }, [])

  // Pages are ordered by creation. An invoice paid today can be on the last page.
  const fetchRecent = useCallback(async () => {
    const reqId = ++recentReqId.current
    try {
      const list = await readInvoices({ saveOffline: false })
      if (reqId === recentReqId.current) setRecent(recentInvoices(list))
    } catch {
      if (reqId === recentReqId.current) setRecent([])
    }
  }, [])

  const activePeriod = useRef(period)
  useEffect(() => {
    activePeriod.current = period
    setData(null)
    fetchStats(period)
  }, [period, report, fetchStats])

  useEffect(() => {
    fetchRecent()
    // Refresh on a real return, e.g. after recording payment in the Invoices tab.
    let away = false
    const blur = navigation.addListener?.('blur', () => { away = true })
    const focus = navigation.addListener?.('focus', () => {
      if (!away) return
      away = false
      fetchStats(activePeriod.current)
      fetchRecent()
    })
    return () => {
      blur?.()
      focus?.()
    }
  }, [fetchRecent, fetchStats, navigation])

  useEffect(() => {
    if (ownerAllowed) fetchPayouts()
  }, [ownerAllowed, fetchPayouts])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchStats(period)
    fetchRecent()
    if (ownerAllowed) fetchPayouts()
  }, [period, fetchStats, fetchRecent, ownerAllowed, fetchPayouts])

  const requestPayout = useCallback(async () => {
    Alert.alert(
      'Request Payout',
      'Request an instant payout of your available balance?\n\nInstant transfer fee may apply.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Payout',
          style: 'default',
          onPress: async () => {
            try {
              setPayoutLoading(true)
              const res = await api.post('/earnings/payouts')
              const payout = res.data
              Alert.alert('Payout Requested', `${formatAUD(payout.amount)} payout is processing.`)
              fetchStats(activePeriod.current)
              if (ownerAllowed) fetchPayouts()
            } catch (err: any) {
              Alert.alert(
                'Payout Failed',
                err?.message || err?.response?.data?.error?.message || 'Failed to request payout.',
              )
            } finally {
              setPayoutLoading(false)
            }
          },
        },
      ],
    )
  }, [fetchStats, ownerAllowed, fetchPayouts])

  const header = (
    <NavHeader
      title="Earnings"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={() => navigation.goBack()}
    />
  )

  if (loading) {
    return (
      <Screen header={header}>
        <View style={styles.skeletonWrap}>
          <SkeletonCard variant="chart" accessibilityLabel="Loading earnings" />
          <SkeletonStatStrip columns={3} accessibilityLabel="Loading earnings breakdown" />
        </View>
      </Screen>
    )
  }

  const periodSelector = (
    <SegmentedControl
      style={fontScale * 160 > width - 48 ? styles.vertical : undefined}
      options={PERIOD_OPTIONS}
      value={period}
      onChange={(next) => {
        if (period === next) return
        setData(null)
        setStatsError(null)
        setPeriod(next)
      }}
      accessibilityLabel="Earnings period"
    />
  )

  if (!data && !statsError)
    return (
      <Screen header={header} contentStyle={[styles.content, width < 360 && styles.narrow]}>
        {periodSelector}
        <SkeletonCard variant="chart" accessibilityLabel="Updating earnings" />
        <SkeletonStatStrip columns={3} accessibilityLabel="Loading earnings breakdown" />
      </Screen>
    )
  if (!data) {
    return (
      <Screen scroll header={header} contentStyle={[styles.content, width < 360 && styles.narrow]}>
        {periodSelector}
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="alert"
            title="Couldn’t load earnings"
            message={statsError ?? undefined}
            actionLabel="Try again"
            onActionPress={() => {
              setLoading(true)
              fetchStats(period)
            }}
          />
        </View>
      </Screen>
    )
  }

  const chartData = data.chartData ?? []
  const hasGstBreakdown = typeof data?.netEarned === 'number' && typeof data?.gstCollected === 'number'
  const pendingCents = data?.pendingPayout
  const canOpenPending = typeof pendingCents === 'number' && pendingCents > 0
  const avg = typeof data?.avgJobValue === 'number' ? formatAUD(data.avgJobValue) : '—'
  const pending = typeof pendingCents === 'number' ? formatAUD(pendingCents) : '—'
  const jobs = String(data?.jobsCount ?? '—')
  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={header}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      {periodSelector}

      {statsError ? (
        <Banner
          tone="warning"
          icon="alert"
          title="Couldn’t update earnings"
          message={statsError}
          trailingText="Retry"
          accessibilityHint="Retries loading earnings"
          onPress={() => fetchStats(period)}
        />
      ) : null}

      <Group tone="tint">
        <MoneyTotal
          label={HERO_LABELS[period]}
          amount={formatAUD(data.totalEarned)}
          detail={
            hasGstBreakdown ? `Ex-GST ${formatAUD(data.netEarned!)} · GST ${formatAUD(data.gstCollected!)}` : undefined
          }
        />
      </Group>

      {chartData.length > 0 ? (
        <Group>
          <EarningsChart key={period} period={period} points={chartData} sydneyDay={data.sydneyDay} />
        </Group>
      ) : null}

      {stackShortcuts || Math.max(avg.length, pending.length) * fontScale > 10 ? (
        <View>
          <ListRow title="Jobs" value={jobs} />
          <ListRow title="Avg job" value={avg} />
          <ListRow
            title="Pending"
            value={pending}
            chevron={canOpenPending}
            onPress={canOpenPending ? () => navigation.navigate('Invoices') : undefined}
          />
        </View>
      ) : (
        <StatStrip
          order="labelFirst"
          items={[
            { label: 'Jobs', value: jobs },
            { label: 'Avg job', value: avg },
            {
              label: 'Pending',
              value: pending,
              tone: canOpenPending ? 'accent' : 'default',
              onPress: canOpenPending ? () => navigation.navigate('Invoices') : undefined,
              accessibilityHint: canOpenPending ? 'Opens unpaid invoices' : undefined,
            },
          ]}
        />
      )}

      {recent.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel label="Recent" actionLabel="See all" onActionPress={() => navigation.navigate('Invoices')} />
          <Group flush style={styles.entries}>
            <View>
              {recent.map((inv, i) => {
                const status = invoiceStatusDisplay(inv)
                const title = inv.customerName || inv.jobTitle || inv.invoiceNumber
                const timing = inv.status === 'PAID' && inv.paidAt
                  ? `Paid ${format(invoiceDate(inv.paidAt, inv.timeZone), 'EEE d MMM')}`
                  : status.label
                const detail = [title !== inv.invoiceNumber && inv.invoiceNumber, timing].filter(Boolean).join(' · ')
                return (
                  <MoneyRow
                    key={inv.id}
                    title={title}
                    amount={formatAUD(invoiceDisplayAmount(inv))}
                    detail={detail}
                    tone={status.tone}
                    divider={i < recent.length - 1}
                    onPress={() =>
                      navigation.navigate('Invoices', {
                        screen: 'InvoiceDetail',
                        initial: false,
                        params: { invoice: inv },
                      })
                    }
                  />
                )
              })}
            </View>
          </Group>
        </View>
      ) : null}

      {bookkeeperAllowed ? (
        <View style={[styles.shortcutsRow, stackShortcuts && styles.shortcutsStacked]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expenses, track bills and GST"
            onPress={() => navigation.navigate('Expenses')}
            style={({ pressed }) => [
              styles.shortcutTile,
              stackShortcuts && styles.naturalHeight,
              pressed && styles.shortcutPressed,
            ]}
          >
            <View
              style={styles.shortcutIcon}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Icon name="receipt" size={18} color={colors.ctaTintText} />
            </View>
            <View style={styles.shortcutText}>
              <AppText variant="bodyStrong">Expenses</AppText>
              <AppText variant="caption" tone="muted">
                Bills & receipts
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={colors.textSubtle} />
          </Pressable>

          {ownerAllowed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tax and BAS report"
              onPress={() => navigation.navigate('TaxReport')}
              style={({ pressed }) => [
                styles.shortcutTile,
                stackShortcuts && styles.naturalHeight,
                pressed && styles.shortcutPressed,
              ]}
            >
              <View
                style={styles.shortcutIcon}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Icon name="chart" size={18} color={colors.ctaTintText} />
              </View>
              <View style={styles.shortcutText}>
                <AppText variant="bodyStrong">Tax & BAS</AppText>
                <AppText variant="caption" tone="muted">
                  Summary & export
                </AppText>
              </View>
              <Icon name="chevronRight" size={16} color={colors.textSubtle} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {ownerAllowed ? (
        <View style={styles.payoutCard}>
          <View style={styles.payoutHeader}>
            <View
              style={styles.shortcutIcon}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Icon name="bank" size={18} color={colors.ctaTintText} />
            </View>
            <View style={styles.shortcutText}>
              <AppText variant="bodyStrong">Instant payout</AppText>
              <AppText variant="caption" tone="muted">
                Instant transfer. Fees may apply.
              </AppText>
            </View>
          </View>
          <Button
            label="Request Early Payout"
            size="sm"
            wrapLabel
            style={styles.action}
            loading={payoutLoading}
            onPress={requestPayout}
          />
          <Button
            label="Payout settings"
            variant="text"
            size="sm"
            wrapLabel
            style={styles.action}
            accessibilityLabel="Payout settings"
            onPress={() => navigation.navigate('PayoutSetup')}
          />
        </View>
      ) : null}

      {ownerAllowed ? (
        <View style={styles.section}>
          <SectionLabel label="Payouts" />
          {payoutsState === 'loading' ? (
            <SkeletonList rows={3} trailing={false} accessibilityLabel="Loading payouts" />
          ) : payoutsState === 'forbidden' ? (
            <View>
              <AppText variant="bodySm" tone="muted">
                Only the business owner can view payouts.
              </AppText>
            </View>
          ) : payoutsState === 'error' ? (
            <View style={styles.errorCard}>
              <AppText variant="bodySm" tone="muted">
                Couldn’t load payouts. Check your connection and try again.
              </AppText>
              <Button
                label="Try again"
                variant="secondary"
                size="md"
                accessibilityLabel="Try again loading payouts"
                onPress={() => fetchPayouts(true)}
              />
            </View>
          ) : payouts.length === 0 ? (
            <View>
              <AppText variant="bodySm" tone="muted">
                No payouts yet
              </AppText>
            </View>
          ) : (
            <Group flush style={styles.entries}>
              <View>
                {payouts.map((item, i) => {
                  const status = payoutStatus(item.status)
                  const paid = item.status.toLowerCase() === 'paid'
                  const expected = ['pending', 'processing'].includes(item.status.toLowerCase())
                  const arrival = expected && item.expectedArrivalAt ? `Arrives ${day(item.expectedArrivalAt)}` : null
                  return (
                    <MoneyRow
                      key={item.id}
                      title={paid && item.paidAt ? `Paid ${day(item.paidAt)}` : status.label}
                      amount={formatAUD(item.amountCents)}
                      detail={[`Created ${day(item.createdAt)}`, arrival].filter(Boolean).join(' · ')}
                      tone={status.tone}
                      divider={i < payouts.length - 1}
                    />
                  )
                })}
              </View>
            </Group>
          )}
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  entries: { paddingHorizontal: t.space.sm },
  vertical: { flexDirection: 'column' },
  narrow: { paddingHorizontal: t.space.m },
  skeletonWrap: { paddingTop: t.space.m, gap: t.space.ml },
  emptyWrap: { flex: 1, justifyContent: 'center', paddingVertical: t.space.xxl },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.sm },
  action: { minHeight: 48 },
  shortcutsRow: {
    flexDirection: 'row',
    gap: t.space.s,
  },
  shortcutsStacked: {
    flexDirection: 'column',
  },
  naturalHeight: { flexBasis: 'auto' },
  shortcutTile: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    paddingVertical: t.space.sm,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  shortcutPressed: {
    backgroundColor: t.colors.fill,
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  moneyRow: { minHeight: 48, paddingVertical: t.space.sm, gap: t.space.xs },
  moneyLine: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.sm },
  moneyTitle: { flex: 1 },
  moneyStack: { gap: t.space.xs },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  payoutCard: {
    gap: t.space.sm, paddingVertical: t.space.m, borderTopWidth: 1, borderTopColor: t.colors.hairline,
  },
  payoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
  },
  section: { gap: t.space.xs, borderTopWidth: 1, borderTopColor: t.colors.hairline, paddingTop: t.space.sm },
  errorCard: { gap: t.space.sm },
}))
