'use client'

import { DashboardTable } from '../../../components/data-table'
import { Button } from '../../../components/ui/button'
import { Tag } from '../../../components/ui/badge'
import { CardHeading, Group } from '../../../components/ui/card'
import { cn, focusRing, type Column } from '@tradiemate/ui'
import { usePanelSession } from '../../panel-session'
import { useInvoices, usePaymentsSummary } from '../../../lib/queries/facade'
import { toInvoiceRow, type InvoiceRow } from '../../../lib/adapters/payments'
import { useMediaQuery } from '../../../lib/use-media-query'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { LoadMore } from '../../../components/load-more'

const invoiceColumns: Column[] = [
  { header: 'Invoice' },
  { header: 'Customer' },
  { header: 'Status' },
  { header: 'Outstanding', numeric: true },
  { header: 'Total', numeric: true },
  { header: 'Due or paid' },
  { header: 'Tradie' },
]

function InvoiceList({ rows, onOpen }: { rows: InvoiceRow[]; onOpen: (id: string) => void }) {
  return (
    <ul aria-label="Invoices" className="divide-y divide-tm-os-row-line">
      {rows.map(r => (
        <li key={r.id}>
          <Button unstyled onClick={() => onOpen(r.id)} aria-label={`Open invoice ${r.number}`}
            aria-describedby={`balance-${r.id} status-${r.id} date-${r.id}`}
            className={cn('block w-full min-h-12 px-4 py-3 text-left wrap-anywhere hover:bg-tm-fill', focusRing, 'focus-visible:outline-offset-[-3px]!')}>
            <span className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
              <span className="font-semibold text-tm-cta underline underline-offset-4">{r.number}</span>
              <span id={`status-${r.id}`}><Tag tone={r.tone}>{r.status}</Tag></span>
            </span>
            <span id={`balance-${r.id}`} className="mt-1 flex flex-wrap justify-between gap-x-3 text-sm">
              <span>{r.customer}</span>
              <span className="font-semibold tabular-nums">
                {r.outstanding === '—' ? `Total ${r.total}` : `${r.outstanding} outstanding`}
              </span>
            </span>
            <span id={`date-${r.id}`} className="mt-1 block text-[13px] text-tm-os-muted empty:hidden">{r.when === '—' ? null : r.when}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

export function PaymentTables({ onOpen }: { onOpen: (id: string) => void }) {
  const { timezone } = usePanelSession()
  const invoices = useInvoices()
  const summary = usePaymentsSummary()
  const compact = useMediaQuery('(width < 72rem)')
  const rows = invoices.items.map(item => toInvoiceRow(item, timezone ?? undefined))

  return (
    <div className="space-y-3">
      {invoices.isLoading && <LoadingState label="Loading invoices" />}
      {invoices.error && <ErrorState message={invoices.error.message} onRetry={() => invoices.refetch()} />}
      {invoices.data && !rows.length && !invoices.error && (
        <EmptyState title="No invoices yet" message="Choose New invoice and select a completed job to bill the customer." />
      )}
      {rows.length > 0 && (
        <>
          <CardHeading>Invoices</CardHeading>
          <Group as="div">
            {compact ? <InvoiceList rows={rows} onOpen={onOpen} /> : (
              <DashboardTable label="Invoices" columns={invoiceColumns}
                rows={rows.map(r => [
                  <Button unstyled key={r.id} onClick={() => onOpen(r.id)} aria-label={`Open invoice ${r.number}`}
                    className={cn('min-h-11 min-w-11 rounded-sm text-left font-medium text-tm-cta underline underline-offset-4 wrap-anywhere', focusRing)}>
                    {r.number}
                  </Button>,
                  <span key="customer" className="wrap-anywhere">{r.customer}</span>,
                  <Tag key="status" tone={r.tone}>{r.status}</Tag>,
                  <strong key="balance" className="font-semibold">{r.outstanding}</strong>,
                  r.total,
                  <span key="when" className="text-tm-os-muted">{r.when}</span>,
                  <span key="tradie" className="wrap-anywhere text-tm-os-muted">{r.tradie}</span>,
                ])} />
            )}
          </Group>
          <LoadMore loaded={rows.length} noun="invoices" total={summary.data?.invoiceCount}
            hasMore={!!invoices.hasNextPage} loading={invoices.isFetchingNextPage}
            onLoadMore={() => { void invoices.fetchNextPage() }} />
        </>
      )}
    </div>
  )
}
