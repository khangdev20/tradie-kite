import { allPages } from '../components/shared/activity'
import { saveSnapshot, snapshotOwner } from '../offline/snapshots'
import type { InvoiceSummary as Invoice } from '../screens/invoices/InvoiceDetailScreen'
import api from './apiService'

const PAGE_SIZE = 100
const INVOICES_URL = `/invoices?limit=${PAGE_SIZE}`

export async function readInvoices({ saveOffline = true } = {}): Promise<Invoice[]> {
  const owner = snapshotOwner()
  const invoices = await allPages<Invoice>(async cursor => {
    const response = (await api.get(
      cursor ? INVOICES_URL + '&cursor=' + encodeURIComponent(cursor) : INVOICES_URL,
    )) as any
    const rows = response?.data?.invoices
    if (
      owner !== snapshotOwner() || response?.success !== true ||
      !Array.isArray(rows) ||
      !rows.every(
        row =>
          typeof row?.id === 'string' &&
          !!row.id &&
          typeof row.invoiceNumber === 'string' &&
          Number.isSafeInteger(row.totalCents) &&
          ['DRAFT', 'SENT', 'PAID', 'VOID', 'OVERDUE'].includes(row.status) &&
          Number.isFinite(Date.parse(row.createdAt)) &&
          [row.dueAt, row.paidAt].every(value => value == null || Number.isFinite(Date.parse(value))),
      )
    ) {
      throw new Error('Invalid invoices')
    }
    return { rows, next: response.data.meta?.nextCursor }
  })
  if (saveOffline) saveSnapshot(owner, 'invoices', invoices)
  return invoices
}
