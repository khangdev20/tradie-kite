import { format } from 'date-fns'
import { toZonedTime } from 'date-fns-tz'
import type { TFunction } from 'i18next'
import { i18n } from '../../i18n'
import type { InvoiceSummary } from './InvoiceDetailScreen'

// Display and filter by the issuer's calendar. Older snapshots only have device dates.
export function invoiceDate(value: string | Date, timeZone?: string): Date {
  return timeZone ? toZonedTime(value, timeZone) : new Date(value)
}

export function invoiceDateLine(item: InvoiceSummary, t: TFunction = i18n.t, language = i18n.language): string {
  const day = (iso: string) => Number.isFinite(Date.parse(iso))
    ? format(invoiceDate(iso, item.timeZone), language === 'zh-Hans' ? 'yyyy年M月d日' : 'd MMM yyyy')
    : t('invoices.unknownDate')
  if (item.status === 'PAID') {
    return item.paidAt ? `${t('invoices.paid')} ${day(item.paidAt)}` : t('invoices.noPayment')
  }
  if (item.dueAt && item.status !== 'DRAFT' && item.status !== 'VOID') return `${t('invoices.due')} ${day(item.dueAt)}`
  return `${t('invoices.created')} ${day(item.createdAt)}`
}
