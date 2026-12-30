import { addDays } from 'date-fns'
import type { DbTransaction } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { AppError } from '../utils/errors'
import { invoiceInOrg, setJobBilled } from './invoice-lifecycle.service'
import { readInvoiceIssuer } from './invoice-write.service'

const DEFAULT_DUE_DAYS = 7

/** Both clients lock the invoice before issuing. Issuing never sends a message. */
export async function issueInvoice(tx: DbTransaction, invoice: typeof invoices.$inferSelect) {
  const { orgId, id: invoiceId, status } = invoice
  if (status === 'PAID' || status === 'VOID') {
    throw new AppError('Paid or void invoices cannot be sent.', 409, 'INVOICE_CANNOT_SEND')
  }
  if (status === 'SENT' || status === 'OVERDUE') {
    return { invoiceId, status, sentAt: invoice.sentAt, dueAt: invoice.dueAt, alreadySent: true }
  }
  const legacyIssuer = invoice.abnAtIssue ? null : await readInvoiceIssuer(orgId, tx)
  if (!invoice.abnAtIssue && !legacyIssuer?.abn) {
    throw new AppError('Verify your business ABN before sending an invoice.', 409, 'INVOICE_ABN_REQUIRED')
  }
  const sentAt = new Date()
  const dueAt = invoice.dueAt ?? addDays(sentAt, DEFAULT_DUE_DAYS)
  await tx.update(invoices).set({
    status: 'SENT', sentAt, dueAt, updatedAt: sentAt,
    ...(legacyIssuer ? { abnAtIssue: legacyIssuer.abn, issuerNameAtIssue: legacyIssuer.name, pdfUrl: null } : {}),
  }).where(invoiceInOrg({ orgId, invoiceId })).returning({ id: invoices.id })
  await setJobBilled(tx, invoice, true)
  return { invoiceId, status: 'SENT', sentAt, dueAt, alreadySent: false }
}
