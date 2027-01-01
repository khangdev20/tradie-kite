import type { PanelInvoiceDetail } from '@tradiemate/contracts/panel'
import { formatAUD } from '../../../lib/format'

type Totals = Pick<PanelInvoiceDetail, 'subtotalCents' | 'gstCents' | 'totalCents'>

export function InvoiceBreakdown({ totals, balance }: {
  totals: Totals
  balance?: Pick<PanelInvoiceDetail, 'paidCents' | 'outstandingCents'>
}) {
  return (
    <dl className="space-y-1.5 text-sm tabular-nums">
      <Amount label="Subtotal" cents={totals.subtotalCents} />
      <Amount label="GST" cents={totals.gstCents} />
      <Amount label="Total (AUD)" cents={totals.totalCents} strong />
      {balance && (
        <>
          <Amount label="Paid" cents={balance.paidCents} />
          <Amount label="Outstanding" cents={balance.outstandingCents} strong />
        </>
      )}
    </dl>
  )
}

function Amount({ label, cents, strong = false }: { label: string; cents: number; strong?: boolean }) {
  return (
    <div className="flex flex-wrap justify-between gap-2">
      <dt className={strong ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{label}</dt>
      <dd className={strong ? 'font-semibold text-foreground' : 'font-medium text-foreground'}>{formatAUD(cents)}</dd>
    </div>
  )
}
