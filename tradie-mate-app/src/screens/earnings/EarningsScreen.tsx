import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import { format } from 'date-fns'
import {
  AppText,
  Banner,
  Button,
  Card,
  EmptyState,
  IconButton,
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
  StatusText,
  makeStyles,
  useScrollHeader,
  useTheme,
  type StatusTone,
} from '@tradiemate/ui-native'
import { MoneyTotal } from '../../components/shared/MoneyTotal'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { formatAUD } from '../../utils/gst'
import { invoiceStatusDisplay, type InvoiceSummary } from '../invoices/InvoiceDetailScreen'

type Period = 'week' | 'month' | 'year'

interface EarningsData {
  period: Period
  totalEarned: number
  netEarned?: number
  gstCollected?: number
  jobsCount: number
  avgJobValue: number
  pendingPayout: number
  chartData: { label: string; amount: number }[]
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
    new Date(inv.status === 'PAID' && inv.paidAt ? inv.paidAt : inv.createdAt).getTime()
  return list
    .filter((inv) => inv.status === 'PAID' || inv.status === 'SENT' || inv.status === 'OVERDUE')
    .sort((a, b) => when(b) - when(a))
    .slice(0, RECENT_COUNT)
}

function barReadoutLabel(period: Period, label: string): string {
  if (period === 'month' && /^\d+$/.test(label)) return `Day ${label}`
  return label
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
  const [updatingPeriod, setUpdatingPeriod] = useState(false)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [selectedBar, setSelectedBar] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payouts, setPayouts] = useState<PayoutItem[]>([])
  const [payoutsState, setPayoutsState] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')
  const [recent, setRecent] = useState<InvoiceSummary[]>([])
  const statsReqId = useRef(0)

  const fetchStats = useCallback(async (p: Period, isPeriodSwitch = false) => {
    const reqId = ++statsReqId.current
    if (isPeriodSwitch) setUpdatingPeriod(true)
    try {
      const res = (await api.get(`/earnings/stats?period=${p}`)) as any
      if (reqId !== statsReqId.current) return
      if (res?.data && (!res.data.period || res.data.period === p) && typeof res.data.totalEarned === 'number') {
        setData(res.data)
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
        setUpdatingPeriod(false)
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

  // Recent (board): GET /invoices, newest first. Hidden when it fails or there is nothing yet.
  const fetchRecent = useCallback(async () => {
    try {
      const res = (await api.get('/invoices?limit=25')) as any
      const list = res?.data?.invoices
      setRecent(Array.isArray(list) ? recentInvoices(list) : [])
    } catch {
      setRecent([])
    }
  }, [])

  const activePeriod = useRef(period)
  const firstPeriodLoad = useRef(true)
  useEffect(() => {
    activePeriod.current = period
    const isSwitch = !firstPeriodLoad.current
    firstPeriodLoad.current = false
    setSelectedBar(null)
    fetchStats(period, isSwitch)
  }, [period, fetchStats])

  useEffect(() => {
    fetchRecent()
  }, [fetchRecent])

  useEffect(() => {
    if (ownerAllowed) fetchPayouts()
  }, [ownerAllowed, fetchPayouts])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchStats(period, false)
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
              fetchStats(activePeriod.current, false)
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
              fetchStats(period, false)
            }}
          />
        </View>
      </Screen>
    )
  }

  const chartData = data.chartData ?? []
  const chartMax = Math.max(0, ...chartData.map((d) => d.amount))
  const hasChartActivity = chartMax > 0
  const scaleDenom = Math.max(1, chartMax)
  const barGap = chartData.length > 14 ? 3 : chartData.length > 8 ? 6 : chartData.length > 5 ? 14 : 20
  const lastNonZero = chartData.reduce((acc, item, idx) => (item.amount > 0 ? idx : acc), chartData.length - 1)
  const activeBar = selectedBar !== null ? chartData[selectedBar] : undefined
  const hasGstBreakdown = typeof data?.netEarned === 'number' && typeof data?.gstCollected === 'number'
  const pendingCents = data?.pendingPayout
  const canOpenPending = typeof pendingCents === 'number' && pendingCents > 0
  const avg = typeof data?.avgJobValue === 'number' ? formatAUD(data.avgJobValue) : '—'
  const pending = typeof pendingCents === 'number' ? formatAUD(pendingCents) : '—'
  const jobs = String(data?.jobsCount ?? '—')
  const stepBar = (direction: 1 | -1) => {
    const next =
      selectedBar === null
        ? direction === 1
          ? 0
          : chartData.length - 1
        : (selectedBar + direction + chartData.length) % chartData.length
    setSelectedBar(next)
    const item = chartData[next]
    AccessibilityInfo.announceForAccessibility(`${barReadoutLabel(period, item.label)}, ${formatAUD(item.amount)}`)
  }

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
          onPress={() => fetchStats(period, true)}
        />
      ) : null}

      <MoneyTotal
        label={HERO_LABELS[period]}
        amount={formatAUD(data.totalEarned)}
        detail={
          hasGstBreakdown ? `Ex-GST ${formatAUD(data.netEarned!)} · GST ${formatAUD(data.gstCollected!)}` : undefined
        }
      />

      {chartData.length > 0 ? (
        <Card tone="surface" padding="md" style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <IconButton
              icon="chevronLeft"
              style={styles.arrow}
              hitSlop={0}
              accessibilityLabel="Previous bar"
              onPress={() => stepBar(-1)}
            />
            <View style={styles.readout}>
              {activeBar ? (
                <View style={styles.selectedPill}>
                  <AppText variant="caption" weight="600" tabular style={styles.selectedPillText}>
                    {`${barReadoutLabel(period, activeBar.label)} · ${formatAUD(activeBar.amount)}`}
                  </AppText>
                </View>
              ) : (
                <AppText variant="caption" tone="muted">
                  {updatingPeriod
                    ? 'Updating…'
                    : hasChartActivity
                    ? 'Tap a bar to inspect'
                    : 'No paid invoices in this period'}
                </AppText>
              )}
              {hasChartActivity ? (
                <AppText variant="caption" tone="subtle" tabular>
                  {`Peak ${formatAUD(chartMax)}`}
                </AppText>
              ) : null}
            </View>
            <IconButton
              icon="chevronRight"
              style={styles.arrow}
              hitSlop={0}
              accessibilityLabel="Next bar"
              onPress={() => stepBar(1)}
            />
          </View>
          <View style={[styles.chartBars, { gap: barGap }]}>
            {chartData.map((item, index) => {
              const isSelected = selectedBar === index
              const barHeight = item.amount === 0 ? 2 : Math.max(4, Math.round((item.amount / scaleDenom) * 84))
              const isHighlighted = selectedBar !== null ? isSelected : index === lastNonZero && item.amount > 0
              const barColor =
                item.amount === 0
                  ? isSelected
                    ? colors.accent
                    : colors.chartBarEmpty
                  : isHighlighted
                  ? colors.chartBarActive
                  : colors.chartBar
              return (
                <Pressable
                  key={`${item.label}-${index}`}
                  style={styles.barSlot}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label}, ${formatAUD(item.amount)}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedBar((prev) => (prev === index ? null : index))}
                >
                  <View
                    style={[
                      styles.bar,
                      item.amount === 0 && styles.barEmpty,
                      { height: barHeight, backgroundColor: barColor },
                    ]}
                  />
                </Pressable>
              )
            })}
          </View>
          <View style={styles.baseline} testID="earnings-chart-baseline" />
          <View
            style={[styles.chartLabels, { gap: barGap }]}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            {chartData.map((item, index) => {
              const stride = Math.max(1, Math.ceil(chartData.length / (width < 360 || fontScale > 1.2 ? 4 : 7)))
              const last = chartData.length - 1
              const visible = index === last || index === 0 || (index % stride === 0 && last - index >= stride * 0.75)
              return (
                <View key={index} style={styles.tick}>
                  {visible ? (
                    <AppText
                      variant="micro"
                      tone="muted"
                      align={index === 0 ? 'left' : index === last ? 'right' : 'center'}
                      style={[styles.tickText, index === 0 && styles.firstTick, index === last && styles.lastTick]}
                    >
                      {item.label}
                    </AppText>
                  ) : null}
                </View>
              )
            })}
          </View>
        </Card>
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

      {recent.length > 0 ? (
        <View style={styles.section}>
          <SectionLabel label="Recent" actionLabel="See all" onActionPress={() => navigation.navigate('Invoices')} />
          <Card tone="surface" padding="sm" style={styles.listCard}>
            {recent.map((inv, i) => {
              const paid = inv.status === 'PAID'
              const status = invoiceStatusDisplay(inv)
              const amount = formatAUD(inv.totalCents)
              const primaryTitle = inv.customerName || inv.jobTitle || inv.invoiceNumber
              const dateText = paid && inv.paidAt ? `Paid ${format(new Date(inv.paidAt), 'EEE d MMM')}` : null
              const subtitleParts = [primaryTitle !== inv.invoiceNumber ? inv.invoiceNumber : null, dateText].filter(
                Boolean,
              )
              const subtitle = subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined
              const spoken = [primaryTitle, inv.invoiceNumber, dateText ?? status.label, amount].join(', ')
              return (
                <ListRow
                  key={inv.id}
                  title={primaryTitle}
                  subtitle={subtitle}
                  chevron
                  divider={i < recent.length - 1}
                  accessibilityLabel={spoken}
                  trailing={
                    <View style={styles.recentRight}>
                      <AppText variant="bodyStrong" tone={paid ? 'default' : 'muted'} tabular>
                        {amount}
                      </AppText>
                      {!paid ? <StatusText label={status.label} tone={status.tone} size="sm" /> : null}
                    </View>
                  }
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
          </Card>
        </View>
      ) : null}

      {ownerAllowed ? (
        <Card tone="surface" padding="md" style={styles.payoutCard}>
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
        </Card>
      ) : null}

      {ownerAllowed ? (
        <View style={styles.section}>
          <SectionLabel label="Payouts" />
          {payoutsState === 'loading' ? (
            <SkeletonList rows={3} trailing={false} accessibilityLabel="Loading payouts" />
          ) : payoutsState === 'forbidden' ? (
            <Card tone="fill" padding="md">
              <AppText variant="bodySm" tone="muted">
                Only the business owner can view payouts.
              </AppText>
            </Card>
          ) : payoutsState === 'error' ? (
            <Card tone="fill" padding="md" style={styles.errorCard}>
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
            </Card>
          ) : payouts.length === 0 ? (
            <Card tone="fill" padding="md">
              <AppText variant="bodySm" tone="muted">
                No payouts yet
              </AppText>
            </Card>
          ) : (
            <Card tone="surface" padding="sm" style={styles.listCard}>
              {payouts.map((item, i) => {
                const status = payoutStatus(item.status)
                const amount = formatAUD(item.amountCents)
                const created = day(item.createdAt)
                const timing = item.paidAt
                  ? `Paid ${day(item.paidAt)}`
                  : item.expectedArrivalAt
                  ? `Arrives ${day(item.expectedArrivalAt)}`
                  : null
                const subtitle = [created, timing].filter(Boolean).join(' · ')
                return (
                  <View key={item.id} accessible accessibilityLabel={`${amount}, ${status.label}, ${subtitle}`}>
                    <ListRow
                      title={amount}
                      subtitle={subtitle}
                      trailing={<StatusText label={status.label} tone={status.tone} />}
                      divider={i < payouts.length - 1}
                    />
                  </View>
                )
              })}
            </Card>
          )}
        </View>
      ) : null}
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  vertical: { flexDirection: 'column' },
  narrow: { paddingHorizontal: t.space.m },
  skeletonWrap: { paddingTop: t.space.m, gap: t.space.ml },
  emptyWrap: { flex: 1, justifyContent: 'center', paddingVertical: t.space.xxl },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.sm },
  arrow: { width: 48, height: 48, borderRadius: t.radius.control, backgroundColor: t.colors.ctaTint },
  action: { minHeight: 48 },
  readout: { flex: 1, alignItems: 'center', gap: t.space.xs },
  chartCard: { gap: t.space.s },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
    minHeight: 24,
  },
  selectedPill: {
    backgroundColor: t.colors.ctaTint,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  selectedPillText: {
    color: t.colors.ctaTintText,
  },
  chartBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 90,
  },
  // Board: 1px hairline under the bars, drawn as its own line so empty days cannot hide it.
  baseline: { height: 1, backgroundColor: t.colors.hairline },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 8 },
  barEmpty: { borderRadius: 1 },
  chartLabels: { flexDirection: 'row', minHeight: 24 },
  tick: { flex: 1, alignItems: 'center' },
  tickText: { position: 'absolute', width: 60 },
  firstTick: { left: 0 },
  lastTick: { right: 0 },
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
    paddingHorizontal: t.space.s,
    paddingVertical: t.space.sm,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    borderRadius: t.radius.card,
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
  listCard: {
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.xxs,
  },
  recentRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  payoutCard: {
    gap: t.space.sm,
  },
  payoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
  },
  section: { gap: t.space.s },
  errorCard: { gap: t.space.sm },
}))
