import { ActionSheet } from '../../components/shared/ActionSheet'
import { ActivityFilters, GroupHeading } from '../../components/shared/ActivityFilters'
import {
  compactGroups,
  matchesPeriod,
  type Period,
  type Heading,
} from '../../components/shared/activity'
import { useAppTranslation } from '../../i18n'
import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  View,
  useWindowDimensions,
} from 'react-native'
import { addWeeks, startOfDay, startOfWeek, format } from 'date-fns'
import { fromZonedTime } from 'date-fns-tz'
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  LargeTitle,
  Screen,
  SearchField,
  SkeletonList,
  SkeletonStatStrip,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { MoneyPair } from '../../components/shared/MoneyTotal'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useWorkDay } from '../../hooks/useWorkDay'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { paymentParams, pendingCashIds } from './cashPayment'
import { queuedInvoices } from '../../offline/repositories/invoiceRepository'
import { snapshot } from '../../offline/snapshots'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useListShortcut } from '../../hooks/useListShortcut'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { formatAUD } from '../../utils/gst'
import { readInvoices } from '../../services/invoiceListRead'
import { invoiceStatusDisplay, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'
import { invoiceBalance, invoiceDisplayAmount } from './invoiceBalance'
import { invoiceDate, invoiceDateLine } from './invoiceDateLine'
import { useInvoiceScrollDivider } from './useInvoiceScrollDivider'

type InvoiceTab = 'unpaid' | 'paid' | 'drafts' | 'voided'

const INVOICE_TABS: InvoiceTab[] = ['unpaid', 'paid', 'drafts', 'voided']

const InvoiceDraftEntry = __DEV__
  ? (require('./debug/InvoiceDraftEntry') as typeof import('./debug/InvoiceDraftEntry')).InvoiceDraftEntry
  : null

async function savedInvoices() {
  return snapshot<Invoice[]>('invoices')
}

interface InvoiceRowProps {
  invoice: Invoice
  now: Date
  searching: boolean
  single: boolean
  largeText: boolean
  onPress: () => void
  cashQueued: boolean
  onAction: () => void
}

function InvoiceRow({ invoice, now, searching, single, largeText, onPress, cashQueued, onAction }: InvoiceRowProps) {
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const { invoiceNumber, customerName, jobTitle } = invoice
  const title = customerName || jobTitle || invoiceNumber
  const secondaryJob = customerName && jobTitle ? jobTitle : null
  const overdue = !cashQueued && invoice.status === 'OVERDUE'
  const collectible = !cashQueued && (overdue || invoice.status === 'SENT') && invoiceBalance(invoice) > 0
  const hasAction = collectible || cashQueued
  const missingDue = collectible && !invoice.dueAt ? t('invoices.noDue') : null
  const paidDate = invoice.status === 'PAID' && !!invoice.paidAt
  const dateLine = invoiceDateLine(invoice, t, language)
  const status = invoiceStatusDisplay(invoice, now, t, 'list')
  const amount = formatAUD(invoiceDisplayAmount(invoice))
  const stacked = largeText || amount.length > 11
  const sideBySide = collectible && !stacked
  const reference = title === invoiceNumber ? null : invoiceNumber
  const details = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: [
      title, overdue && status.label, secondaryJob, reference, amount,
      !overdue && !paidDate && !cashQueued && status.label, missingDue, dateLine,
    ]
      .filter(Boolean)
      .join(', '),
    accessibilityHint: t('invoices.open'),
    onPress,
  }

  const draft = invoice.status === 'DRAFT'
  // Keep the original creation date when no due date is available.
  const inlineDate = single || searching || overdue
  const showStatusBelow = invoice.status === 'SENT'
    ? searching || !!missingDue
    : !overdue && !(paidDate && inlineDate)
  const metadata = [
    reference,
    inlineDate && missingDue,
    (inlineDate || missingDue) && dateLine,
  ].filter(Boolean).join(' · ')
  const [focus, setFocus] = useState<'details' | 'collect' | null>(null)
  const price = (
    <AppText variant="navTitle" style={styles.price} tabular>
      {amount}
    </AppText>
  )
  const referenceLine = metadata ? (
    <AppText variant="caption" tone="muted">
      {metadata}
    </AppText>
  ) : null
  const statusLine = !cashQueued && showStatusBelow && (
    <AppText variant={collectible ? 'caption' : 'label'} weight="600">
      {status.label}
    </AppText>
  )

  return (
    <View style={[styles.invoice, sideBySide && styles.invoiceColumns]}>
      <Pressable
        {...details}
        onFocus={() => setFocus('details')}
        onBlur={() => setFocus(null)}
        style={({ pressed }) => [
          styles.details,
          sideBySide && styles.columnDetails,
          focus === 'details' && styles.focus,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={stacked ? styles.stacked : styles.row}>
          {overdue ? (
            <View style={styles.overdueTitle}>
              <AppText variant="navTitle">{title}</AppText>
              <View style={styles.overdueNotice}>
                <Icon name="clock" size={14} color={colors.dangerText} />
                <AppText variant="caption" weight="600" tone="danger" style={styles.shrink}>
                  {status.label}
                </AppText>
              </View>
            </View>
          ) : (
            <AppText variant="navTitle" style={!stacked && styles.flex}>
              {title}
            </AppText>
          )}
          {!sideBySide && price}
        </View>
        {secondaryJob ? (
          <AppText variant="label" tone="muted">
            {secondaryJob}
          </AppText>
        ) : null}
        {hasAction ? (
          <View style={styles.paymentTerms}>
            {referenceLine}
            {statusLine}
          </View>
        ) : (
          <View style={stacked ? styles.stacked : styles.row}>
            <View style={[styles.metadata, !stacked && styles.flex]}>
              {statusLine}
              {referenceLine}
            </View>
            {draft ? (
              <AppText variant="label" weight="600" tone="accent">
                {t('invoices.review')}
              </AppText>
            ) : null}
          </View>
        )}
      </Pressable>
      {hasAction ? (
        <View style={sideBySide ? styles.paymentColumn : undefined}>
          {sideBySide && (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {price}
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              cashQueued ? t('fieldInvoice.cashWaiting') : t('invoices.collectFor', { number: invoiceNumber }),
              cashQueued && invoiceNumber,
              title !== invoiceNumber && title,
              amount,
            ]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint={cashQueued ? t('fieldInvoice.viewSync') : t('invoices.payment')}
            onPress={onAction}
            onFocus={() => setFocus('collect')}
            onBlur={() => setFocus(null)}
            style={({ pressed }) => [
              styles.collect,
              !sideBySide && styles.stackedCollect,
              focus === 'collect' && styles.focus,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.collectContent}>
              <Icon name={cashQueued ? 'sync' : 'card'} size={16} color={colors.ctaTintText} />
              <AppText variant="caption" weight="600" tone="ctaTint" style={styles.shrink}>
                {cashQueued ? t('fieldInvoice.cashWaiting') : t('invoices.collect')}
              </AppText>
            </View>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

// The overview scrolls away. The first list cell keeps the filters within reach.
type InvoiceListRow = 'filters' | 'results' | Invoice | Heading

export function InvoiceListScreen({ navigation, route }: any) {
  const { colors } = useTheme()
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const { fontScale, width } = useWindowDimensions()
  const largeText = fontScale > 1.25 || width < 360
  const listRef = useRef<FlatList<InvoiceListRow>>(null)
  const searchButton = useRef<View>(null)
  const { scrollToTop, scrollEventThrottle } = useScrollHeader()
  const { onScroll, divider } = useInvoiceScrollDivider()
  const { paddingBottom } = useDockLayout()
  useTabScrollToTop(navigation, listRef, scrollToTop)
  const [tab, setTab] = useState<InvoiceTab>('unpaid')
  const [period, setPeriod] = useState<Period>({ kind: 'all' })
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { queue = [], resolveId } = useOfflineQueue()
  const read = useScreenRead(navigation, readInvoices, savedInvoices)
  useRefreshAfterSync(queue.length, read)
  // Queue removal starts a refresh. Keep the lock on the old rows through a failed or pending read.
  const pendingCash = pendingCashIds(queue, resolveId)
  const previous = useRef<{ owner: string; data?: Invoice[]; ids: Set<string> } | null>(null)
  if (previous.current && previous.current.owner === read.owner && (previous.current.data === read.data || read.failed)) {
    previous.current.ids.forEach(id => pendingCash.add(resolveId?.(id) ?? id))
  }
  useLayoutEffect(() => {
    previous.current = { owner: read.owner, data: read.data, ids: pendingCash }
  })

  const queued = queue.some(item => item.action === 'CREATE_INVOICE') ? queuedInvoices(queue) : []
  // Server rows supersede an offline draft as soon as its scoped alias resolves.
  const invoices = !queued.length ? read.data ?? [] : Array.from(new Map([...queued, ...(read.data ?? [])].map(row =>
    [resolveId?.(row.id) ?? row.id, row] as const,
  )).values())

  const handlePressInvoice = (invoice: Invoice, checkCash: boolean) => {
    // A sync acknowledgement can remove the queue item before this stale row refreshes.
    navigation.navigate('InvoiceDetail', { invoice, ...(checkCash && { checkCash: true }) })
  }

  const handleQuickCollect = (invoice: Invoice) => {
    navigation.navigate('Payment', paymentParams(invoice))
  }

  // Money the customer has been asked for: sent or overdue. Drafts are not issued yet.
  const totalToCollect = invoices
    .filter(inv => inv.status === 'SENT' || inv.status === 'OVERDUE')
    .reduce((sum, inv) => sum + invoiceBalance(inv), 0)

  // Earnings use Sydney's Monday. Invoice filters follow the issuing organisation.
  const { now: reportNow } = useWorkDay()
  const sydney = 'Australia/Sydney'
  const monday = startOfWeek(invoiceDate(reportNow, sydney), { weekStartsOn: 1 })
  const weekStart = fromZonedTime(monday, sydney).getTime()
  const nextWeekStart = fromZonedTime(addWeeks(monday, 1), sydney).getTime()
  const paidThisWeek = invoices
    .filter(inv => {
      if (inv.status !== 'PAID' || !inv.paidAt) return false
      const paidAt = Date.parse(inv.paidAt)
      return paidAt >= weekStart && paidAt < nextWeekStart
    })
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const now = new Date()
  const q = search.trim().toLowerCase()
  const dateFor = (inv: Invoice) =>
    tab === 'paid' ? inv.paidAt : tab === 'unpaid' ? inv.dueAt : inv.createdAt
  const matchesSearch = (inv: Invoice) => !q || [inv.invoiceNumber, inv.customerName, inv.jobTitle]
    .some(value => value?.toLowerCase().includes(q))
  const matchesVoid = !!q && invoices.some(inv => inv.status === 'VOID' && matchesSearch(inv))
  const filteredInvoices = invoices.filter(inv => {
    const matchesTab = tab === 'paid' ? inv.status === 'PAID'
      : tab === 'drafts' ? inv.status === 'DRAFT'
      : tab === 'voided' ? inv.status === 'VOID'
      : inv.status === 'SENT' || inv.status === 'OVERDUE'
    if (!matchesTab || !matchesSearch(inv)) return false
    if (period.kind === 'all') return true
    const date = dateFor(inv)
    return !!date && matchesPeriod(period, invoiceDate(date, inv.timeZone), invoiceDate(now, inv.timeZone))
  })

  const overdueInvoices = filteredInvoices.filter(i => i.status === 'OVERDUE')
  const overdueTotal = overdueInvoices.reduce((sum, i) => sum + invoiceBalance(i), 0)
  const datePrefix = tab === 'paid' ? t('invoices.paid') : tab === 'unpaid' ? t('invoices.due') : t('invoices.created')
  const groupTitle = (key: string) => {
    if (key === 'missing') {
      if (tab === 'paid') return t('invoices.noPayment')
      return tab === 'unpaid' ? t('invoices.noDue') : t('invoices.unknownDate')
    }
    const date = format(Number(key), language === 'zh-Hans' ? 'yyyy年M月d日' : 'd MMM yyyy')
    return `${datePrefix} ${date}`
  }
  const { rows, singletonIds } = compactGroups(
    filteredInvoices.sort((a, b) => {
      const x = dateFor(a),
        y = dateFor(b)
      if (tab === 'unpaid' && a.status !== b.status) return a.status === 'OVERDUE' ? -1 : 1
      if (!x || !y) return Number(!!y) - Number(!!x)
      return (Date.parse(x) - Date.parse(y)) * (tab === 'unpaid' ? 1 : -1)
    }),
    inv => {
      if (inv.status === 'OVERDUE') return 'overdue'
      const date = dateFor(inv)
      return date && Number.isFinite(Date.parse(date)) ? String(startOfDay(invoiceDate(date, inv.timeZone)).getTime()) : 'missing'
    },
  )
  const reset = () => listRef.current?.scrollToOffset({ offset: 0, animated: false })
  const clear = () => {
    setTab('unpaid')
    setPeriod({ kind: 'all' })
    setSearch('')
    reset()
  }

  const [review, setReview] = useState(false)
  const drafts = invoices.filter(row => row.status === 'DRAFT').length
  const unpaid = invoices.filter(row => row.status === 'SENT' || row.status === 'OVERDUE').length
  useListShortcut<'outstanding' | 'review'>(navigation, route?.params, read, shortcut => {
    clear()
    setSearchOpen(false)
    setReview(shortcut === 'review')
    if (shortcut === 'review') {
      if (!read.pending) read.retry()
      return false
    }
  }, [t('invoices.unpaid'), t('invoices.count', { count: filteredInvoices.length })].join(', '))

  const pickReview = React.useCallback((value: 'drafts' | 'unpaid') => {
    setReview(false)
    setTab(value)
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
    if (!read.failed) AccessibilityInfo.announceForAccessibility([
      t('invoices.' + value), t('invoices.count', { count: value === 'drafts' ? drafts : unpaid }),
    ].join(', '))
  }, [read.failed, drafts, unpaid, t])
  const chooseReview = review && !read.pending && (read.failed || (drafts > 0 && unpaid > 0))
  React.useEffect(() => navigation.addListener?.('blur', () => setReview(false)), [navigation])
  useLayoutEffect(() => {
    if (!review || read.pending || chooseReview || navigation.isFocused?.() === false) return
    if (drafts || unpaid) pickReview(drafts ? 'drafts' : 'unpaid')
    else {
      setReview(false)
      Alert.alert(t('today.review'), t('fieldDay.reviewEmpty'))
    }
  }, [review, read.pending, chooseReview, navigation, drafts, unpaid, pickReview, t])
  const reviewOption = (value: 'drafts' | 'unpaid', count: number) => ({
    label: t('invoices.' + value) + (read.failed ? '' : ' · ' + count),
    onPress: () => pickReview(value),
  })

  const viewCompleted = () => navigation.navigate('Jobs', {
    screen: 'JobList', initial: false, pop: true, params: { shortcut: 'completed', owner: read.owner },
  })
  const toggleSearch = () => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false })
    setSearchOpen(!searchOpen)
    if (searchOpen) {
      setSearch('')
      requestAnimationFrame(() => {
        if (searchButton.current) {
          searchButton.current.focus()
          AccessibilityInfo.sendAccessibilityEvent(searchButton.current, 'focus')
        }
      })
    }
  }

  const filtered = tab !== 'unpaid' || period.kind !== 'all'
  const draftEntry = __DEV__ && InvoiceDraftEntry && !searchOpen
    ? <InvoiceDraftEntry navigation={navigation} /> : null
  const inlineDraft = !read.failed && !filtered && filteredInvoices.length > 0 && (width - 48) / fontScale >= 342

  const renderRow = ({ item }: { item: InvoiceListRow }) => {
    if (item === 'filters') {
      return (
        <ActivityFilters
          compact
          trailing={inlineDraft ? draftEntry : null}
          fields={[
            {
              label: t('invoices.status'),
              options: INVOICE_TABS.map(value => ({ value, label: value === 'voided' ? t('shortcuts.voided') : t(`invoices.${value}`) })),
              dateByValue: { unpaid: t('invoices.dueDate'), paid: t('invoices.paymentDate'), drafts: t('invoices.createdDate'), voided: t('invoices.createdDate') },
            },
          ]}
          selection={{ values: [tab], period }}
          searching={!!q}
          onClear={clear}
          onApply={next => {
            setTab(next.values[0] as InvoiceTab)
            setPeriod(next.period)
            reset()
          }}
        />
      )
    }
    if (item === 'results') {
      const count = filteredInvoices.length
      const offerVoided = matchesVoid && tab !== 'voided'
      if (!offerVoided && !filtered && !searchOpen) return null
      return (
        <View>
          {count > 0 || filtered ? (
            <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {t('invoices.count', { count })}
              {!searchOpen && filtered ? ` · ${t('invoices.totals')}` : ''}
            </AppText>
          ) : null}
          {offerVoided ? (
            <Button label={t('shortcuts.seeVoid')} size="sm" wrapLabel variant="secondary"
              style={styles.matchAction} onPress={() => { setTab('voided'); reset() }} />
          ) : null}
          {tab === 'voided' && period.kind !== 'all' ? (
            <Button label={t('shortcuts.clearDates')} size="sm" wrapLabel variant="text"
              style={styles.matchAction} onPress={() => { setPeriod({ kind: 'all' }); reset() }} />
          ) : null}
        </View>
      )
    }
    if ('heading' in item) {
      if (item.heading !== 'overdue') {
        return <GroupHeading compact item={{ ...item, heading: groupTitle(item.heading) }}
          countLabel={t('invoices.count', { count: item.count })} />
      }
      const pastDue = t('invoices.pastDue', { amount: formatAUD(overdueTotal) })
      return (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={t('invoices.overdueCount', { count: item.count, amount: pastDue })}
          style={[styles.row, styles.overdueHeading]}
        >
          <AppText variant="label" weight="600" tone="danger">
            {t('invoices.overdue')} · {item.count}
          </AppText>
          <AppText variant="label" weight="600" tone="danger">
            {pastDue}
          </AppText>
        </View>
      )
    }
    const cashQueued = item.status !== 'PAID' && item.status !== 'VOID' && pendingCash.has(resolveId?.(item.id) ?? item.id)
    return (
      <InvoiceRow
        invoice={item}
        single={singletonIds.has(item.id)}
        now={now}
        searching={!!q}
        largeText={largeText}
        onPress={() => handlePressInvoice(item, cashQueued)}
        cashQueued={cashQueued}
        onAction={() => cashQueued
          ? navigation.navigate('Profile', { screen: 'SyncHealth', initial: false })
          : handleQuickCollect(item)}
      />
    )
  }

  function empty() {
    if (matchesVoid && (tab !== 'voided' || period.kind !== 'all')) return null
    if (q || period.kind !== 'all') {
      return <EmptyState icon="search" title={t('invoices.noMatching')} message={t('invoices.trySearch')}
        actionLabel={t('filters.clear')} onActionPress={clear} />
    }
    if (tab === 'voided') {
      return <EmptyState icon="receipt" title={t('shortcuts.noVoided')} message={t('shortcuts.voidHelp')} />
    }
    if (tab === 'paid') {
      return <EmptyState icon="receipt" title={t('invoices.emptyPaid')} message={t('invoices.paidHelp')} />
    }
    if (!invoices.length || tab === 'drafts') {
      return <EmptyState icon="receipt" title={t(invoices.length ? 'invoices.emptyDrafts' : 'shortcuts.first')}
        message={t('shortcuts.firstHelp')} actionLabel={t('shortcuts.completed')} onActionPress={viewCompleted} />
    }
    const message = drafts ? t('shortcuts.draftHelp')
      : invoices.every(inv => inv.status === 'PAID') ? t('invoices.paidAll') : t('shortcuts.nothingDue')
    return <EmptyState icon="receipt" title={t('invoices.emptyUnpaid')} message={message}
      actionLabel={t(drafts ? 'shortcuts.drafts' : 'shortcuts.completed')}
      onActionPress={drafts ? () => { setTab('drafts'); reset() } : viewCompleted} />
  }

  const hasData = (!!read.data && !read.failed) || invoices.length > 0
  const role = useActiveRole()
  const readStatus = (
    <ReadStatus
      label={t('invoices.list')}
      read={read}
      saved={invoices.length > 0}
      skeleton={<SkeletonList rows={5} accessibilityLabel={t('invoices.loading')} />}
    />
  )

  return (
    <Screen key={fontScale} padded={false}>
      <View style={[styles.pinnedHeader, width < 360 && styles.narrow]}>
        <LargeTitle
          headingRef={read.headingRef}
          title={t('tabs.Invoices')}
          right={
            <View style={styles.row}>
              {(role === 'owner' || role === 'manager') && !searchOpen ? (
                <Button
                  label={t('quotes.title')}
                  size="sm"
                  variant="text"
                  onPress={() => navigation.navigate('Quote')}
                />
              ) : null}
              <Pressable
                ref={searchButton}
                accessibilityRole="button"
                accessibilityLabel={searchOpen ? t('jobs.closeSearch') : t('invoices.search')}
                onPress={toggleSearch}
                style={({ pressed }) => [styles.searchButton, pressed && styles.cardPressed]}
              >
                <Icon name={searchOpen ? 'close' : 'search'} />
              </Pressable>
            </View>
          }
        />
        {searchOpen ? (
          <SearchField
            accessibilityLabel={t('invoices.searchHint')}
            placeholder={t(width / fontScale < 390 ? 'filters.search' : 'invoices.placeholder')}
            value={search}
            onChangeText={value => {
              setSearch(value)
              listRef.current?.scrollToOffset({ offset: 0, animated: false })
            }}
            onAccessibilityEscape={toggleSearch}
            autoFocus
          />
        ) : null}
        {divider}
      </View>
      <ActionSheet
        visible={chooseReview}
        title={t('today.review')}
        subtitle={read.failed ? t('fieldDay.reviewFailed') : undefined}
        options={[
          ...(read.failed ? [{ label: t('read.retry'), onPress: read.retry }] : []),
          reviewOption('drafts', drafts),
          reviewOption('unpaid', unpaid),
        ]}
        onClose={() => setReview(false)}
      />
      <FlatList<InvoiceListRow>
        ref={listRef}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
        data={hasData ? ['filters', 'results', ...rows] : []}
        keyExtractor={item => (typeof item === 'string' ? item : `invoice-${item.id}`)}
        renderItem={renderRow}
        stickyHeaderIndices={hasData ? [1] : []}
        contentContainerStyle={[styles.listContent, width < 360 && styles.narrow, { paddingBottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          read.data ? (
            <RefreshControl
              refreshing={read.refreshing}
              onRefresh={read.onRefresh}
              tintColor={colors.accent}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View>
            {read.pending && !read.data ? (
              <SkeletonStatStrip columns={2} borderless accessibilityLabel={t('invoices.loadingTotals')} />
            ) : null}
            {hasData ? readStatus : null}
            {hasData && !searchOpen ? (
              <MoneyPair
                plain
                first={{ label: t('invoices.collectTotal'), amount: formatAUD(totalToCollect) }}
                second={{ label: t('invoices.weekTotal'), amount: formatAUD(paidThisWeek) }}
              />
            ) : null}
            {!inlineDraft && draftEntry}
            {!hasData ? readStatus : null}
          </View>
        }
        ListFooterComponent={hasData && !read.failed && !read.pending && !filteredInvoices.length ? empty() : null}
      />
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1, minWidth: 0 },
  narrow: { paddingHorizontal: t.space.m },
  matchAction: { minHeight: 48 },
  pinnedHeader: {
    backgroundColor: t.colors.bg,
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.s,
    gap: t.space.s,
  },
  searchButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overdueHeading: { paddingTop: t.space.m },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
  invoice: {
    paddingTop: t.space.sm,
    paddingBottom: t.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  details: { minHeight: 48, gap: t.space.xs, justifyContent: 'center' },
  invoiceColumns: {
    flexDirection: 'row',
    gap: t.space.s,
    paddingBottom: t.space.sm,
  },
  columnDetails: { flex: 1, minWidth: 0, justifyContent: 'flex-start' },
  paymentColumn: { alignItems: 'flex-end', maxWidth: '45%' },
  overdueTitle: {
    maxWidth: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: t.space.s + t.space.xxs,
    rowGap: t.space.xs,
  },
  overdueNotice: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
  },
  paymentTerms: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: t.space.s,
    rowGap: t.space.xs,
  },
  price: { marginLeft: 'auto', maxWidth: '100%' },
  metadata: { gap: t.space.xxs, paddingVertical: t.space.xs },
  focus: { outlineWidth: 2, outlineColor: t.colors.accentText },
  cardPressed: { opacity: 0.72 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  stacked: { gap: t.space.xs },
  stackedCollect: { alignSelf: 'flex-start' },
  collect: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
  },
  collectContent: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
    backgroundColor: t.colors.ctaTint,
    paddingHorizontal: t.space.xs + t.space.xxs,
    paddingVertical: t.space.s,
    borderRadius: t.radius.segment,
  },
  shrink: { flexShrink: 1 },
}))
