import type { PanelInvoiceDetail } from '@tradiemate/contracts/panel'
import { formatAUD } from '../../../lib/format'

type Totals = Pick<PanelInvoiceDetail, 'subtotalCents' | 'gstCents' | 'totalCents'>

export function InvoiceBreakdown({ totals, balance }: {
  totals: Totals
  balance?: Pick<PanelInvoiceDetail, 'paidCents' | 'outstandingCents'>
}) {
  return (
    <dl className="space-y-1 tabular-nums">
      <Amount label="Subtotal" cents={totals.subtotalCents} />
      <Amount label="GST" cents={totals.gstCents} />
      <Amount label="Total (AUD)" cents={totals.totalCents} />
      {balance && (
        <>
          <Amount label="Paid" cents={balance.paidCents} />
          <Amount label="Outstanding" cents={balance.outstandingCents} />
        </>
      )}
    </dl>
  )
}

function Amount({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex flex-wrap justify-between gap-2">
      <dt className="text-tm-os-muted">{label}</dt><dd className="font-medium">{formatAUD(cents)}</dd>
    </div>
  )
}
