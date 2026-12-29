import { ActivityFilters, GroupHeading } from '../../components/shared/ActivityFilters'
import {
  grouped,
  dateLabel,
  matchesPeriod,
  type Period,
  type Heading,
} from '../../components/shared/activity'
import { useAppTranslation } from '../../i18n'
import React, { useRef, useState } from 'react'
import {
  AccessibilityInfo,
  FlatList,
  Pressable,
  RefreshControl,
  View,
  useWindowDimensions,
} from 'react-native'
import { zhCN } from 'date-fns/locale/zh-CN'
import { startOfWeek, format } from 'date-fns'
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
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import { useRefreshAfterSync } from '../../hooks/useRefreshAfterSync'
import { useActiveRole } from '../../hooks/useActiveRole'
import { useOfflineQueue } from '../../hooks/useOfflineQueue'
import { queuedInvoices } from '../../offline/repositories/invoiceRepository'
import { snapshot } from '../../offline/snapshots'
import { useDockLayout } from '../../hooks/useDockLayout'
import { useTabScrollToTop } from '../../hooks/useTabScrollToTop'
import { formatAUD } from '../../utils/gst'
import { readInvoices } from '../../services/invoiceListRead'
import { invoiceStatusDisplay, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'
import { invoiceDateLine } from './invoiceDateLine'
import { useInvoiceScrollDivider } from './useInvoiceScrollDivider'

type InvoiceTab = 'unpaid' | 'paid' | 'drafts'

const INVOICE_TABS: InvoiceTab[] = ['unpaid', 'paid', 'drafts']

const InvoiceDraftEntry = __DEV__
  ? (require('./debug/InvoiceDraftEntry') as typeof import('./debug/InvoiceDraftEntry')).InvoiceDraftEntry
  : null

async function savedInvoices() {
  return snapshot<Invoice[]>('invoices')
}

function InvoiceOverview({ outstanding, paid }: { outstanding: string; paid: string }) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  return (
    <View style={styles.overview}>
      <View accessible accessibilityLabel={`${t('invoices.collectTotal')}, ${outstanding}`}>
        <AppText variant="label" tone="muted">
          {t('invoices.collectTotal')}
        </AppText>
        <AppText variant="title" tabular>
          {outstanding}
        </AppText>
      </View>
      <View accessible accessibilityLabel={`${t('invoices.weekTotal')}, ${paid}`} style={styles.paidTotal}>
        <AppText variant="label" tone="muted">
          {t('invoices.weekTotal')}
        </AppText>
        <AppText variant="navTitle" tabular>
          {paid}
        </AppText>
      </View>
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
  const { t, language } = useAppTranslation()
  const styles = useStyles()
  const { invoiceNumber, customerName, jobTitle } = invoice
  const title = customerName || jobTitle || invoiceNumber
  const secondaryJob = customerName && jobTitle ? jobTitle : null
  const dateLine = invoiceDateLine(invoice, t, language)
  const status = invoiceStatusDisplay(invoice, now, t)
  const amount = formatAUD(invoice.totalCents)
  const stacked = largeText || amount.length > 11
  const reference = title === invoiceNumber ? null : invoiceNumber
  const details = {
    accessibilityRole: 'button' as const,
    accessibilityLabel: [title, secondaryJob, reference, amount, status.label, dateLine]
      .filter(Boolean)
      .join(', '),
    accessibilityHint: t('invoices.open'),
    onPress,
  }

  const overdue = invoice.status === 'OVERDUE'
  const collectible = overdue || invoice.status === 'SENT'
  const draft = invoice.status === 'DRAFT'
  const showStatus = invoice.status !== 'SENT' || searching || !invoice.dueAt
  // Dated groups carry the date unless the user needs a self-contained search result.
  const showDate = searching || overdue || (collectible && !invoice.dueAt)
  const metadata = [reference, showDate && dateLine].filter(Boolean).join(' · ')
  const [focus, setFocus] = useState<'details' | 'collect' | null>(null)
  const info = (
    <View
      style={[styles.metadata, !stacked && styles.flex]}
      accessibilityElementsHidden={collectible}
      importantForAccessibility={collectible ? 'no-hide-descendants' : 'auto'}
    >
      {showStatus ? (
        <AppText variant="label" tone={overdue ? 'danger' : 'default'} weight="600">
          {status.label}
        </AppText>
      ) : null}
      {metadata ? (
        <AppText variant="caption" tone="muted">
          {metadata}
        </AppText>
      ) : null}
    </View>
  )

  return (
    <View style={styles.invoice}>
      <Pressable
        {...details}
        onFocus={() => setFocus('details')}
        onBlur={() => setFocus(null)}
        style={({ pressed }) => [
          styles.details,
          focus === 'details' && styles.focus,
          pressed && styles.cardPressed,
        ]}
      >
        <View style={stacked ? styles.stacked : styles.row}>
          <AppText variant="navTitle" style={!stacked && styles.flex}>
            {title}
          </AppText>
          <AppText variant="subtitle" tabular>
            {amount}
          </AppText>
        </View>
        {secondaryJob ? (
          <AppText variant="label" tone="muted">
            {secondaryJob}
          </AppText>
        ) : null}
        {!collectible ? (
          <View style={stacked ? styles.stacked : styles.row}>
            {info}
            {draft ? (
              <AppText variant="label" weight="600" tone="accent">
                {t('invoices.review')}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </Pressable>
      {collectible ? (
        <View style={stacked ? styles.stacked : styles.row}>
          {info}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              t('invoices.collectFor', { number: invoiceNumber }),
              title !== invoiceNumber && title,
              amount,
            ]
              .filter(Boolean)
              .join(', ')}
            accessibilityHint={t('invoices.payment')}
            onPress={onQuickCollect}
            onFocus={() => setFocus('collect')}
            onBlur={() => setFocus(null)}
            style={({ pressed }) => [
              styles.collect,
              stacked && styles.stackedCollect,
              focus === 'collect' && styles.focus,
              pressed && styles.cardPressed,
            ]}
          >
            <Icon name="card" size={16} color={colors.accentText} />
            <AppText variant="label" weight="600" tone="accent">
              {t('invoices.collect')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

// The overview scrolls away. The first list cell keeps the filters within reach.
type InvoiceListRow = 'filters' | 'results' | Invoice | Heading

export function InvoiceListScreen({ navigation }: any) {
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
  const { queue = [] } = useOfflineQueue()
  const read = useScreenRead(navigation, readInvoices, savedInvoices)
  useRefreshAfterSync(queue.length, read)
  const queued = queue.some(item => item.action === 'CREATE_INVOICE') ? queuedInvoices(queue) : []
  const invoices = [...queued, ...(read.data ?? [])]

  const handlePressInvoice = (invoice: Invoice) => {
    navigation.navigate('InvoiceDetail', { invoice })
  }

  const handleQuickCollect = (invoice: Invoice) => {
    navigation.navigate('Payment', {
      invoiceId: invoice.id,
      amountCents: invoice.totalCents,
      gstCents: invoice.gstCents,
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
  const dateFor = (inv: Invoice) =>
    tab === 'paid' ? inv.paidAt : tab === 'drafts' ? inv.createdAt : inv.dueAt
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
  const datePrefix = tab === 'paid' ? t('invoices.paid') : tab === 'drafts' ? t('invoices.created') : t('invoices.due')
  const groupDate = (date?: string | null) => {
    if (!date || !Number.isFinite(Date.parse(date))) return t('invoices.unknownDate')
    return language === 'zh-Hans'
      ? format(new Date(date), 'yyyy年M月d日 EEE', { locale: zhCN })
      : dateLabel(date)
  }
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
        ? `${datePrefix} ${groupDate(dateFor(inv))}`
        : tab === 'paid'
        ? t('invoices.noPayment')
        : t('invoices.noDue'),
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
              label: t('invoices.status'),
              options: INVOICE_TABS.map(value => ({ value, label: t(`invoices.${value}`) })),
              dateByValue: { unpaid: t('invoices.dueDate'), paid: t('invoices.paymentDate'), drafts: t('invoices.createdDate') },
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
      const filtered = tab !== 'unpaid' || period.kind !== 'all'
      if (!count || (!filtered && !searchOpen)) return null
      return (
        <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
          {t('invoices.count', { count })}
          {!searchOpen && filtered ? ` · ${t('invoices.totals')}` : ''}
        </AppText>
      )
    }
    if ('heading' in item) {
      if (item.heading !== 'Overdue') return <GroupHeading item={item} />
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
    <Screen padded={false}>
      <View style={styles.pinnedHeader}>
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
            placeholder={t('invoices.placeholder')}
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
              <InvoiceOverview outstanding={formatAUD(totalToCollect)} paid={formatAUD(paidThisWeek)} />
            ) : null}
            {__DEV__ && InvoiceDraftEntry && !searchOpen ? <InvoiceDraftEntry navigation={navigation} /> : null}
            {!hasData ? readStatus : null}
          </View>
        }
        ListFooterComponent={
          !hasData || filteredInvoices.length || read.failed ? null : q || period.kind !== 'all' ? (
            <EmptyState
              icon="search"
              title={t('invoices.noMatching')}
              message={t('invoices.trySearch')}
              actionLabel={t('filters.clear')}
              onActionPress={clear}
            />
          ) : (
            <EmptyState
              icon="receipt"
              title={
                tab === 'unpaid'
                  ? t('invoices.emptyUnpaid')
                  : tab === 'paid'
                  ? t('invoices.emptyPaid')
                  : t('invoices.emptyDrafts')
              }
              message={
                tab === 'unpaid'
                  ? t('invoices.paidAll')
                  : tab === 'paid'
                  ? t('invoices.paidHelp')
                  : t('invoices.draftHelp')
              }
              actionLabel={tab === 'paid' ? undefined : t('invoices.viewJobs')}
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
  paidTotal: { alignItems: 'flex-end', justifyContent: 'space-between' },
  overdueHeading: { paddingTop: t.space.m },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: t.space.xxl,
  },
  invoice: {
    paddingTop: t.space.sm,
    paddingBottom: t.space.s,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.hairline,
  },
  details: { minHeight: 48, gap: t.space.xs, justifyContent: 'center' },
  metadata: { gap: t.space.xs, paddingVertical: t.space.xs },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
}))
