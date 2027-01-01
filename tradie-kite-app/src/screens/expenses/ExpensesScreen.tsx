import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, FlatList, Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ExpenseCategory } from '@tradiemate/contracts'
import { format, isValid, parseISO } from 'date-fns'
import {
  AppText,
  Button,
  EmptyState,
  Icon,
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
import { compactGroups, type Heading } from '../../components/shared/activity'
import { GroupHeading } from '../../components/shared/ActivityFilters'
import { MoneyPair, MoneyTotal } from '../../components/shared/MoneyTotal'
import { HomeIndicatorSpace } from '../../components/shared/HomeIndicatorSpace'
import api from '../../services/apiService'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useAuthStore } from '../../store/auth.store'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { snapshot, saveSnapshot, snapshotOwner } from '../../offline/snapshots'
import { i18n, useAppTranslation } from '../../i18n'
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

const spentDate = (spentOn: string, chinese: boolean) =>
  format(parseISO(spentOn), chinese ? 'yyyy年M月d日' : 'd MMM yyyy')

const expenseName = (e: Expense, date: string) => `${e.supplier}, ${formatAUD(e.amountCents)}, ${date}`

/** Newest spend first (board), then newest entry for the same day. */
const byDateDesc = (a: Expense, b: Expense) =>
  b.spentOn.localeCompare(a.spentOn) || b.createdAt.localeCompare(a.createdAt)

/** "FY 2025-26 · GST to pay $3,359.00" from the financial-year BAS estimate; undefined when there is none. */
export function taxRowSubtitle(report: YearReport | null | undefined): string | undefined {
  if (!report || report.empty || !report.bas || typeof report.from !== 'string') return undefined
  const start = Number(report.from.slice(0, 4))
  const cents = report.bas.basGstToPayCents
  if (!Number.isFinite(start) || !Number.isFinite(cents)) return undefined
  let fy = `FY ${start}-${String(start + 1).slice(2)}`
  if (report.bas.from && report.bas.to) {
    const from = parseISO(report.bas.from)
    const to = parseISO(report.bas.to)
    if (!isValid(from) || !isValid(to)) return undefined
    fy = i18n.language === 'zh-Hans'
      ? `${format(from, 'yyyy年M月')}–${format(to, 'yyyy年M月')}`
      : `${format(from, 'MMM')}–${format(to, 'MMM yyyy')}`
  }
  return i18n.t(cents < 0 ? 'expenses.refund' : 'expenses.payable', { period: fy, amount: formatAUD(Math.abs(cents)) })
}

const ExpenseRow = React.memo(function ExpenseRow({
  expense, inlineDate, onDelete, onReceipt, canWrite, offline, stacked,
}: {
  expense: Expense
  inlineDate: boolean
  stacked: boolean
  canWrite: boolean
  offline: boolean
  onReceipt: (expense: Expense) => void
  onDelete: (expense: Expense) => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const { t, isChinese } = useAppTranslation()
  const [focus, setFocus] = useState<'receipt' | 'delete' | null>(null)
  const date = spentDate(expense.spentOn, isChinese)
  const name = expenseName(expense, date)
  const category = t(`expenses.category_${expense.category ?? 'OTHER'}`)
  const gst = expense.gstCents > 0 ? `GST ${formatAUD(expense.gstCents)}` : null
  const receipt = !offline && (expense.hasReceipt || canWrite) && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(expense.hasReceipt ? 'expenses.view' : 'expenses.attach', { name })}
      onPress={() => onReceipt(expense)}
      onFocus={() => setFocus('receipt')}
      onBlur={() => setFocus(null)}
      style={({ pressed }) => [styles.icon, focus === 'receipt' && styles.focus, pressed && styles.pressed]}
    >
      {expense.hasReceipt ? (
        <Icon name="receipt" color={colors.accentText} />
      ) : (
        <Svg width={21} height={21} viewBox="0 0 24 24" accessible={false}>
          <Path d="M13 3H5V21H19V9L13 3V9H19M9 15H15M12 12V18"
            stroke={colors.textMuted} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      )}
    </Pressable>
  )
  const remove = !offline && canWrite && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('expenses.remove', { name })}
      onPress={() => onDelete(expense)}
      onFocus={() => setFocus('delete')}
      onBlur={() => setFocus(null)}
      style={({ pressed }) => [styles.icon, focus === 'delete' && styles.focus, pressed && styles.pressed]}
    >
      <Icon name="trash" size={20} color={colors.textMuted} />
    </Pressable>
  )
  return (
    <View style={[styles.entry, !stacked && styles.horizontal]}>
      {!stacked && receipt}
      <View
        style={!stacked && styles.grow}
        accessible
        accessibilityLabel={[name, category, expense.jobTitle, gst].filter(Boolean).join(', ')}
      >
        <View style={[styles.details, stacked && styles.stackedDetails]}>
          <View style={!stacked && styles.info}>
            <AppText variant="bodyStrong">{expense.supplier}</AppText>
            <AppText variant="caption" tone="muted">
              {inlineDate ? `${category} · ${date}` : category}
            </AppText>
          </View>
          <View style={[styles.amountCol, stacked && styles.stackedAmount]}>
            <AppText variant="navTitle" tabular>{formatAUD(expense.amountCents)}</AppText>
            {gst && <AppText variant="caption" tone="muted" tabular>{gst}</AppText>}
          </View>
        </View>
        {expense.jobTitle ? <AppText variant="caption" tone="muted">{expense.jobTitle}</AppText> : null}
      </View>
      {stacked && receipt ? <View style={styles.horizontal}>{receipt}{remove}</View> : remove}
    </View>
  )
})

/** Only show cached expenses for the current account, business and profile. Totals require live data. */
export function ExpensesScreen(props: Props) {
  const owner = useAuthStore(s => [s.tradieId, s.profileContext?.activeProfile?.orgId, s.profileContext?.activeProfile?.id].join(':'))
  return <ExpenseList key={owner} {...props} />
}

function ExpenseList({ navigation }: Props) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const { t, isChinese } = useAppTranslation()
  const stacked = width < 360 || fontScale > 1.2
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
  const [taxReport, setTaxReport] = useState<YearReport>()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'cached' | 'error'>('loading')
  const ready = state === 'ready' || (state === 'cached' && offline)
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
      setState('cached')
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
      else Alert.alert(i18n.t('expenses.refreshError'), i18n.t('expenses.pull'))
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
      setTaxReport(res?.data)
    } catch {
      setTaxReport(undefined)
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
      Alert.alert(t('expenses.moreError'), t('read.retryMessage'))
    } finally {
      if (current === request.current) setLoadingMore(false)
    }
  }

  const confirmDelete = useCallback((expense: Expense) => {
    const name = expenseName(expense, spentDate(expense.spentOn, isChinese))
    Alert.alert(t('expenses.confirm'), t('expenses.confirmBody', { name }), [
      { text: t('expenses.cancel'), style: 'cancel' },
      {
        text: t('expenses.delete'),
        style: 'destructive',
        onPress: async () => {
          if (deleting.current.has(expense.id)) return
          deleting.current.add(expense.id)
          try {
            await api.delete(`/earnings/expenses/${expense.id}`)
            setExpenses((current) => current.filter((item) => item.id !== expense.id))
            if (canSeeTax) loadTaxSubtitle()
            AccessibilityInfo.announceForAccessibility(t('expenses.deleted', { supplier: expense.supplier }))
          } catch (err: any) {
            Alert.alert(t('expenses.deleteError'), err?.message || t('read.retryMessage'))
          } finally {
            deleting.current.delete(expense.id)
          }
        },
      },
    ], { cancelable: true })
  }, [canSeeTax, loadTaxSubtitle, t, isChinese])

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
        AccessibilityInfo.announceForAccessibility(t('expenses.attached'))
      }
    } catch (err) {
      Alert.alert(t(expense.hasReceipt ? 'expenses.viewError' : 'expenses.attachError'),
        err instanceof Error ? err.message : t('read.retry'))
    } finally {
      receiptBusy.current = false
    }
  }, [profile?.id, t])

  const { rows, singletonIds } = useMemo(
    () => compactGroups([...expenses].sort(byDateDesc), expense => expense.spentOn),
    [expenses],
  )
  const now = new Date()
  const today = format(now, 'yyyy-MM-dd')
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

  const renderRow = useCallback(({ item }: { item: Expense | Heading }) => {
    if ('heading' in item) {
      const date = spentDate(item.heading, isChinese)
      const heading = item.heading === today ? `${t('jobs.today')} · ${date}` : date
      return <GroupHeading compact item={{ ...item, heading }} countLabel={t('expenses.count', { count: item.count })} />
    }
    return <ExpenseRow expense={item} inlineDate={singletonIds.has(item.id)} stacked={stacked} onDelete={confirmDelete}
      offline={offline} canWrite={canWrite} onReceipt={onReceipt} />
  }, [singletonIds, stacked, confirmDelete, canWrite, offline, onReceipt, isChinese, today, t])

  const header = (
    <NavHeader
      title={t('expenses.title')}
      leadingLabel={t('expenses.back')}
      divider="onScroll"
      scrolled={scrollHeader.scrolled}
      onLeadingPress={navigation.goBack}
    />
  )

  if (!canKeepBooks) {
    return (
      <Screen
        key={fontScale}
        contentStyle={[styles.content, width < 360 && styles.narrow]}
        header={header}
        footer={<HomeIndicatorSpace />}
      >
        <EmptyState title={t('expenses.title')} message={t('expenses.locked')} icon="lock" />
      </Screen>
    )
  }

  const taxSubtitleText = taxRowSubtitle(taxReport) ?? t('expenses.taxHelp')
  const month = t('expenses.month', { month: format(now, isChinese ? 'M月' : 'MMMM') })

  const showRows = ready && (expenses.length > 0 || !!nextCursor)
  const listHeader = offline || canSeeTax || showRows || pending || !canWrite ? (
    <View style={[styles.header, !showRows && canSeeTax && styles.emptyGap]}>
      {!canWrite && <AppText tone="muted">{t('expenses.readOnly')}</AppText>}
      {offline && <AppText tone="muted">{t('expenses.offline')}</AppText>}
      {pending > 0 && (
        <AppText accessibilityLiveRegion="polite" tone="muted">
          {t('expenses.pending', { count: pending })}
        </AppText>
      )}
      {queued.map(({ id, payload }) => (
        <AppText key={id} variant="bodySm" tabular>
          {`${payload.supplier} · ${formatAUD(payload.amountCents)} · ${t('jobs.sync')}`}
        </AppText>
      ))}
      {complete && expenses.length > 0 && (monthGst > 0 ? (
        <MoneyPair
          plain
          first={{ label: month, amount: formatAUD(monthTotal) }}
          second={{ label: t('expenses.claimable'), amount: formatAUD(monthGst) }}
        />
      ) : (
        <MoneyTotal label={month} amount={formatAUD(monthTotal)} />
      ))}

      {canSeeTax ? (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.taxRow, pressed && styles.pressed]}
          onPress={() => navigation.navigate('TaxReport')}
          accessibilityLabel={`${t('expenses.tax')}, ${taxSubtitleText}`}
          accessibilityHint={t('expenses.taxHint')}
        >
          <View style={styles.taxText}>
            <AppText variant="bodyStrong">{t('expenses.tax')}</AppText>
            <AppText variant="label" tone="muted">{taxSubtitleText}</AppText>
          </View>
          <Icon name="chevronRight" size={20} color={colors.textSubtle} />
        </Pressable>
      ) : null}
      {showRows && !complete ? <SectionLabel label={t('expenses.recent')} /> : null}
    </View>
  ) : null

  const empty = state === 'loading' || (state === 'cached' && !offline) ? (
    <SkeletonList rows={4} accessibilityLabel={t('read.loading', { label: t('expenses.list') })} />
  ) : state === 'error' ? (
    <EmptyState
      title={t('read.failed', { label: t('expenses.list') })}
      message={t('read.retryMessage')}
      actionLabel={t('read.retry')}
      onActionPress={() => load(false)}
    />
  ) : !offline && !nextCursor && canWrite && !pending ? (
    <EmptyState
      title={t('expenses.empty')}
      message={t('expenses.emptyHelp')}
    />
  ) : null

  return (
    <Screen
      key={fontScale}
      padded={false}
      header={header}
      footer={!canWrite ? (
        role === 'owner' ? <ScreenFooter divider>
          <Button label={t('expenses.plan')} onPress={() => navigation.navigate('BillingPlan')} style={styles.action} />
        </ScreenFooter> : <HomeIndicatorSpace />
      ) : (
        <ScreenFooter divider>
          <Button
            label={t('expenses.add')}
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
        accessibilityLabel={complete ? t('expenses.count', { count: expenses.length }) : undefined}
        data={ready ? rows : []}
        keyExtractor={item => item.id}
        renderItem={renderRow}
        windowSize={7}
        initialNumToRender={14}
        // Preserve the reading position when the last page inserts the monthly total.
        // At the top, anchoring the loading placeholder would scroll past that total.
        maintainVisibleContentPosition={scrollHeader.scrolled && ready ? KEEP_VISIBLE_ROW : undefined}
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
                label={t('expenses.more')}
                variant="secondary"
                size="md"
                loading={loadingMore}
                accessibilityLabel={t('expenses.loadMore')}
                onPress={loadMore}
                style={styles.more}
              />
            ) : null}
            <AppText variant="caption" tone="muted" style={styles.note}>
              {t('expenses.note')}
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
  header: { gap: t.space.s, paddingBottom: t.space.s },
  emptyGap: { paddingBottom: t.space.m },
  section: { gap: t.space.s, paddingTop: t.space.s },
  pressed: { backgroundColor: t.colors.fill },
  taxRow: {
    borderRadius: t.radius.card, paddingHorizontal: t.space.sm, borderWidth: 1,
    borderColor: t.colors.hairline,
    minHeight: t.size.row,
    paddingVertical: t.space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.sm,
  },
  action: { minHeight: 48 },
  icon: { width: 48, height: 48, borderRadius: t.radius.control, alignItems: 'center', justifyContent: 'center' },
  focus: { borderWidth: 2, borderColor: t.colors.accentText },
  entry: {
    paddingVertical: t.space.sm, paddingHorizontal: t.space.xs, marginVertical: t.space.xs,
    borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.card,
  },
  horizontal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grow: { flex: 1 },
  details: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  info: { flexGrow: 1, flexBasis: 112, gap: t.space.xs },
  stackedDetails: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  stackedAmount: { marginLeft: 0, alignItems: 'flex-start' },
  taxText: { flex: 1, minWidth: 0, gap: 1 },
  amountCol: { marginLeft: 'auto', maxWidth: '100%', alignItems: 'flex-end', gap: t.space.xs },
  more: { marginTop: t.space.xs },
  note: { marginTop: t.space.xs },
}))
