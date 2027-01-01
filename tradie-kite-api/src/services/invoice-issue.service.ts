import type { DbTransaction } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { AppError } from '../utils/errors'
import { invoiceInOrg, setJobBilled } from './invoice-lifecycle.service'
import { readInvoiceIssuer } from './invoice-write.service'
import { invoiceDates, invoiceDueAt } from './invoice-dates'

/** Both clients lock the invoice before issuing. Issuing never sends a message. */
export async function issueInvoice(tx: DbTransaction, invoice: typeof invoices.$inferSelect) {
  const { orgId, id: invoiceId, status } = invoice
  if (status === 'PAID' || status === 'VOID') {
    throw new AppError('Paid or void invoices cannot be sent.', 409, 'INVOICE_CANNOT_SEND')
  }
  if (status === 'SENT' || status === 'OVERDUE') {
    const [dates] = await tx.select(invoiceDates(orgId)).from(invoices).where(invoiceInOrg({ orgId, invoiceId })).limit(1)
    return { invoiceId, ...dates, sentAt: invoice.sentAt, alreadySent: true }
  }
  const issuer = await readInvoiceIssuer(orgId, tx)
  if (!invoice.abnAtIssue && !issuer.abn) {
    throw new AppError('Verify your business ABN before sending an invoice.', 409, 'INVOICE_ABN_REQUIRED')
  }
  const sentAt = new Date()
  // ADR-0176: Snapshot the organisation's default payment terms at first issue.
  // Already-issued invoices never change due date if defaults change later.
  const dueAt = invoiceDueAt(sentAt, issuer.timeZone, issuer.defaultInvoiceDueDays)
  await tx.update(invoices).set({
    status: 'SENT', issuedAt: sentAt, sentAt, dueAt, updatedAt: sentAt, pdfUrl: null, pdfGeneratedAt: null,
    ...(!invoice.abnAtIssue ? { abnAtIssue: issuer.abn, issuerNameAtIssue: issuer.name } : {}),
  }).where(invoiceInOrg({ orgId, invoiceId })).returning({ id: invoices.id })
  await setJobBilled(tx, invoice, true)
  return { invoiceId, status: 'SENT', sentAt, dueAt, timeZone: issuer.timeZone, overdueDays: null, alreadySent: false }
}
