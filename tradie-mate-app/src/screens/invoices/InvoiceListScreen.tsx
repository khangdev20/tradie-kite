import { ActivityFilters, ActivityRow, GroupHeading } from '../../components/shared/ActivityFilters'
import {
  allPages,
  grouped,
  dateLabel,
  matchesPeriod,
  type Period,
  type Heading,
} from '../../components/shared/activity'
import React, { useRef, useState } from 'react'
import { AccessibilityInfo, FlatList, Pressable, RefreshControl, View, useWindowDimensions } from 'react-native'
import { format, startOfWeek } from 'date-fns'
import {
  AppText,
  Banner,
  EmptyState,
  Icon,
  LargeTitle,
  Screen,
  SearchField,
  SkeletonList,
  SkeletonStatStrip,
  StatusText,
  makeStyles,
  useScrollHeader,
  useTheme,
} from '@tradiemate/ui-native'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { formatAUD } from '../../utils/gst'
import api from '../../services/apiService'
import { invoiceStatusDisplay, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'
import { useInvoiceScrollDivider } from './useInvoiceScrollDivider'

type InvoiceTab = 'unpaid' | 'paid' | 'drafts'

const INVOICE_SEGMENTS: Array<{ value: InvoiceTab; label: string }> = [
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'paid', label: 'Paid' },
  { value: 'drafts', label: 'Drafts' },
]

const PAGE_SIZE = 100
const INVOICES_URL = `/invoices?limit=${PAGE_SIZE}`

async function readInvoices(): Promise<Invoice[]> {
  return allPages<Invoice>(async cursor => {
    const response = (await api.get(
      cursor ? INVOICES_URL + '&cursor=' + encodeURIComponent(cursor) : INVOICES_URL,
    )) as any
    const rows = response?.data?.invoices
    if (
      response?.success !== true ||
      !Array.isArray(rows) ||
      !rows.every(
        row =>
          typeof row?.id === 'string' &&
          !!row.id &&
          typeof row.invoiceNumber === 'string' &&
          Number.isSafeInteger(row.totalCents) &&
          ['DRAFT', 'SENT', 'PAID', 'VOID', 'OVERDUE'].includes(row.status) &&
          Number.isFinite(Date.parse(row.createdAt)) &&
          [row.dueAt, row.paidAt].every(value => value == null || Number.isFinite(Date.parse(value))),
      )
    ) {
      throw new Error('Invalid invoices')
    }
    return { rows, next: response.data.meta?.nextCursor }
  })
}

function invoiceDateLine(item: Invoice): string {
  if (item.status === 'PAID' && !item.paidAt) return 'Payment date unavailable'
  if (item.status === 'PAID' && item.paidAt) {
    return `Paid ${format(new Date(item.paidAt), 'd MMM yyyy')}`
  }
  if (item.dueAt && item.status !== 'DRAFT') {
    return `Due ${format(new Date(item.dueAt), 'd MMM yyyy')}`
  }
  return `Created ${format(new Date(item.createdAt), 'd MMM yyyy')}`
}

function InvoiceOverview({ outstanding, paid }: { outstanding: string; paid: string }) {
  const styles = useStyles()
  return (
    <View style={styles.overview}>
      {[
        ['To collect', outstanding],
        ['Paid this week', paid],
      ].map(([label, value]) => (
        <View key={label} accessible accessibilityLabel={label + ', ' + value}>
          <AppText variant="label" tone="muted">
            {label}
          </AppText>
          <AppText variant="stat" tabular>
            {value}
          </AppText>
        </View>
      ))}
    </View>
  )
}

interface InvoiceRowProps {
  invoice: Invoice
  now: Date
  searching: boolean
  largeText: boolean
  onPress: () => void
  onQuickCollect: () => void
}

function InvoiceRow({ invoice, now, searching, largeText, onPress, onQuickCollect }: InvoiceRowProps) {
  const { colors } = useTheme()
  const styles = useStyles()
  const { invoiceNumber, customerName, jobTitle } = invoice
  const title = customerName || jobTitle || invoiceNumber
  const secondaryJob = customerName && jobTitle ? jobTitle : null
  const dateLine = invoiceDateLine(invoice)
  const status = invoiceStatusDisplay(invoice, now)
  const amount = formatAUD(invoice.totalCents)
  const stacked = largeText || amount.length > 11
  const reference = title === invoiceNumber ? null : invoiceNumber
  const details = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: [title, secondaryJob, reference, amount, status.label, dateLine]
      .filter(Boolean)
      .join(', '),
    accessibilityHint: 'Opens invoice details',
    onPress,
  }

  const overdue = invoice.status === 'OVERDUE'
  if (overdue || invoice.status === 'SENT') {
    const showStatus = overdue || searching || !invoice.dueAt
    const metadata = [reference, showStatus && dateLine].filter(Boolean).join(' · ')
    return (
      <ActivityRow compact={largeText} icon={overdue ? 'clock' : 'receipt'}>
        <View style={styles.unpaidCard}>
          <Pressable {...details} style={({ pressed }) => [styles.unpaidInfo, pressed && styles.cardPressed]}>
            <View style={stacked ? styles.stacked : styles.row}>
              <AppText variant="navTitle" style={!stacked && styles.flex}>
                {title}
              </AppText>
              <AppText variant="stat" tabular>
                {amount}
              </AppText>
            </View>
            {secondaryJob ? (
              <AppText variant="label" tone="muted">
                {secondaryJob}
              </AppText>
            ) : null}
          </Pressable>
          <View style={largeText ? styles.stacked : styles.row}>
            <View
              style={[styles.deadline, !largeText && styles.flex]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.deadlineLine}>
                <AppText
                  variant="label"
                  tone={overdue ? 'danger' : 'default'}
                  weight={overdue ? '600' : '500'}
                  style={styles.flex}
                >
                  {showStatus ? status.label : dateLine}
                </AppText>
              </View>
              {metadata ? (
                <AppText variant="caption" tone="muted">
                  {metadata}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                'Collect payment for ' + invoiceNumber,
                title !== invoiceNumber && title,
                amount,
              ]
                .filter(Boolean)
                .join(', ')}
              accessibilityHint="Opens payment"
              onPress={onQuickCollect}
              style={({ pressed }) => [styles.collectPill, pressed && styles.cardPressed]}
            >
              <Icon name="card" size={18} color={colors.ctaTintText} />
              <AppText variant="label" weight="600" tone="ctaTint">
                Collect
              </AppText>
            </Pressable>
          </View>
        </View>
      </ActivityRow>
    )
  }

  return (
    <ActivityRow compact={largeText} icon="receipt">
      <Pressable {...details} style={({ pressed }) => [styles.cardInner, pressed && styles.cardPressed]}>
        <View style={styles.row}>
          <AppText variant="caption" weight="600" tone="muted">
            {invoiceNumber}
          </AppText>
          <StatusText label={status.label} tone={status.tone} size="sm" />
        </View>
        <View style={stacked ? styles.stacked : styles.row}>
          <View style={!stacked && styles.flex}>
            <AppText variant="navTitle" numberOfLines={largeText ? undefined : 2}>
              {title}
            </AppText>
            {secondaryJob ? (
              <AppText variant="label" tone="muted">
                {secondaryJob}
              </AppText>
            ) : null}
          </View>
          <AppText variant="subtitle" tabular>
            {amount}
          </AppText>
        </View>
        <View style={[styles.row, styles.tierFooter]}>
          <AppText variant="label" tone="muted">
            {dateLine}
          </AppText>
          <View style={styles.viewHint}>
            {invoice.status === 'DRAFT' ? (
              <AppText variant="label" weight="600" tone="accent">
                Review
              </AppText>
            ) : null}
            <Icon name="chevronRight" size={16} color={colors.textSubtle} />
          </View>
        </View>
      </Pressable>
    </ActivityRow>
  )
}

// The overview scrolls away. The first list cell keeps the filters within reach.
type InvoiceListRow = 'filters' | 'results' | Invoice | Heading

export function InvoiceListScreen({ navigation }: any) {
  const { colors } = useTheme()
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
  const read = useScreenRead(navigation, readInvoices)
  const invoices = read.data ?? []

  const handlePressInvoice = (invoice: Invoice) => {
    navigation.navigate('InvoiceDetail', { invoice })
  }

  const handleQuickCollect = (invoice: Invoice) => {
    navigation.navigate('Payment', {
      invoiceId: invoice.id,
      amountCents: invoice.totalCents,
    })
  }

  // Money the customer has been asked for: sent or overdue. Drafts are not issued yet.
  const totalToCollect = invoices
    .filter(inv => inv.status === 'SENT' || inv.status === 'OVERDUE')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  // Paid since Monday (same week start as GET /earnings/stats?period=week), from paidAt.
  const now = new Date()
  const weekStart = startOfWeek(now, { weekStartsOn: 1 })
  const paidThisWeek = invoices
    .filter(inv => inv.status === 'PAID' && inv.paidAt && new Date(inv.paidAt) >= weekStart)
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const q = search.trim().toLowerCase()
  const dateFor = (inv: Invoice) => (tab === 'paid' ? inv.paidAt : tab === 'drafts' ? inv.createdAt : inv.dueAt)
  const filteredInvoices = invoices.filter(inv => {
    const matchesTab =
      tab === 'paid'
        ? inv.status === 'PAID'
        : tab === 'drafts'
        ? inv.status === 'DRAFT'
        : inv.status === 'SENT' || inv.status === 'OVERDUE'
    if (!matchesTab || !matchesPeriod(period, dateFor(inv), now)) return false
    if (!q) return true
    return (
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.customerName ?? '').toLowerCase().includes(q) ||
      (inv.jobTitle ?? '').toLowerCase().includes(q)
    )
  })

  const overdueInvoices = filteredInvoices.filter(i => i.status === 'OVERDUE')
  const overdueTotal = overdueInvoices.reduce((sum, i) => sum + i.totalCents, 0)
  const rows = grouped(
    filteredInvoices.sort((a, b) => {
      const x = dateFor(a),
        y = dateFor(b)
      if (tab === 'unpaid' && a.status !== b.status) return a.status === 'OVERDUE' ? -1 : 1
      if (!x || !y) return Number(!!y) - Number(!!x)
      return (Date.parse(x) - Date.parse(y)) * (tab === 'unpaid' ? 1 : -1)
    }),
    inv =>
      inv.status === 'OVERDUE'
        ? 'Overdue'
        : dateFor(inv)
        ? dateLabel(dateFor(inv))
        : tab === 'paid'
        ? 'Payment date unavailable'
        : 'No due date',
  )
  const reset = () => listRef.current?.scrollToOffset({ offset: 0, animated: false })
  const clear = () => {
    setTab('unpaid')
    setPeriod({ kind: 'all' })
    setSearch('')
    reset()
  }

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

  const renderRow = ({ item }: { item: InvoiceListRow }) => {
    if (item === 'filters') {
      return (
        <ActivityFilters
          fields={[
            {
              label: 'Status',
              options: INVOICE_SEGMENTS,
              dateByValue: { unpaid: 'Due date', paid: 'Payment date', drafts: 'Created date' },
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
      return (
        <View style={styles.listHeader}>
          {tab === 'unpaid' && overdueInvoices.length > 0 ? (
            <Banner
              tone="danger"
              icon="clock"
              style={styles.notice}
              title={`${overdueInvoices.length} overdue ${
                overdueInvoices.length === 1 ? 'invoice' : 'invoices'
              } · ${formatAUD(overdueTotal)} past due`}
            />
          ) : null}
          {count > 0 && (
            <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {count} {count === 1 ? 'invoice' : 'invoices'}
              {!searchOpen && (tab !== 'unpaid' || period.kind !== 'all') ? ' · Totals include all invoices' : ''}
            </AppText>
          )}
        </View>
      )
    }
    if ('heading' in item) return <GroupHeading item={item} />
    return (
      <InvoiceRow
        invoice={item}
        now={now}
        searching={!!q}
        largeText={largeText}
        onPress={() => handlePressInvoice(item)}
        onQuickCollect={() => handleQuickCollect(item)}
      />
    )
  }

  const hasData = !!read.data && (!read.failed || invoices.length > 0)

  return (
    <Screen padded={false}>
      <View style={styles.pinnedHeader}>
        <LargeTitle
          headingRef={read.headingRef}
          title="Invoices"
          right={
            <Pressable
              ref={searchButton}
              accessibilityRole="button"
              accessibilityLabel={searchOpen ? 'Close search' : 'Search invoices'}
              onPress={toggleSearch}
              style={({ pressed }) => [styles.searchButton, pressed && styles.cardPressed]}
            >
              <Icon name={searchOpen ? 'close' : 'search'} />
            </Pressable>
          }
        />
        {searchOpen ? (
          <SearchField
            accessibilityLabel="Search invoices by customer, job, or number"
            placeholder="Search customer, job, or INV number…"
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
      <FlatList<InvoiceListRow>
        ref={listRef}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
        data={hasData ? ['filters', 'results', ...rows] : []}
        keyExtractor={item => (typeof item === 'string' ? item : `invoice-${item.id}`)}
        renderItem={renderRow}
        stickyHeaderIndices={hasData ? [1] : []}
        contentContainerStyle={[styles.listContent, { paddingBottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          read.data ? (
            <RefreshControl refreshing={read.refreshing} onRefresh={read.onRefresh} tintColor={colors.accent} />
          ) : undefined
        }
        ListHeaderComponent={
          <View>
            {read.pending && !read.data ? (
              <SkeletonStatStrip columns={2} borderless accessibilityLabel="Loading invoice totals" />
            ) : null}
            <ReadStatus
              label="invoices"
              read={read}
              saved={invoices.length > 0}
              skeleton={<SkeletonList rows={5} accessibilityLabel="Loading invoices" />}
            />
            {hasData && !searchOpen ? (
              <InvoiceOverview outstanding={formatAUD(totalToCollect)} paid={formatAUD(paidThisWeek)} />
            ) : null}
          </View>
        }
        ListFooterComponent={
          !hasData || filteredInvoices.length || read.failed ? null : q || period.kind !== 'all' ? (
            <EmptyState
              icon="search"
              title="No matching invoices"
              message="Try another date or search term."
              actionLabel="Clear all"
              onActionPress={clear}
            />
          ) : (
            <EmptyState
              icon="receipt"
              title={
                tab === 'unpaid'
                  ? 'No unpaid invoices'
                  : tab === 'paid'
                  ? 'No paid invoices yet'
                  : 'No draft invoices'
              }
              message={
                tab === 'unpaid'
                  ? 'Everything you have sent has been paid.'
                  : tab === 'paid'
                  ? 'Paid invoices will appear here once customers settle up.'
                  : 'Start an invoice from any completed job.'
              }
              actionLabel={tab === 'paid' ? undefined : 'View jobs'}
              onActionPress={tab === 'paid' ? undefined : () => navigation.navigate('Jobs')}
            />
          )
        }
      />
    </Screen>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1, minWidth: 0 },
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
  overview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  listHeader: { gap: 8, paddingBottom: 8 },
  notice: {
    paddingVertical: t.space.sm,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.control,
  },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
  unpaidCard: { paddingVertical: t.space.sm, gap: t.space.s },
  unpaidInfo: { minHeight: 48, justifyContent: 'center' },
  deadline: { gap: t.space.xs },
  deadlineLine: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  cardInner: { paddingTop: t.space.sm, gap: t.space.s, minHeight: 48 },
  cardPressed: { opacity: 0.72 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space.s,
  },
  stacked: { gap: t.space.xs },
  tierFooter: {
    marginTop: t.space.s,
    paddingVertical: t.space.xs,
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  collectPill: {
    justifyContent: 'center',
    minWidth: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: t.space.sm,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.ctaTint,
  },
  viewHint: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}))
