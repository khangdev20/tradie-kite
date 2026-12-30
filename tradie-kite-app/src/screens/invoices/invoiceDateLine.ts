import { format } from 'date-fns'
import type { TFunction } from 'i18next'
import { i18n } from '../../i18n'
import type { InvoiceSummary } from './InvoiceDetailScreen'

export function invoiceDateLine(item: InvoiceSummary, t: TFunction = i18n.t, language = i18n.language): string {
  const day = (iso: string) => Number.isFinite(Date.parse(iso))
    ? format(new Date(iso), language === 'zh-Hans' ? 'yyyy年M月d日' : 'd MMM yyyy')
    : t('invoices.unknownDate')
  if (item.status === 'PAID') {
    return item.paidAt ? `${t('invoices.paid')} ${day(item.paidAt)}` : t('invoices.noPayment')
  }
  if (item.dueAt && item.status !== 'DRAFT' && item.status !== 'VOID') return `${t('invoices.due')} ${day(item.dueAt)}`
  return `${t('invoices.created')} ${day(item.createdAt)}`
}
