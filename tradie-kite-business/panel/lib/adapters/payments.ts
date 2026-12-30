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

export function toPaymentMetrics(s: PaymentsSummary, timezone?: string): PaymentMetric[] {
  return [
    { label: 'Owed to you', value: formatAUD(s.owedCents), note: 'Outstanding invoices' },
    { label: 'Overdue', value: formatAUD(s.overdueCents), note: 'Past due', warn: true },
    { label: 'Paid this month', value: formatAUD(s.paidThisMonthCents), note: `GST ${formatAUD(s.gstCents)} included` },
    {
      label: 'Next payout',
      value: s.nextPayoutCents == null ? '–' : formatAUD(s.nextPayoutCents),
      note: s.nextPayoutAt ? formatDate(s.nextPayoutAt, timezone) : 'No payout scheduled',
    },
  ]
}
