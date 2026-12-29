import { and, eq, inArray, sql } from 'drizzle-orm'
import type { DbTransaction } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { jobs } from '../db/schema/jobs'
import { paymentAttempts } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'

type Scope = { orgId: string; invoiceId: string }

export const openStatuses: (typeof paymentAttempts.$inferSelect.status)[] = ['created', 'processing']
export const invoiceInOrg = (scope: Scope) => and(eq(invoices.id, scope.invoiceId), eq(invoices.orgId, scope.orgId))
export const openAttempt = (scope: Scope) => and(
  eq(paymentAttempts.orgId, scope.orgId),
  eq(paymentAttempts.invoiceId, scope.invoiceId),
  inArray(paymentAttempts.status, openStatuses),
)

// Send, void and every settlement path take the same row lock before checking state.
export async function lockInvoice(tx: DbTransaction, scope: Scope) {
  const [invoice] = await tx.select().from(invoices).where(invoiceInOrg(scope)).for('update')
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  return invoice
}

export async function setJobBilled(tx: DbTransaction, invoice: typeof invoices.$inferSelect, billed: boolean) {
  if (!invoice.jobId) return
  // An invoice must never reopen a cancelled job or complete one still in progress.
  await tx.update(jobs).set({
    status: billed ? 'INVOICED' : 'COMPLETED',
    version: sql`${jobs.version} + 1`,
    updatedAt: new Date(),
  }).where(and(
    eq(jobs.orgId, invoice.orgId), eq(jobs.id, invoice.jobId),
    eq(jobs.status, billed ? 'COMPLETED' : 'INVOICED'),
  ))
}
