'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { PriceBookButton } from '../../../components/price-book'
import { PanelPage } from '../../../components/panel-page'
import { ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { Button } from '../../../components/ui/button'
import { usePanelSession } from '../../panel-session'
import { usePaymentsSummary } from '../../../lib/queries/facade'
import { toPaymentMetrics } from '../../../lib/adapters/payments'
import { Receivables } from './Receivables'
import { PaymentTables } from './PaymentTables'
import { InvoiceDraft } from './InvoiceDraft'
import { InvoiceDetails, type InvoiceSelection } from './InvoiceDetails'

export default function PaymentsPage() {
  const { role } = usePanelSession()
  if (role === 'manager') return <Receivables />
  if (role !== 'owner') {
    return (
      <PanelPage title="Payments">
        <ForbiddenState message="Only the owner can see payments." />
      </PanelPage>
    )
  }
  return <Suspense><PaymentsRoute /></Suspense>
}

function PaymentsRoute() {
  const invoice = useSearchParams().get('invoice')
  const linked = z.string().uuid().safeParse(invoice)
  return <OwnerPayments key={linked.data ?? 'list'} linkedId={linked.data} />
}

function OwnerPayments({ linkedId }: { linkedId?: string }) {
  const [open, setOpen] = useState<InvoiceSelection | 'new' | null>(linkedId ? { id: linkedId } : null)
  const summary = usePaymentsSummary()
  const { timezone } = usePanelSession()
  const metrics = summary.data && !summary.error ? toPaymentMetrics(summary.data, timezone ?? undefined) : []

  return (
    <PanelPage
      title="Payments"
      actions={
        <>
          <PriceBookButton />
          <Button type="button" onClick={() => setOpen('new')}>
            <Plus className="size-4" aria-hidden="true" />
            New invoice
          </Button>
        </>
      }
    >
      {open === 'new' ? (
        <InvoiceDraft onCancel={() => setOpen(null)} onOpen={(id, job) => setOpen({ id, job })} />
      ) : open ? (
        <InvoiceDetails {...open} onClose={() => setOpen(null)} />
      ) : null}

      {summary.isLoading && <LoadingState label="Loading payments" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}

      {metrics.length > 0 && (
        <div className="space-y-2">
          <SummaryMetrics label="Payment summary in AUD" items={metrics} />
          <p className="text-xs text-muted-foreground">
            Invoice amounts are in AUD and include GST where applicable. Overdue balances are included in the amount owed.
          </p>
        </div>
      )}

      <PaymentTables onOpen={id => setOpen({ id })} />
    </PanelPage>
  )
}
