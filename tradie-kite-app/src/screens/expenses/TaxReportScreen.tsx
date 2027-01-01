import { Group } from '../../components/shared/Group'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, RefreshControl, Share, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  Button,
  EmptyState,
  ListGroup,
  NavHeader,
  Screen,
  SectionLabel,
  SegmentedControl,
  SkeletonList,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import type { TaxReportResponse } from '@tradiemate/contracts'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useNetworkState } from '../../hooks/useNetworkState'
import { formatAUD } from '../../utils/gst'
import { openPrivateFile } from './receipts'

type Props = NativeStackScreenProps<ProfileStackParamList, 'TaxReport'>

type Period = 'month' | 'quarter' | 'year'

type TaxReport = TaxReportResponse

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
]

const PERIOD_HEADING: Record<Period, string> = {
  month: 'This month',
  quarter: 'This quarter',
  year: 'Financial year',
}

const OWNER_ONLY = 'Only the business owner can see the tax report.'
const NOTICE = 'This is an estimate based on your payment history. It is not tax or legal advice. Check your figures with a registered tax agent.'

/** "1 Oct – 31 Dec 2026" */
function formatRange(from: string, to: string) {
  const start = parseISO(from)
  const end = parseISO(to)
  const sameYear = start.getFullYear() === end.getFullYear()
  return `${format(start, sameYear ? 'd MMM' : 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`
}

/** BAS estimate from Core (ADR-0047 / ADR-0050 / ADR-0068). Owner only; nothing cached or invented. */
export function TaxReportScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const { colors } = useTheme()
  const scrollHeader = useScrollHeader()
  const role = useActiveRole()
  const { isConnected } = useNetworkState()
  const ownerAllowed = role === 'owner' || role === null
  const [period, setPeriod] = useState<Period>('quarter')
  const [report, setReport] = useState<TaxReport | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'forbidden' | 'upgrade'>('loading')
  const [refreshing, setRefreshing] = useState(false)
  const [exporting, setExporting] = useState(false)

  const request = useRef(0)
  const load = useCallback(
    async (isRefresh = false) => {
      const id = ++request.current
      if (isRefresh) setRefreshing(true)
      else setState('loading')
      try {
        const res = (await api.get(`/earnings/tax-report?period=${period}`)) as any
        if (id !== request.current) return
        if (res.data?.period && res.data.period !== period) throw new Error('Report period mismatch')
        setReport(res.data)
        setState('ready')
      } catch (err: any) {
        if (id !== request.current) return
        setReport(null)
        setState(err?.code === 'SUBSCRIPTION_REQUIRED' ? 'upgrade' : err?.status === 403 ? 'forbidden' : 'error')
      } finally {
        if (id === request.current) setRefreshing(false)
      }
    },
    [period],
  )

  const offline = isConnected === false

  useEffect(() => {
    if (ownerAllowed && !offline) load(false)
    else request.current++
  }, [ownerAllowed, offline, load])

  const canShare = ownerAllowed && !offline && state === 'ready' && !!report && !report.empty && !!report.bas
  const exportFile = async () => {
    if (!ownerAllowed || !report || report.empty || exporting || refreshing || offline) return
    const id = request.current
    setExporting(true)
    try {
      const result = await api.post('/earnings/tax-report/export', { period })
      if (id === request.current) await openPrivateFile(result.data.url)
    } catch {
      if (id === request.current) Alert.alert('Couldn’t open report PDF', 'Refresh the report and try again.')
    } finally {
      setExporting(false)
    }
  }

  // Core returns the current BAS quarter even when the report filter is month or year.
  const basRange =
    report?.bas?.from && report.bas.to && (report.from !== report.bas.from || report.to !== report.bas.to)
      ? formatRange(report.bas.from, report.bas.to)
      : null
  const shareSummary = useCallback(async () => {
    if (!canShare || !report?.bas) return
    const toPay = report.bas.basGstToPayCents
    const basLine =
      toPay < 0
        ? `GST refund (BAS estimate): ${formatAUD(Math.abs(toPay))}`
        : `GST to pay (BAS estimate): ${formatAUD(toPay)}`
    const message = [
      `TradieKite BAS Summary — ${
        basRange ?? PERIOD_HEADING[period] + ' (' + formatRange(report.from, report.to) + ')'
      }`,
      `Sales incl. GST: ${formatAUD(report.bas.salesInclGstCents)}`,
      `GST collected: ${formatAUD(report.bas.gstCollectedCents)}`,
      `GST on expenses: ${formatAUD(report.bas.gstOnExpensesCents)}`,
      basLine,
      NOTICE,
    ].join('\n')
    try {
      await Share.share({ message })
    } catch {
      Alert.alert('Could not open sharing', 'Please try again.')
    }
  }, [period, report, canShare, basRange])

  const header = (
    <NavHeader
      title="Tax report"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={navigation.goBack}
      actionLabel={canShare ? 'Share' : undefined}
      actionAccessibilityLabel="Share BAS summary"
      onActionPress={canShare ? shareSummary : undefined}
    />
  )

  let body: React.ReactNode
  if (!ownerAllowed || state === 'forbidden') {
    body = <EmptyState title="Tax report" message={OWNER_ONLY} icon="lock" />
  } else if (state === 'upgrade') {
    body = <EmptyState title="Tax report" message="Tax reports are available with Solo." icon="lock"
      actionLabel="View Solo plan" onActionPress={() => navigation.navigate('BillingPlan')} />
  } else if (offline) {
    body = (
      <EmptyState
        title="Connect to see your tax report"
        message="Figures come straight from your records, so you need a connection."
      />
    )
  } else if (state === 'loading') {
    body = <SkeletonList rows={4} trailing={false} accessibilityLabel="Loading tax report" />
  } else if (state === 'error' || !report) {
    body = (
      <EmptyState
        title="Couldn’t load the tax report"
        message="Check your connection and try again."
        actionLabel="Try again"
        onActionPress={() => load(false)}
      />
    )
  } else if (report.empty || (!report.bas && !report.totals)) {
    body = (
      <EmptyState title="No paid invoices or expenses in this period" message={formatRange(report.from, report.to)} />
    )
  } else {
    // A negative BAS figure is money back from the ATO, never "GST to pay -$89.10" (ADR-0057).
    const toPay = report.bas?.basGstToPayCents ?? 0
    const refund = toPay < 0
    body = (
      <View style={styles.report}>
        <Group>
          <AppText variant="label" tone="muted">
            {PERIOD_HEADING[period]}
          </AppText>
          <AppText variant="headline" accessibilityRole="header" style={styles.range}>
            {formatRange(report.from, report.to)}
          </AppText>
          {report.totals && (
            <ListGroup>
              <ReportRow label="Income received" value={formatAUD(report.totals.incomeCents)} />
              <ReportRow label="Expenses" value={formatAUD(report.totals.expensesCents)} />
              <ReportRow label="GST collected" value={formatAUD(report.totals.gstCollectedCents)} />
              <ReportRow label="GST on expenses" value={formatAUD(report.totals.gstOnExpensesCents)} />
              <ReportRow label="Period GST balance" value={formatAUD(report.totals.gstBalanceCents)} strong divider={false} />
            </ListGroup>
          )}
        </Group>
        {report.bas ? <Group tone="tint">
          <AppText variant="navTitle" accessibilityRole="header" style={styles.sectionLabel}>
            GST for your BAS
          </AppText>
          <AppText variant="label" tone="muted" style={styles.sectionLabel}>
            BAS quarter · {basRange ?? formatRange(report.from, report.to)}
          </AppText>
          <ListGroup>
            <ReportRow label="Sales incl. GST" value={formatAUD(report.bas.salesInclGstCents)} />
            <ReportRow label="GST collected" value={formatAUD(report.bas.gstCollectedCents)} />
            <ReportRow label="GST on expenses" value={formatAUD(report.bas.gstOnExpensesCents)} />
            <ReportRow
              label={refund ? 'GST refund (BAS estimate)' : 'GST to pay (BAS estimate)'}
              value={formatAUD(Math.abs(toPay))}
              strong
              divider={false}
            />
          </ListGroup>
        </Group> : <AppText tone="muted">BAS is unavailable because this business is not registered for GST.</AppText>}
        <Button label="Open report PDF" variant="secondary" onPress={exportFile} loading={exporting} disabled={refreshing}
          accessibilityHint="Opens the report for this period so you can review, save or share it." wrapLabel />
        {report.exclusions.length > 0 ? (
          <View style={styles.exclusions}>
            <SectionLabel label="Not included" />
            {report.exclusions.map((line) => (
              <AppText key={line} variant="label" tone="muted">
                {`• ${line}`}
              </AppText>
            ))}
          </View>
        ) : null}
      </View>
    )
  }

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={[styles.content, width < 360 && styles.narrow]}
      header={header}
      refreshControl={
        ownerAllowed && !offline ? (
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.accent} />
        ) : undefined
      }
    >
      {ownerAllowed && state !== 'forbidden' && state !== 'upgrade' ? (
        <SegmentedControl
          style={fontScale * 190 > width - 48 ? styles.vertical : undefined}
          options={PERIODS}
          value={period}
          onChange={(next) => {
            if (next !== period) {
              setReport(null)
              setState('loading')
              setPeriod(next)
            }
          }}
          accessibilityLabel="Report period"
        />
      ) : null}
      {body}
      <AppText variant="caption" tone="muted" style={styles.note}>
        {NOTICE}
      </AppText>
    </Screen>
  )
}

function ReportRow({
  label,
  value,
  strong,
  divider = true,
}: {
  label: string
  value: string
  strong?: boolean
  divider?: boolean
}) {
  const styles = useStyles()
  return (
    <View accessible accessibilityLabel={[label, value].join(', ')} style={[styles.row, divider && styles.divider, strong && styles.total]}>
      <AppText variant="body" weight={strong ? '500' : '400'} tone={strong ? 'default' : 'muted'} style={styles.label}>
        {label}
      </AppText>
      <AppText
        variant={strong ? 'subtitle' : 'body'}
        weight={strong ? '600' : '500'}
        tone={strong ? 'accent' : 'default'}
        tabular
        align="right"
        style={styles.value}
      >
        {value}
      </AppText>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    paddingVertical: t.space.sm,
    columnGap: t.space.m,
    rowGap: t.space.xs,
  },
  total: { paddingTop: t.space.m, paddingBottom: t.space.xs },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  label: { flexGrow: 1, flexBasis: 145 },
  value: { marginLeft: 'auto', maxWidth: '100%' },
  vertical: { flexDirection: 'column' },
  narrow: { paddingHorizontal: t.space.m },
  content: { paddingVertical: t.space.m, gap: t.space.m },
  report: { gap: t.space.m },
  range: { marginTop: t.space.xxs },
  sectionLabel: { marginBottom: t.space.sm },
  exclusions: { gap: t.space.xs },
  note: { marginTop: t.space.xs },
}))
