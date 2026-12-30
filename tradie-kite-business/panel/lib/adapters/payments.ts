import type { InvoiceListItem, PaymentsSummary } from '../api/facade'
import { formatAUD, formatDate } from '../format'

export type InvoiceRow = {
  id: string
  number: string
  customer: string
  /** Person on the invoice's job (ADR-0042 B1); "—" when nobody is assigned. */
  tradie: string
  total: string
  outstanding: string
  status: string
  tone: 'danger' | 'positive' | 'warning' | 'neutral'
  when: string
}

export const invoiceStatus: Record<string, { label: string; tone: InvoiceRow['tone'] }> = {
  OVERDUE: { label: 'Overdue', tone: 'danger' },
  PAID: { label: 'Paid', tone: 'positive' },
  SENT: { label: 'Issued', tone: 'warning' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
  VOID: { label: 'Void', tone: 'neutral' },
}

export function toInvoiceRow(i: InvoiceListItem, timezone?: string): InvoiceRow {
  const s = invoiceStatus[i.status] ?? { label: i.status, tone: 'neutral' as const }
  const owing = i.status === 'SENT' || i.status === 'OVERDUE'
  const when = i.status === 'PAID' && i.paidAt ? `Paid ${formatDate(i.paidAt, timezone)}`
    : owing && i.dueAt ? `Due ${formatDate(i.dueAt, timezone)}` : '—'
  return {
    id: i.id,
    number: i.number,
    customer: i.customerName ?? '—',
    tradie: i.profileName ?? '—',
    total: formatAUD(i.totalCents),
    // A missing balance on an older response is unknown, never the face value.
    outstanding: owing && i.outstandingCents != null ? formatAUD(i.outstandingCents) : '—',
    status: s.label,
    tone: s.tone,
    when,
  }
}

export type PaymentMetric = { label: string; value: string; note: string; warn?: boolean }

function invoiceCount(count: number) {
  return `${count} invoice${count === 1 ? '' : 's'}`
}

export function toPaymentMetrics(s: PaymentsSummary, timezone?: string): PaymentMetric[] {
  const metrics: PaymentMetric[] = []
  if (s.invoiceCount || s.owedCents || s.overdueCents || s.paidThisMonthCents) {
    metrics.push(
      {
        label: 'Owed to you', value: formatAUD(s.owedCents),
        note: s.owedCount == null ? 'Outstanding invoices' : invoiceCount(s.owedCount),
      },
      {
        label: 'Overdue', value: formatAUD(s.overdueCents), warn: s.overdueCents > 0,
        note: s.overdueCount == null ? 'Part of the amount owed' : `${invoiceCount(s.overdueCount)} past due`,
      },
      {
        label: 'Paid this month', value: formatAUD(s.paidThisMonthCents),
        note: `Includes ${formatAUD(s.gstCents)} GST`,
      },
    )
  }
  if (s.nextPayoutCents != null || s.nextPayoutAt) {
    metrics.push({
      label: 'Next payout',
      value: s.nextPayoutCents == null ? 'Amount pending' : formatAUD(s.nextPayoutCents),
      note: s.nextPayoutAt ? `Expected ${formatDate(s.nextPayoutAt, timezone)}` : 'Date pending',
    })
  }
  return metrics
}
