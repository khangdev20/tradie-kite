'use client'

import { DashboardTable } from '../../../components/data-table'
import { Button } from '../../../components/ui/button'
import { StatusDot, cn, focusRing, type Column } from '@tradiemate/ui'
import { usePanelSession } from '../../panel-session'
import { useInvoices, usePaymentsSummary } from '../../../lib/queries/facade'
import { toInvoiceRow } from '../../../lib/adapters/payments'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { LoadMore } from '../../../components/load-more'

const invoiceColumns: Column[] = [
  { header: 'Invoice', width: 110 },
  { header: 'Customer' },
  { header: 'Outstanding', numeric: true, width: 120 },
  { header: 'Total', numeric: true, width: 100 },
  { header: 'Status', width: 110 },
  { header: 'When', width: 130 },
  { header: 'Tradie', width: 110 },
]

export function PaymentTables({ onOpen }: { onOpen: (id: string) => void }) {
  const { timezone } = usePanelSession()
  const invoices = useInvoices()
  const summary = usePaymentsSummary()
  const rows = invoices.items.map(item => toInvoiceRow(item, timezone ?? undefined))

  return (
    <div className="mt-5">
      {invoices.isLoading && <LoadingState label="Loading invoices" />}
      {invoices.error && <ErrorState message={invoices.error.message} onRetry={() => invoices.refetch()} />}
      {invoices.data && !rows.length && !invoices.error && (
        <EmptyState title="No invoices yet" message="Create an invoice from a completed job." />
      )}
      {rows.length > 0 && (
        <>
          <DashboardTable label="Invoices" columns={invoiceColumns}
            rows={rows.map(r => [
              <Button unstyled key={r.id} type="button" onClick={() => onOpen(r.id)} aria-label={`Open invoice ${r.number}`}
                className={cn('min-h-11 min-w-11 whitespace-nowrap rounded-sm font-medium text-tm-cta underline underline-offset-4', focusRing)}>
                {r.number}
              </Button>,
              <span key="customer" className="break-words">{r.customer}</span>,
              <strong key="balance" className="font-semibold">{r.outstanding}</strong>,
              r.total,
              <span key="status" className="inline-flex items-center gap-[7px] whitespace-nowrap text-[13px]">
                <StatusDot tone={r.tone} />{r.status}
              </span>,
              <span key="when" className="text-tm-os-muted">{r.when}</span>,
              <span key="tradie" className="text-tm-os-muted">{r.tradie}</span>,
            ])} />
          <LoadMore loaded={rows.length} noun="invoices" total={summary.data?.invoiceCount}
            hasMore={!!invoices.hasNextPage} loading={invoices.isFetchingNextPage}
            onLoadMore={() => { void invoices.fetchNextPage() }} />
        </>
      )}
    </div>
  )
}
