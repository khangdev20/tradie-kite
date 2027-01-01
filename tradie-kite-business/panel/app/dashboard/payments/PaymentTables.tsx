'use client'

import { DashboardTable, type DataColumn } from '../../../components/data-table'
import { LoadMore } from '../../../components/load-more'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { usePanelSession } from '../../panel-session'
import { useInvoices, usePaymentsSummary } from '../../../lib/queries/facade'
import { toInvoiceRow, type InvoiceRow } from '../../../lib/adapters/payments'
import { useMediaQuery } from '../../../lib/use-media-query'

const invoiceColumns: DataColumn[] = [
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
    <Card className="overflow-hidden py-0">
      <CardContent className="p-0">
        <ul aria-label="Invoices" className="divide-y">
          {rows.map(r => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onOpen(r.id)}
                aria-label={`Open invoice ${r.number}`}
                aria-describedby={`balance-${r.id} status-${r.id} date-${r.id}`}
                className="block min-h-14 w-full px-4 py-3.5 text-left break-words transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
                  <span className="font-semibold text-foreground underline underline-offset-4">{r.number}</span>
                  <span id={`status-${r.id}`}>
                    <StatusBadge tone={r.tone}>{r.status}</StatusBadge>
                  </span>
                </span>
                <span id={`balance-${r.id}`} className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm">
                  <span className="text-foreground">{r.customer}</span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {r.outstanding === '—' ? `Total ${r.total}` : `${r.outstanding} outstanding`}
                  </span>
                </span>
                <span id={`date-${r.id}`} className="mt-1 block text-xs text-muted-foreground empty:hidden">
                  {r.when === '—' ? null : r.when}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export function PaymentTables({ onOpen }: { onOpen: (id: string) => void }) {
  const { timezone } = usePanelSession()
  const invoices = useInvoices()
  const summary = usePaymentsSummary()
  const compact = useMediaQuery('(width < 72rem)')
  const rows = invoices.items.map(item => toInvoiceRow(item, timezone ?? undefined))

  return (
    <section className="space-y-3" aria-labelledby="invoices-heading">
      {invoices.isLoading && <LoadingState label="Loading invoices" />}
      {invoices.error && <ErrorState message={invoices.error.message} onRetry={() => invoices.refetch()} />}
      {invoices.data && !rows.length && !invoices.error && (
        <EmptyState title="No invoices yet" message="Choose New invoice and select a completed job to bill the customer." />
      )}
      {rows.length > 0 && (
        <>
          <h2 id="invoices-heading" className="text-base font-semibold tracking-tight text-foreground">Invoices</h2>
          {compact ? (
            <InvoiceList rows={rows} onOpen={onOpen} />
          ) : (
            <DashboardTable
              label="Invoices"
              columns={invoiceColumns}
              rows={rows.map(r => [
                <Button
                  key={r.id}
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => onOpen(r.id)}
                  aria-label={`Open invoice ${r.number}`}
                  className="h-auto min-h-11 px-0 font-semibold text-foreground underline underline-offset-4"
                >
                  {r.number}
                </Button>,
                <span key="customer" className="break-words">{r.customer}</span>,
                <StatusBadge key="status" tone={r.tone}>{r.status}</StatusBadge>,
                <strong key="balance" className="font-semibold">{r.outstanding}</strong>,
                r.total,
                <span key="when" className="text-muted-foreground">{r.when}</span>,
                <span key="tradie" className="break-words text-muted-foreground">{r.tradie}</span>,
              ])}
            />
          )}
          <LoadMore
            loaded={rows.length}
            noun="invoices"
            total={summary.data?.invoiceCount}
            hasMore={!!invoices.hasNextPage}
            loading={invoices.isFetchingNextPage}
            onLoadMore={() => { void invoices.fetchNextPage() }}
          />
        </>
      )}
    </section>
  )
}
