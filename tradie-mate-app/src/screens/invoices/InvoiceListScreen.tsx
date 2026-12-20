import React, { useState } from 'react'
import { FlatList, RefreshControl, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { format, startOfWeek } from 'date-fns'
import {
  AppText,
  EmptyState,
  LargeTitle,
  ListRow,
  SegmentedControl,
  StatStrip,
  StatusText,
  makeStyles,
  useTheme,
} from '@tradiemate/ui-native'
import { ReadStatus } from '../../components/shared/ReadStatus'
import { useScreenRead } from '../../hooks/useScreenRead'
import api from '../../services/apiService'
import { invoiceStatusDisplay, type InvoiceSummary as Invoice } from './InvoiceDetailScreen'

type InvoiceTab = 'unpaid' | 'paid' | 'drafts'

const INVOICE_SEGMENTS: Array<{ value: InvoiceTab; label: string }> = [
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'paid', label: 'Paid' },
  { value: 'drafts', label: 'Drafts' },
]

function formatAUD(cents: number) {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(cents / 100)
}

/** Totals use one page; ask for the API maximum so "To collect" is not cut at the default 25. */
const INVOICES_URL = '/invoices?limit=100'

async function readInvoices(): Promise<Invoice[]> {
  const response = await api.get(INVOICES_URL) as any
  const rows = response?.data?.invoices
  if (response?.success !== true || !Array.isArray(rows) || !rows.every(row =>
    typeof row?.id === 'string' && !!row.id && typeof row.invoiceNumber === 'string' && Number.isSafeInteger(row.totalCents) &&
    ['DRAFT', 'SENT', 'PAID', 'VOID', 'OVERDUE'].includes(row.status) &&
    Number.isFinite(Date.parse(row.createdAt)) &&
    [row.dueAt, row.paidAt].every(value => value == null || Number.isFinite(Date.parse(value)))
  )) throw new Error('Invalid invoices')
  return rows
}

export function InvoiceListScreen({ navigation }: any) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<InvoiceTab>('unpaid')
  const read = useScreenRead(navigation, readInvoices)
  const invoices = read.data ?? []

  const handlePressInvoice = (invoice: Invoice) => {
    navigation.navigate('InvoiceDetail', { invoice })
  }

  // Money the customer has been asked for: sent or overdue. Drafts are not issued yet.
  const totalToCollect = invoices
    .filter((inv) => inv.status === 'SENT' || inv.status === 'OVERDUE')
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  // Paid since Monday (same week start as GET /earnings/stats?period=week), from paidAt.
  const now = new Date()
  const weekStart = startOfWeek(now, { weekStartsOn: 1 })
  const paidThisWeek = invoices
    .filter((inv) => inv.status === 'PAID' && inv.paidAt && new Date(inv.paidAt) >= weekStart)
    .reduce((sum, inv) => sum + inv.totalCents, 0)

  const filteredInvoices = invoices.filter((inv) => {
    if (tab === 'paid') return inv.status === 'PAID'
    if (tab === 'drafts') return inv.status === 'DRAFT'
    return inv.status === 'SENT' || inv.status === 'OVERDUE'
  })

  const renderInvoice = ({ item, index }: { item: Invoice; index: number }) => {
    const lines = [format(new Date(item.createdAt), 'd MMM yyyy')]
    if (item.dueAt && item.status !== 'PAID') lines.push(`Due ${format(new Date(item.dueAt), 'd MMM yyyy')}`)
    if (item.paidAt) lines.push(`Paid ${format(new Date(item.paidAt), 'd MMM yyyy')}`)
    const status = invoiceStatusDisplay(item, now)
    const amount = formatAUD(item.totalCents)
    return (
      <ListRow
        size="lg"
        divider={index < filteredInvoices.length - 1}
        title={item.invoiceNumber}
        subtitle={lines.join(' · ')}
        accessibilityLabel={`${item.invoiceNumber}, ${amount}, ${status.label}, ${lines.join(', ')}`}
        trailing={
          <View style={styles.cardRight}>
            <AppText variant="navTitle" tabular>
              {amount}
            </AppText>
            <StatusText label={status.label} tone={status.tone} size="sm" />
          </View>
        }
        onPress={() => handlePressInvoice(item)}
      />
    )
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.headerPad}>
        <LargeTitle headingRef={read.headingRef} title="Invoices" />
      </View>

      <ReadStatus label="invoices" read={read} saved={invoices.length > 0} />
      {read.data && (!read.failed || invoices.length > 0) && (
        <StatStrip
          order="labelFirst"
          style={styles.summary}
          items={[
            { value: formatAUD(totalToCollect), label: 'To collect' },
            { value: formatAUD(paidThisWeek), label: 'Paid this week' },
          ]}
        />
      )}

      <View style={styles.segmentWrap}>
        <SegmentedControl
          accessibilityLabel="Invoice filter"
          options={INVOICE_SEGMENTS}
          value={tab}
          onChange={setTab}
        />
      </View>

      {read.data && (
        <FlatList
          data={filteredInvoices}
          keyExtractor={(item) => item.id}
          renderItem={renderInvoice}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={read.pending} onRefresh={read.retry} tintColor={colors.accent} />
          }
          ListEmptyComponent={read.failed ? null :
            <EmptyState
              icon="receipt"
              title={
                tab === 'unpaid'
                  ? 'No unpaid invoices'
                  : tab === 'paid'
                    ? 'No paid invoices yet'
                    : 'No draft invoices'
              }
              message="Create an invoice after completing a job."
            />
          }
        />
      )}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  headerPad: {
    paddingHorizontal: t.size.screenPadding,
    paddingTop: t.space.s,
  },
  // Board: label above value, one vertical divider, no hairlines above or below.
  summary: {
    marginTop: t.space.m,
    marginHorizontal: t.size.screenPadding,
    paddingVertical: 0,
    borderTopWidth: 0,
    borderBottomWidth: 0,
  },
  segmentWrap: {
    paddingHorizontal: t.size.screenPadding,
    marginTop: t.space.ml,
    marginBottom: t.space.s,
  },
  listContent: {
    paddingHorizontal: t.size.screenPadding,
    paddingBottom: 40,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
}))
