import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, FlatList, RefreshControl, View, useWindowDimensions } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ExpenseCategory } from '@tradiemate/contracts'
import { format, parseISO } from 'date-fns'
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  SkeletonList,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import type { ProfileStackParamList } from '../../app/navigation/types'
import { grouped, type Heading } from '../../components/shared/activity'
import { GroupHeading } from '../../components/shared/ActivityFilters'
import { MoneyTotal } from '../../components/shared/MoneyTotal'
import { HomeIndicatorSpace } from '../../components/shared/HomeIndicatorSpace'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { snapshot, saveSnapshot, snapshotOwner } from '../../offline/snapshots'
import { categoryNames } from './ExpenseDetails'
import { attachReceipt, chooseReceipt, openPrivateFile } from './receipts'
import { formatAUD } from '../../utils/gst'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Expenses'>

export type Expense = {
  id: string
  supplier: string
  spentOn: string
  amountCents: number
  gstCents: number
  currency: string
  jobId: string | null
  category?: ExpenseCategory
  jobTitle?: string | null
  hasReceipt?: boolean
  createdAt: string
  updatedAt: string
}

type YearReport = {
  from: string
  empty: boolean
  bas: { from?: string; to?: string; basGstToPayCents: number } | null
}

const PAGE = 25
const KEEP_VISIBLE_ROW = { minIndexForVisible: 0 }
const TAX_ROW_FALLBACK = 'GST collected and GST on expenses'

const expenseName = (e: Expense) =>
  `${e.supplier}, ${formatAUD(e.amountCents)}, ${format(parseISO(e.spentOn), 'd MMM yyyy')}`

/** Newest spend first (board), then newest entry for the same day. */
const byDateDesc = (a: Expense, b: Expense) =>
  b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt)

/** "Tue 24 Nov" (board); the year is added only when it is not this year. */
function formatSpentOn(spentOn: string, now: Date) {
  const day = parseISO(spentOn)
  return format(day, day.getFullYear() === now.getFullYear() ? 'EEE d MMM' : 'EEE d MMM yyyy')
}

/** "FY 2025-26 · GST to pay $3,359.00" from the financial-year BAS estimate; undefined when there is none. */
export function taxRowSubtitle(report: YearReport | null | undefined): string | undefined {
  if (!report || report.empty || !report.bas || typeof report.from !== 'string') return undefined
  const start = Number(report.from.slice(0, 4))
  if (!Number.isFinite(start)) return undefined
  const fy =
    report.bas.from && report.bas.to
      ? `${format(parseISO(report.bas.from), 'MMM')}–${format(parseISO(report.bas.to), 'MMM yyyy')}`
      : `FY ${start}-${String(start + 1).slice(2)}`
  const cents = report.bas.basGstToPayCents
  return cents < 0 ? `${fy} · GST refund ${formatAUD(-cents)}` : `${fy} · GST to pay ${formatAUD(cents)}`
}

const ExpenseRow = React.memo(function ExpenseRow({
  expense, divider, onDelete, onReceipt, canWrite, offline,
}: {
  expense: Expense
  divider: boolean
  canWrite: boolean
  offline: boolean
  onReceipt: (expense: Expense) => void
  onDelete: (expense: Expense) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={[styles.entry, divider && styles.divider]}>
      <View style={styles.details} accessible>
        <View style={styles.info}>
          <AppText variant="bodyStrong">{expense.supplier}</AppText>
          <AppText variant="caption" tone="muted">
            {[categoryNames[expense.category ?? 'OTHER'], expense.jobTitle].filter(Boolean).join(' · ')}
          </AppText>
        </View>
        <View style={styles.amountCol}>
          <AppText variant="navTitle" tabular>{formatAUD(expense.amountCents)}</AppText>
          {expense.gstCents > 0 ? (
            <AppText variant="caption" tone="muted" tabular>{`GST ${formatAUD(expense.gstCents)}`}</AppText>
          ) : null}
        </View>
      </View>
      {!offline && (expense.hasReceipt || canWrite) && (
        <IconButton icon={expense.hasReceipt ? 'receipt' : 'plus'} style={styles.deleteButton} hitSlop={0}
          color={expense.hasReceipt ? colors.accentText : colors.textSubtle}
          accessibilityLabel={`${expense.hasReceipt ? 'View' : 'Attach'} receipt for ${expenseName(expense)}`}
          onPress={() => onReceipt(expense)} />
      )}
      {!offline && canWrite && <IconButton
        icon="trash"
        color={colors.textSubtle}
        style={styles.deleteButton}
        hitSlop={0}
        accessibilityLabel={`Delete expense from ${expenseName(expense)}`}
        onPress={() => onDelete(expense)}
      />}
    </View>
  )
})

/** Only show cached expenses for the current account, business and profile. Totals require live data. */
export function ExpensesScreen({ navigation }: Props) {
  const styles = useStyles()
  const { width } = useWindowDimensions()
  const { colors } = useTheme()
  const scrollHeader = useScrollHeader()
  const role = useActiveRole()
  const profile = useAuthStore(s => s.profileContext?.activeProfile)
  const { queue } = useOfflineQueue()
  const queued = queue.filter(item => item.action === 'CREATE_EXPENSE')
  const pending = queued.length
  const offline = useNetworkState().isConnected === false
  const dataOwner = useRef<string | undefined>(undefined)
  const [canWrite, setCanWrite] = useState(true)
  const canKeepBooks = role !== 'tradie'
  const canSeeTax = !offline && canWrite && (role === 'owner' || role === null)
  const [taxSubtitle, setTaxSubtitle] = useState<string>()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const deleting = useRef(new Set<string>())
  const receiptBusy = useRef(false)
  const firstFocus = useRef(true)
  const request = useRef(0)

  const load = useCallback(async (isRefresh = false) => {
    const owner = snapshotOwner()
    const current = ++request.current
    setLoadingMore(false)
    if (offline) {
      const cached = snapshot<{ canWrite: boolean; expenses: Expense[] }>('expenses')
      setCanWrite(cached?.canWrite !== false)
      setExpenses(cached?.expenses ?? [])
      setNextCursor(null)
      setRefreshing(false)
      setState('ready')
      return
    }
    if (isRefresh) setRefreshing(true)
    else setState('loading')
    try {
      const res = (await api.get(`/earnings/expenses?limit=${PAGE}`)) as any
      if (current !== request.current || owner !== snapshotOwner()) return
      dataOwner.current = owner
      setCanWrite(res.data.canWrite !== false)
      setExpenses(res.data.expenses)
      setNextCursor(res.data.nextCursor)
      setState('ready')
    } catch {
      if (current !== request.current) return
      if (!isRefresh) setState('error')
      else Alert.alert('Couldn’t refresh expenses', 'Pull down to try again.')
    } finally {
      if (current === request.current) setRefreshing(false)
    }
  }, [offline])

  useEffect(() => {
    if (!offline && canKeepBooks && state === 'ready') {
      saveSnapshot(dataOwner.current, 'expenses', { canWrite, expenses })
    }
  }, [canKeepBooks, canWrite, expenses, offline, state])

  // Tax report row subtitle: this financial year's BAS estimate (owner only). Quiet on failure:
  // the row keeps its plain subtitle and the report itself shows any error.
  const loadTaxSubtitle = useCallback(async () => {
    try {
      const res = (await api.get('/earnings/tax-report?period=year')) as any
      setTaxSubtitle(taxRowSubtitle(res?.data))
    } catch {
      setTaxSubtitle(undefined)
    }
  }, [])

  useEffect(() => {
    if (canKeepBooks) load(false)
  }, [canKeepBooks, load, pending])

  useEffect(() => {
    if (canSeeTax) loadTaxSubtitle()
  }, [canSeeTax, loadTaxSubtitle])

  // Coming back from Add expense: read the list again (the first focus is the mount above).
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        if (firstFocus.current) {
          firstFocus.current = false
          return
        }
        if (canKeepBooks) load(false)
        if (canSeeTax) loadTaxSubtitle()
      }),
    [navigation, canKeepBooks, canSeeTax, load, loadTaxSubtitle],
  )

  const onRefresh = useCallback(() => {
    if (canKeepBooks) load(state === 'ready')
    if (canSeeTax) loadTaxSubtitle()
  }, [canKeepBooks, canSeeTax, state, load, loadTaxSubtitle])

  const loadMore = async () => {
    if (!nextCursor || loadingMore || refreshing) return
    // A refresh or a new focus supersedes a slower page from the previous list.
    const current = ++request.current
    setLoadingMore(true)
    try {
      const res = (await api.get(`/earnings/expenses?limit=${PAGE}&cursor=${encodeURIComponent(nextCursor)}`)) as any
      if (current !== request.current) return
      setExpenses((previous) => [...previous, ...res.data.expenses])
      setNextCursor(res.data.nextCursor)
    } catch {
      if (current !== request.current) return
      AccessibilityInfo.announceForAccessibility('Couldn’t load more expenses.')
      Alert.alert('Couldn’t load more expenses', 'Check your connection and try again.')
    } finally {
      if (current === request.current) setLoadingMore(false)
    }
  }

  const confirmDelete = useCallback((expense: Expense) => {
    Alert.alert('Delete expense?', `${expenseName(expense)}. It will be removed from your tax report.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (deleting.current.has(expense.id)) return
          deleting.current.add(expense.id)
          try {
            await api.delete(`/earnings/expenses/${expense.id}`)
            setExpenses((current) => current.filter((item) => item.id !== expense.id))
            if (canSeeTax) loadTaxSubtitle()
            AccessibilityInfo.announceForAccessibility(`Deleted expense from ${expense.supplier}.`)
          } catch (err: any) {
            Alert.alert('Couldn’t delete this expense', err?.message || 'Check your connection and try again.')
          } finally {
            deleting.current.delete(expense.id)
          }
        },
      },
    ])
  }, [canSeeTax, loadTaxSubtitle])

  const onReceipt = useCallback(async (expense: Expense) => {
    if (receiptBusy.current) return
    receiptBusy.current = true
    try {
      if (expense.hasReceipt) {
        const result = await api.get(`/earnings/expenses/${expense.id}/receipt`)
        await openPrivateFile(result.data.url)
      } else {
        const file = await chooseReceipt()
        if (!file) return
        await attachReceipt(expense.id, file, profile?.id ? { 'X-Expected-Profile-Id': profile.id } : {})
        setExpenses(rows => rows.map(row => row.id === expense.id ? { ...row, hasReceipt: true } : row))
        AccessibilityInfo.announceForAccessibility('Receipt attached.')
      }
    } catch (err) {
      Alert.alert(expense.hasReceipt ? 'Couldn’t open receipt' : 'Couldn’t attach receipt',
        err instanceof Error ? err.message : 'Try again.')
    } finally {
      receiptBusy.current = false
    }
  }, [profile?.id])

  const rows = useMemo(
    () => grouped([...expenses].sort(byDateDesc), expense => expense.spentOn),
    [expenses],
  )
  const now = new Date()
  const monthKey = format(now, 'yyyy-MM')
  // Wait for the final page so a partial sum never looks like a full month (ADR-0051).
  const complete = !offline && state === 'ready' && nextCursor === null && !pending
  const { monthTotal, monthGst } = useMemo(() => {
    let total = 0
    let gst = 0
    if (complete) {
      for (const expense of expenses) {
        if (!expense.spentOn.startsWith(monthKey)) continue
        total += expense.amountCents
        gst += expense.gstCents
      }
    }
    return { monthTotal: total, monthGst: gst }
  }, [complete, expenses, monthKey])

  const renderRow = useCallback(({ item, index }: { item: Expense | Heading; index: number }) => {
    if ('heading' in item) {
      return <GroupHeading item={{ ...item, heading: formatSpentOn(item.heading, new Date()) }} />
    }
    const next = rows[index + 1]
    return <ExpenseRow expense={item} divider={!!next && !('heading' in next)} onDelete={confirmDelete}
      offline={offline} canWrite={canWrite} onReceipt={onReceipt} />
  }, [rows, confirmDelete, canWrite, offline, onReceipt])

  const header = (
    <NavHeader
      title="Expenses"
      leadingLabel="Back to Account"
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={navigation.goBack}
    />
  )

  if (!canKeepBooks) {
    return (
      <Screen
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={header}
        footer={<HomeIndicatorSpace />}
      >
        <EmptyState title="Expenses" message="Only the business owner or a manager can record expenses." icon="lock" />
      </Screen>
    )
  }

  const taxSubtitleText = taxSubtitle ?? TAX_ROW_FALLBACK
  const countLabel = complete ? `${expenses.length} ${expenses.length === 1 ? 'expense' : 'expenses'}` : 'Recent'

  const showRows = state === 'ready' && (expenses.length > 0 || !!nextCursor)
  const listHeader = offline || canSeeTax || showRows || pending || !canWrite ? (
    <View style={[styles.header, !showRows && canSeeTax && styles.emptyGap]}>
      {!canWrite && <AppText tone="muted">Previous expenses are read-only. Solo includes new expenses and tax reports.</AppText>}
      {offline && <AppText tone="muted">Offline · Showing expenses saved on this phone.</AppText>}
      {pending > 0 && (
        <AppText accessibilityLiveRegion="polite" tone="muted">
          {`${pending} ${pending === 1 ? 'expense' : 'expenses'} saved on this phone. Totals update after sync.`}
        </AppText>
      )}
      {queued.map(({ id, payload }) => (
        <AppText key={id} variant="bodySm" tabular>
          {`${payload.supplier} · ${formatAUD(payload.amountCents)} · Waiting to sync`}
        </AppText>
      ))}
      {complete && expenses.length > 0 ? (
        <MoneyTotal
          label={`${format(now, 'MMMM')} so far`}
          amount={formatAUD(monthTotal)}
          detail={monthGst > 0 ? `${formatAUD(monthGst)} GST you can claim` : undefined}
        />
      ) : null}

      {canSeeTax ? (
        <Card
          tone="surface"
          padding="sm"
          style={styles.taxRow}
          onPress={() => navigation.navigate('TaxReport')}
          accessibilityLabel={`Tax report, ${taxSubtitleText}`}
          accessibilityHint="Opens the BAS estimate"
        >
          <View style={styles.iconBadge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="chart" size={20} color={colors.ctaTintText} />
          </View>
          <View style={styles.taxText}>
            <AppText variant="bodySm" weight="600">
              Tax report
            </AppText>
            <AppText variant="caption" tone="muted">
              {taxSubtitleText}
            </AppText>
          </View>
          <Icon name="chevronRight" size={20} color={colors.textSubtle} />
        </Card>
      ) : null}
      {showRows ? <SectionLabel label={countLabel} /> : null}
    </View>
  ) : null

  const empty = state === 'loading' ? (
    <SkeletonList rows={4} accessibilityLabel="Loading expenses" />
  ) : state === 'error' ? (
    <EmptyState
      title="Couldn’t load expenses"
      message="Check your connection and try again."
      actionLabel="Try again"
      onActionPress={() => load(false)}
    />
  ) : !offline && !nextCursor && canWrite && !pending ? (
    <EmptyState
      title="No expenses yet"
      message="Add receipts as you go. They count towards GST on expenses in your tax report."
      actionLabel="Add expense"
      onActionPress={() => navigation.navigate('AddExpense')}
    />
  ) : null

  return (
    <Screen
      padded={false}
      header={header}
      footer={!canWrite ? (
        role === 'owner' ? <ScreenFooter divider>
          <Button label="View Solo plan" onPress={() => navigation.navigate('BillingPlan')} style={styles.action} />
        </ScreenFooter> : <HomeIndicatorSpace />
      ) : (
        <ScreenFooter divider>
          <Button
            label="Add expense"
            size="sm"
            wrapLabel
            style={styles.action}
            fullWidth
            icon="plus"
            onPress={() => navigation.navigate('AddExpense')}
          />
        </ScreenFooter>
      )}
    >
      <FlatList
        data={state === 'ready' ? rows : []}
        keyExtractor={item => item.id}
        renderItem={renderRow}
        windowSize={7}
        initialNumToRender={14}
        // Preserve the reading position when the last page inserts the monthly total.
        // At the top, anchoring the loading placeholder would scroll past that total.
        maintainVisibleContentPosition={scrollHeader.scrolled && state === 'ready' ? KEEP_VISIBLE_ROW : undefined}
        contentContainerStyle={[styles.content, width < 360 && styles.narrow]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={scrollHeader.onScroll}
        scrollEventThrottle={scrollHeader.scrollEventThrottle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={empty}
        ListFooterComponent={showRows ? (
          <View style={styles.section}>
            {nextCursor ? (
              <Button
                label="Load more"
                variant="secondary"
                size="md"
                loading={loadingMore}
                accessibilityLabel="Load more expenses"
                onPress={loadMore}
                style={styles.more}
              />
            ) : null}
            <AppText variant="caption" tone="muted" style={styles.note}>
              GST on expenses is worked out by TradieKite from what you enter. Guide only, not tax advice.
            </AppText>
          </View>
        ) : null}
      />
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  narrow: { paddingHorizontal: t.space.m },
  content: { paddingHorizontal: t.size.screenPadding, paddingVertical: t.space.ml },
  header: { gap: t.space.m, paddingBottom: t.space.s },
  emptyGap: { paddingBottom: t.space.m },
  section: { gap: t.space.s, paddingTop: t.space.s },
  taxRow: {
    borderRadius: t.radius.card,
    minHeight: t.size.row,
    paddingHorizontal: t.space.m,
    paddingVertical: t.space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { minHeight: 48 },
  deleteButton: { width: 48, height: 48 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingVertical: t.space.s },
  divider: { borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  details: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  info: { flexGrow: 1, flexBasis: 108 },
  taxText: { flex: 1, minWidth: 0, gap: 1 },
  amountCol: { marginLeft: 'auto', maxWidth: '100%', alignItems: 'flex-end', gap: 1 },
  more: { marginTop: t.space.xs },
  note: { marginTop: t.space.xs },
}))
