import { createHash } from 'node:crypto'
import { and, eq, isNull, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, type DB, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { idempotencyKeys } from '../db/schema/audit'
import { invoiceItems, invoices, invoiceSequence } from '../db/schema/invoices'
import { quotes } from '../db/schema/quotes'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { calculateInvoiceTotals, formatInvoiceNumber } from './invoice.service'
import { canReadQuotes, ownQuote, quoteLines } from './quote.service'
import { StorageService } from './storage.service'
import { ABNService } from './abn.service'
import { invoiceCreateBodySchema, type InvoiceCreateBody } from '@tradiemate/contracts'

const invoiceInput = invoiceCreateBodySchema

export async function readInvoiceIssuer(orgId: string, executor: DB | DbTransaction = db) {
  const [org] = await executor
    .select({
      abn: organisations.abn, name: organisations.name,
      gstRegistered: organisations.gstRegistered, timeZone: organisations.timezone,
      defaultInvoiceDueDays: organisations.defaultInvoiceDueDays,
    })
    .from(organisations).where(eq(organisations.id, orgId)).limit(1)
  if (!org) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
  const rawDueDays = org.defaultInvoiceDueDays
  const defaultInvoiceDueDays: 7 | 14 | 30 = rawDueDays === 14 || rawDueDays === 30 ? rawDueDays : 7
  return {
    abn: org.abn && ABNService.validateLuhn(org.abn) ? org.abn : null,
    name: org.name,
    gstRegistered: org.gstRegistered === true,
    timeZone: org.timeZone ?? 'Australia/Brisbane',
    defaultInvoiceDueDays,
  }
}

export function requireInvoiceKey(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 128) {
    throw new AppError('A valid Idempotency-Key is required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
  }
  return value.trim()
}

async function findInvoiceCustomer(tx: DbTransaction, orgId: string, jobId: string, customerId: string | undefined, panel: boolean) {
  const [job] = await tx.select({ customerId: jobs.customerId, status: jobs.status }).from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId))).limit(1).for(panel ? 'update' : 'share')
  if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
  if (panel) {
    // Serialize fresh keys for the same job and reopen an existing invoice even
    // if issuing it already changed the job state to INVOICED.
    const [existing] = await tx.select({ invoiceId: invoices.id }).from(invoices).where(and(
      eq(invoices.orgId, orgId), eq(invoices.jobId, jobId), ne(invoices.status, 'VOID'),
    )).limit(1)
    if (existing) throw new AppError('An invoice already exists for this job.', 409, 'INVOICE_ALREADY_EXISTS', existing)
    if (job.status !== 'COMPLETED' || !job.customerId) {
      throw new AppError('Choose a completed job with a customer.', 409, 'JOB_NOT_COMPLETED')
    }
  }
  if (job.status === 'CANCELLED') {
    throw new AppError('You can’t invoice a cancelled job.', 409, 'JOB_NOT_COMPLETED')
  }

  const linkedCustomerId = customerId ?? job.customerId
  if (linkedCustomerId) {
    const [customer] = await tx.select({ id: customers.id }).from(customers)
      .where(and(eq(customers.id, linkedCustomerId), eq(customers.orgId, orgId))).limit(1)
    if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    if (job.customerId && job.customerId !== linkedCustomerId) {
      throw new AppError('Use the customer linked to this job.', 409, 'INVOICE_CUSTOMER_MISMATCH')
    }
  }
  return { customerId: linkedCustomerId, jobCustomerId: job.customerId }
}

type Invoice = typeof invoices.$inferSelect
type CreatedInvoice = { statusCode: 201; body: { success: true; data: Invoice } }

// Preview and creation check the same agreement. Lock it until the resulting
// invoice (including a replacement after voiding) has been linked.
async function approvedLines(tx: DbTransaction, orgId: string, input: InvoiceCreateBody, jobCustomerId: string | null,
  lines: ReturnType<typeof calculateInvoiceTotals>['lines'], panel: boolean, gstRegistered: boolean) {
  const mismatch = () => new AppError('Reopen the job to check the accepted quote.', 409, 'INVOICE_QUOTE_CHANGED')
  if (!input.quoteId && !panel) return []
  if (!jobCustomerId) throw mismatch()
  const [accepted] = await tx.select({ id: quotes.id, optionGstRegistered: quotes.optionGstRegistered }).from(quotes).where(and(
    eq(quotes.orgId, orgId), eq(quotes.jobId, input.jobId),
    eq(quotes.customerId, jobCustomerId), eq(quotes.status, 'accepted'),
    input.quoteId ? eq(quotes.id, input.quoteId) : undefined,
  )).limit(1).for('update')
  if (!input.quoteId && !accepted) return []
  if (!input.quoteId || !accepted) throw mismatch()
  if (accepted.optionGstRegistered != null && accepted.optionGstRegistered !== gstRegistered) {
    throw new AppError('GST registration differs from the accepted quote.', 409, 'INVOICE_GST_CHANGED')
  }
  const approved = await quoteLines(tx, orgId, input.quoteId)
  if (!approved.length || approved.some((item, index) => {
    const line = lines[index]
    return !line || line.description !== item.description || Number(line.qty) !== item.quantity ||
      line.unitPriceCents !== item.unitPriceCents || line.lineTotalCents !== item.lineTotalCents
  })) throw mismatch()
  return approved
}

export async function prepareInvoiceDraft(
  tx: DbTransaction, orgId: string, input: InvoiceCreateBody, source: 'standard' | 'panel',
) {
  const panel = source === 'panel'
  const { customerId, jobCustomerId } = await findInvoiceCustomer(tx, orgId, input.jobId, input.customerId, panel)
  // Even a draft is numbered and can be collected directly, without an explicit send.
  const { abn, name, gstRegistered } = await readInvoiceIssuer(orgId, tx)
  if (!abn) throw new AppError('Verify your business ABN before creating an invoice.', 409, 'INVOICE_ABN_REQUIRED')
  if (input.expectedGstRegistered !== undefined && input.expectedGstRegistered !== gstRegistered) {
    throw new AppError('Your GST setting changed. Review the new total before creating this invoice.', 409, 'INVOICE_GST_CHANGED')
  }
  const totals = calculateInvoiceTotals(input.items, { gstRegistered })
  const approved = await approvedLines(tx, orgId, input, jobCustomerId, totals.lines, panel, gstRegistered)
  return { orgId, input, customerId, abn, name, gstRegistered, totals, approved }
}

/** Called within the same transaction as prepareInvoiceDraft. */
export async function writeInvoiceDraft(
  tx: DbTransaction, draft: Awaited<ReturnType<typeof prepareInvoiceDraft>>, tradieId: string, offlineInvoiceId?: string,
) {
  const { orgId, input, customerId, abn, name, gstRegistered, totals, approved } = draft
  const [sequence] = await tx.insert(invoiceSequence).values({ orgId, counter: 1 })
    .onConflictDoUpdate({ target: invoiceSequence.orgId, set: { counter: sql`${invoiceSequence.counter} + 1` } })
    .returning({ counter: invoiceSequence.counter })
  await EntitlementService.requireUsageLimit(tradieId, 'invoicesCreated', 'maxInvoicesPerMonth', tx)

  const [invoice] = await tx.insert(invoices).values({
    id: offlineInvoiceId,
    orgId,
    tradieId,
    jobId: input.jobId,
    customerId,
    invoiceNumber: formatInvoiceNumber(sequence.counter),
    sequenceNumber: sequence.counter,
    status: 'DRAFT',
    subtotalCents: totals.subtotalCents,
    gstCents: totals.gstCents,
    totalCents: totals.totalCents,
    gstRegisteredAtIssue: gstRegistered,
    abnAtIssue: abn,
    issuerNameAtIssue: name,
  }).onConflictDoNothing().returning()
  if (!invoice) throw new AppError('An invoice already exists for this job.', 409, 'INVOICE_ALREADY_EXISTS')

  if (input.quoteId) {
    await tx.update(quotes).set({ invoiceId: invoice.id }).where(ownQuote(orgId, input.quoteId))
  }
  await tx.insert(invoiceItems).values(totals.lines.map((line, index) => ({
    ...line, invoiceId: invoice.id, kind: approved[index]?.kind,
  })))
  await EntitlementService.incrementUsage(tradieId, 'invoicesCreated', tx)
  return invoice
}

export async function createInvoice(params: {
  orgId: string
  role: string
  tradieId: string
  body: unknown
  key: string
  offlineInvoiceId?: string
}): Promise<{ response: CreatedInvoice; replay: boolean }> {
  const { orgId, tradieId, key, offlineInvoiceId } = params
  const parsed = invoiceInput.safeParse(params.body)
  if (!parsed.success || (offlineInvoiceId !== undefined && !z.string().uuid().safeParse(offlineInvoiceId).success)) {
    throw new AppError('Invalid invoice details.', 422, 'VALIDATION_ERROR', parsed.success ? undefined : parsed.error.issues)
  }
  const input = parsed.data
  if (input.quoteId && !canReadQuotes(params.role)) {
    throw new AppError('Ask your business owner for quote access.', 403, 'QUOTE_ACCESS_REQUIRED')
  }
  const scope = `invoice.create:${orgId}`
  const requestHash = createHash('sha256').update(JSON.stringify({ input, offlineInvoiceId })).digest('hex')
  const keyPredicate = and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))

  return db.transaction(async (tx) => {
    const [claim] = await tx.insert(idempotencyKeys)
      .values({ orgId, scope, key, requestHash, expiresAt: new Date(Date.now() + 7 * 86_400_000) })
      .onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] })
      .returning({ id: idempotencyKeys.id })

    if (!claim) {
      const [previous] = await tx.select().from(idempotencyKeys).where(keyPredicate).limit(1)
      if (previous?.requestHash !== requestHash) {
        throw new AppError('Idempotency-Key already belongs to another invoice request.', 409, 'IDEMPOTENCY_CONFLICT')
      }
      if (previous.status !== 'completed' || !previous.response) {
        throw new AppError('Invoice creation is still in progress.', 409, 'INVOICE_IN_PROGRESS')
      }
      return { response: previous.response as CreatedInvoice, replay: true }
    }

    const draft = await prepareInvoiceDraft(tx, orgId, input, 'standard')
    const invoice = await writeInvoiceDraft(tx, draft, tradieId, offlineInvoiceId)
    const response: CreatedInvoice = { statusCode: 201, body: { success: true, data: invoice } }
    await tx.update(idempotencyKeys).set({ response, status: 'completed' }).where(keyPredicate)
    return { response, replay: false }
  })
}

export async function saveInvoiceSignature(orgId: string, invoiceId: string, signature: unknown) {
  if (typeof signature !== 'string' || signature.replace(/^data:image\/\w+;base64,/, '').length < 200) {
    throw new AppError('Please ask the customer to sign again.', 400, 'INVALID_SIGNATURE')
  }
  if (!z.string().uuid().safeParse(invoiceId).success) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  }
  const ownership = and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId))
  const [invoice] = await db.select().from(invoices).where(ownership).limit(1)
  if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
  if (invoice.signatureData === signature && invoice.signedAt) {
    return {
      invoiceId,
      status: invoice.status,
      signedAt: invoice.signedAt,
      hasSignature: true,
      signaturePath: `/api/v1/invoices/${invoice.id}/signature/file`,
    }
  }
  if (invoice.lockedAt) throw new AppError('This invoice is locked.', 409, 'INVOICE_LOCKED')

  const signatureKey = await StorageService.uploadSignature(invoice.tradieId, invoice.id, signature)
  const signedAt = new Date()
  const [updated] = await db.update(invoices)
    .set({ signatureData: signature, signatureUrl: signatureKey, signedAt, updatedAt: signedAt })
    .where(and(ownership, isNull(invoices.lockedAt)))
    .returning({ invoiceId: invoices.id, status: invoices.status, signedAt: invoices.signedAt })
  if (!updated) throw new AppError('This invoice is locked.', 409, 'INVOICE_LOCKED')
  return {
    ...updated,
    hasSignature: true,
    signaturePath: `/api/v1/invoices/${updated.invoiceId}/signature/file`,
  }
}
