'use client'

import { Button } from '../../../components/ui/button'
import { DashCard } from '../../../components/ui/card'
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
  const metrics = summary.data ? toPaymentMetrics(summary.data, timezone ?? undefined) : []
  return (
    <DashboardPage currentHref="/dashboard/payments" title="Payments"
      actions={<Button icon="plus" className="min-h-12!" onClick={() => setOpen('new')}>New invoice</Button>}>
      {open === 'new' ? (
        <InvoiceDraft onCancel={() => setOpen(null)} onOpen={(id, job) => setOpen({ id, job })} />
      ) : open ? <InvoiceDetails {...open} onClose={() => setOpen(null)} /> : null}
      {summary.isLoading && <LoadingState label="Loading payments" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
      {metrics.length ? (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, note, warn }) => (
            <DashCard key={label}>
              <dt className="text-[13px] text-tm-muted">{label}</dt>
              <dd className={`mt-1 text-[20px] font-semibold tracking-[-0.2px] tabular-nums ${warn ? 'text-tm-warn-text' : ''}`}>{value}</dd>
              <dd className="mt-0.5 text-[13px] text-tm-muted">{note}</dd>
            </DashCard>
          ))}
        </dl>
      ) : null}
      <PaymentTables onOpen={id => setOpen({ id })} />
    </DashboardPage>
  )
}
