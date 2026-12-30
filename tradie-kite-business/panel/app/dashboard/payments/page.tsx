'use client'

import { Button } from '../../../components/ui/button'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { z } from 'zod'
import { DashboardPage } from '@tradiemate/ui'
import { usePanelSession } from '../../panel-session'
import { usePaymentsSummary } from '../../../lib/queries/facade'
import { toPaymentMetrics } from '../../../lib/adapters/payments'
import { ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { PaymentTables } from './PaymentTables'
import { InvoiceDraft } from './InvoiceDraft'
import { InvoiceDetails, type InvoiceSelection } from './InvoiceDetails'

export default function PaymentsPage() {
  if (usePanelSession().role !== 'owner') return <ForbiddenState message="Only the owner can see payments." />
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
    <DashboardPage currentHref="/dashboard/payments" title="Payments"
      actions={<Button icon="plus" className="min-h-12!" onClick={() => setOpen('new')}>New invoice</Button>}>
      {open === 'new' ? (
        <InvoiceDraft onCancel={() => setOpen(null)} onOpen={(id, job) => setOpen({ id, job })} />
      ) : open ? <InvoiceDetails {...open} onClose={() => setOpen(null)} /> : null}
      {summary.isLoading && <LoadingState label="Loading payments" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
      {metrics.length > 0 && (
        <div className="mb-5">
          <SummaryMetrics label="Payment summary in AUD" items={metrics} />
          <p className="mt-2 text-[13px] text-tm-os-muted">
            Invoice amounts are in AUD and include GST where applicable. Overdue balances are included in the amount owed.
          </p>
        </div>
      )}
      <PaymentTables onOpen={id => setOpen({ id })} />
    </DashboardPage>
  )
}
