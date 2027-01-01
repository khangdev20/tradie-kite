import { and, asc, desc, eq, ilike, isNotNull, ne, or, sql } from 'drizzle-orm'
import {
  cursorPageSchema, panelInvoiceDetailSchema, panelInvoiceJobDetailSchema, panelInvoiceJobSchema,
  panelInvoiceLinkSchema, panelInvoicePreviewSchema, panelInvoiceSavedSchema,
  type InvoiceJobsQuery, type PanelInvoiceCreateBody, type PanelInvoicePreviewBody,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customerWebOrigin } from '../config/integrations'
import { customers } from '../db/schema/customers'
import { invoiceItems, invoices } from '../db/schema/invoices'
import { jobs } from '../db/schema/jobs'
import { quoteItems, quotes } from '../db/schema/quotes'
import { AppError } from '../utils/errors'
import { issueDocumentLink } from './customer-link.service'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { invoiceDates } from './invoice-dates'
import { issueInvoice } from './invoice-issue.service'
import { invoiceInOrg, lockInvoice } from './invoice-lifecycle.service'
import { prepareInvoiceDraft, readInvoiceIssuer, writeInvoiceDraft } from './invoice-write.service'
import { panelWriteIntent, requirePanelActor, requirePanelOwner, type PanelWriteContext } from './panel-create.service'
import { acceptedJobQuotes } from './quote.service'

async function requireInvoiceOwner(tx: DbTransaction, org: ResolvedOrg, profileId: string) {
  const actor = await requirePanelOwner(tx, org, profileId)
  if (!actor.onboarded) {
    throw new AppError('Complete onboarding before using invoices.', 403, 'ONBOARDING_INCOMPLETE')
  }
}

function invoiceJobs(tx: DbTransaction) {
  return tx.select({
    jobId: jobs.id, title: jobs.title, customerId: customers.id, customerName: customers.name, invoiceId: invoices.id,
  }).from(jobs)
    .innerJoin(customers, and(eq(customers.orgId, jobs.orgId), eq(customers.id, jobs.customerId)))
    .leftJoin(invoices, and(eq(invoices.orgId, jobs.orgId), eq(invoices.jobId, jobs.id), ne(invoices.status, 'VOID')))
}

function eligible(orgId: string) {
  return and(eq(jobs.orgId, orgId), or(
    eq(jobs.status, 'COMPLETED'), and(eq(jobs.status, 'INVOICED'), isNotNull(invoices.id)),
  ))
}

export function listInvoiceJobs(org: ResolvedOrg, profileId: string, { cursor, q, limit }: InvoiceJobsQuery) {
  return db.transaction(async tx => {
    await requireInvoiceOwner(tx, org, profileId)
    const pattern = q && '%' + q.replace(/[\\%_]/g, '\\$&') + '%'
    let after
    if (cursor) {
      // Keep the database's full timestamp precision for stable keyset paging.
      const [anchor] = await tx.select({ at: sql<string>`${jobs.createdAt}::text` }).from(jobs)
        .where(and(eq(jobs.orgId, org.orgId), eq(jobs.id, cursor)))
      if (!anchor) throw new AppError('Invalid cursor.', 422, 'INVALID_CURSOR')
      after = sql`(${jobs.createdAt}, ${jobs.id}) < (${anchor.at}::timestamptz, ${cursor}::uuid)`
    }
    const rows = await invoiceJobs(tx).where(and(
      eligible(org.orgId), after, pattern ? or(ilike(jobs.title, pattern), ilike(customers.name, pattern)) : undefined,
    )).orderBy(desc(jobs.createdAt), desc(jobs.id)).limit(limit + 1)
    return cursorPageSchema(panelInvoiceJobSchema).parse({
      items: rows.slice(0, limit), nextCursor: rows.length > limit ? rows[limit - 1].jobId : null,
    })
  })
}

export function getInvoiceJob(org: ResolvedOrg, profileId: string, id: string) {
  return db.transaction(async tx => {
    await requireInvoiceOwner(tx, org, profileId)
    const [job] = await invoiceJobs(tx).where(and(eligible(org.orgId), eq(jobs.id, id))).for('share', { of: jobs })
    if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
    const { abn, gstRegistered } = await readInvoiceIssuer(org.orgId, tx)
    const choices = await acceptedJobQuotes(org.orgId, id, tx)
    return panelInvoiceJobDetailSchema.parse({
      ...job, hasAbn: !!abn, gstRegistered,
      acceptedQuotes: choices.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })),
    })
  })
}

export function previewPanelInvoice(org: ResolvedOrg, profileId: string, body: PanelInvoicePreviewBody) {
  return db.transaction(async tx => {
    await requireInvoiceOwner(tx, org, profileId)
    const { totals } = await prepareInvoiceDraft(tx, org.orgId, body, 'panel')
    return panelInvoicePreviewSchema.parse(totals)
  })
}

function outstanding(row: Pick<typeof invoices.$inferSelect, 'status' | 'totalCents' | 'paidCents'>) {
  return row.status === 'SENT' || row.status === 'OVERDUE' ? Math.max(0, row.totalCents - row.paidCents) : 0
}

export function getPanelInvoice(org: ResolvedOrg, profileId: string, id: string) {
  return db.transaction(async tx => {
    await requireInvoiceOwner(tx, org, profileId)
    const dates = invoiceDates(org.orgId)
    const [invoice] = await tx.select({
      id: invoices.id, status: dates.status, number: invoices.invoiceNumber, jobId: invoices.jobId,
      jobTitle: jobs.title, customerId: invoices.customerId, customerName: customers.name,
      subtotalCents: invoices.subtotalCents, gstCents: invoices.gstCents, totalCents: invoices.totalCents,
      paidCents: invoices.paidCents, issuedAt: invoices.issuedAt, dueAt: dates.dueAt,
      sentAt: invoices.sentAt, paidAt: invoices.paidAt, quoteId: quotes.id,
      approvedLineCount: sql<number>`(select count(*)::int from ${quoteItems}
        where ${quoteItems.orgId} = ${invoices.orgId} and ${quoteItems.quoteId} = ${quotes.id} and ${quoteItems.isSelected})`,
    }).from(invoices)
      .leftJoin(customers, and(eq(customers.orgId, invoices.orgId), eq(customers.id, invoices.customerId)))
      .leftJoin(jobs, and(eq(jobs.orgId, invoices.orgId), eq(jobs.id, invoices.jobId)))
      .leftJoin(quotes, and(eq(quotes.orgId, invoices.orgId), eq(quotes.invoiceId, invoices.id)))
      .where(invoiceInOrg({ orgId: org.orgId, invoiceId: id })).for('share', { of: invoices })
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    const items = await tx.select({
      description: invoiceItems.description, quantity: sql`${invoiceItems.qty}`.mapWith(Number),
      unitPriceCents: invoiceItems.unitPriceCents, lineTotalCents: invoiceItems.lineTotalCents,
    }).from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id)).orderBy(asc(invoiceItems.sortOrder))
    return panelInvoiceDetailSchema.parse({
      ...invoice, items, outstandingCents: outstanding(invoice), issuedAt: invoice.issuedAt.toISOString(),
      // Some paid invoices predate the paid_cents column.
      paidCents: invoice.status === 'PAID' ? invoice.totalCents : invoice.paidCents,
      dueAt: invoice.dueAt?.toISOString() ?? null, sentAt: invoice.sentAt?.toISOString() ?? null,
      paidAt: invoice.paidAt?.toISOString() ?? null,
    })
  })
}

type Command = { action: 'invoice.created'; body: PanelInvoiceCreateBody }
  | { action: 'invoice.issued' | 'invoice.link_issued'; id: string; expectedOutstandingCents: number }

/** The actor check, intent, invoice change and audit entry commit together.
 * Link tokens are returned once and never written to the replay store. */
export function changePanelInvoice(org: ResolvedOrg, ctx: PanelWriteContext, command: Command) {
  const { orgId, ownerId } = org
  const { profileId, requestId } = ctx
  const { action } = command
  const intent = panelWriteIntent(orgId, ctx, action, command)
  return db.transaction(async tx => {
    const collector = action === 'invoice.link_issued' ? await requirePanelActor(tx, org, profileId) : null
    if (!collector) await requireInvoiceOwner(tx, org, profileId)
    if (collector && !collector.onboarded) throw new AppError('Complete business setup.', 403, 'ONBOARDING_INCOMPLETE')
    const saved = await intent.claim(tx)
    if (saved) {
      if (action === 'invoice.link_issued') {
        throw new AppError('Reopen the invoice to create another link.', 409, 'LINK_ALREADY_ISSUED')
      }
      return panelInvoiceSavedSchema.parse(saved.response)
    }

    let id: string
    let link
    if (command.action === 'invoice.created') {
      const draft = await prepareInvoiceDraft(tx, orgId, command.body, 'panel')
      if (draft.totals.totalCents !== command.body.expectedTotalCents) {
        throw new AppError('Review the new invoice total.', 409, 'INVOICE_TOTAL_CHANGED')
      }
      id = (await writeInvoiceDraft(tx, draft, ownerId)).id
    } else {
      id = command.id
      const invoice = await lockInvoice(tx, { orgId, invoiceId: id })
      if (collector?.role === 'manager' && outstanding(invoice) <= 0) {
        throw new AppError('Open invoice not found.', 404, 'INVOICE_NOT_FOUND')
      }
      const issue = action === 'invoice.issued'
      if (!issue && !['SENT', 'OVERDUE', 'PAID'].includes(invoice.status)) {
        throw new AppError('Only issued invoices and receipts can be shared.', 409, 'INVOICE_NOT_ISSUED')
      }
      if (command.expectedOutstandingCents !== (issue ? invoice.totalCents - invoice.paidCents : outstanding(invoice))) {
        throw new AppError('Check the current invoice balance.', 409, 'INVOICE_BALANCE_CHANGED')
      }
      if (!issue && invoice.status !== 'PAID' && outstanding(invoice) === 0) {
        throw new AppError('This invoice has no balance to collect.', 409, 'INVOICE_NOT_PAYABLE')
      }
      if (issue) {
        await issueInvoice(tx, invoice)
      } else {
        const origin = customerWebOrigin()
        const { token, expiresAt } = await issueDocumentLink(tx, orgId, id, 'pay')
        link = panelInvoiceLinkSchema.parse({ url: `${origin}/invoice#${token}`, expiresAt: expiresAt.toISOString() })
      }
    }
    await InternalAuditService.write({
      orgId, accountId: collector?.accountId ?? ownerId, requestId, profileId, entity: 'invoice', entityId: id, action,
    }, tx)
    const result = panelInvoiceSavedSchema.parse({ id })
    await intent.complete(tx, result)
    return link ?? result
  })
}
