import { automationOnline } from './quote-reminders'
import { depositsAvailable } from './quote-deposit'
import { invoices } from '../db/schema/invoices'
import { enquiryCustomer, enquiryJobContext } from './enquiry-customer'
import type { QuoteFromEnquiry } from '@tradiemate/contracts'
import { and, eq, sql } from 'drizzle-orm'
import {
  panelQuoteDetailSchema, panelQuoteLinkSchema, panelQuoteSentSchema, panelQuoteSavedSchema, type PanelQuoteDraft,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { quoteEvents, quotes } from '../db/schema/quotes'
import { AppError } from '../utils/errors'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'
import { issueQuoteLink, ownQuote, quoteBusiness, quoteFields, quoteDocument, unavailableQuote, writeQuoteDraft } from './quote.service'

async function requireQuoteActor(tx: DbTransaction, org: ResolvedOrg, profileId: string) {
  const actor = await requirePanelActor(tx, org, profileId)
  if (!actor.onboarded) {
    throw new AppError('The owner needs to complete onboarding to use quotes.', 403, 'ONBOARDING_INCOMPLETE')
  }
  return actor.accountId
}

export function getPanelQuote(org: ResolvedOrg, profileId: string, id: string) {
  return db.transaction(async tx => {
    await requireQuoteActor(tx, org, profileId)
    const [quote] = await tx.select({ ...quoteFields, autoNudgeEnabled: quotes.autoNudgeEnabled,
      depositPaid: sql<boolean>`${quotes.depositCents} > 0 and coalesce(${invoices.paidCents}, 0) >= ${quotes.depositCents}`,
      optionGstRegistered: quotes.optionGstRegistered, sentAt: quotes.sentAt, nudgeCount: quotes.nudgeCount, fromEnquiry: sql<boolean>`${quotes.enquiryId} is not null`, jobScheduledAt: jobs.scheduledAt, jobStatus: jobs.status, customerName: customers.name, jobTitle: jobs.title })
      .from(quotes)
      .innerJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
      .leftJoin(invoices, and(eq(invoices.orgId, quotes.orgId), eq(invoices.id, quotes.invoiceId)))
      .leftJoin(jobs, and(eq(jobs.orgId, quotes.orgId), eq(jobs.id, quotes.jobId), eq(jobs.customerId, quotes.customerId)))
      .where(ownQuote(org.orgId, id)).for('share', { of: quotes })
    if (!quote) throw unavailableQuote()
    const business = await quoteBusiness(tx, org.orgId)
    if (quote.status === 'sent' && quote.validUntil && quote.validUntil < business.today) quote.status = 'expired'
    const items = await quoteDocument(tx, org.orgId, id, quote.status === 'accepted')
    if (!items.length) throw unavailableQuote()
    return panelQuoteDetailSchema.parse({
      ...quote, autoNudgeAvailable: await automationOnline(org.orgId),
      depositsAvailable: await depositsAvailable(tx, org.orgId), sentAt: quote.sentAt?.toISOString() ?? null, jobScheduledAt: quote.jobScheduledAt?.toISOString() ?? null, createdAt: quote.createdAt.toISOString(), updatedAt: quote.updatedAt.toISOString(),
      gstRegistered: quote.optionGstRegistered ?? (business.gstRegistered === true), items,
    })
  })
}

export function savePanelQuote(
  org: ResolvedOrg, ctx: PanelWriteContext, draft: PanelQuoteDraft, edit?: { id: string; updatedAt: string },
) {
  const { orgId } = org
  const { profileId, requestId } = ctx
  const action = edit ? 'quote.updated' : 'quote.created'
  const intent = panelWriteIntent(orgId, ctx, action, { draft, edit })
  return db.transaction(async tx => {
    const accountId = await requireQuoteActor(tx, org, profileId)
    const saved = await intent.claim(tx)
    if (saved) return panelQuoteSavedSchema.parse(saved.response)
    const quote = await writeQuoteDraft(tx, orgId, draft, edit)
    const result = panelQuoteSavedSchema.parse({ id: quote.id, updatedAt: quote.updatedAt.toISOString() })
    await InternalAuditService.write({
      orgId, accountId, requestId, profileId, entity: 'quote', entityId: quote.id, action,
    }, tx)
    await intent.complete(tx, result)
    return result
  })
}

export function sharePanelQuote(org: ResolvedOrg, ctx: PanelWriteContext, id: string, updatedAt: string) {
  const { orgId } = org
  const { profileId, requestId } = ctx
  const intent = panelWriteIntent(orgId, ctx, 'quote.link_issued', { id, updatedAt })
  return db.transaction(async tx => {
    const accountId = await requireQuoteActor(tx, org, profileId)
    if (await intent.claim(tx)) {
      throw new AppError('Link already created. Reopen the quote to create another link.', 409, 'LINK_ALREADY_ISSUED')
    }
    const result = panelQuoteLinkSchema.parse(await issueQuoteLink(tx, orgId, id, updatedAt))
    await InternalAuditService.write({
      orgId, accountId, requestId, profileId, entity: 'quote', entityId: id, action: 'quote.link_issued',
    }, tx)
    // The link exists only in this response. A lost response requires a new,
    // explicit share action and reuses the quote's original expiry.
    await intent.complete(tx, { id })
    return result
  })
}

// Sending is external to the Panel. A link or a clipboard operation is never evidence of a send.
export function markQuoteSent(org: ResolvedOrg, ctx: PanelWriteContext, id: string, updatedAt: string, autoNudgeEnabled?: boolean) {
  const { orgId } = org
  const intent = panelWriteIntent(orgId, ctx, 'quote.sent', { id, updatedAt, autoNudgeEnabled })
  return db.transaction(async tx => {
    const accountId = await requireQuoteActor(tx, org, ctx.profileId)
    const prior = await intent.claim(tx)
    if (prior) return panelQuoteSentSchema.parse(prior.response)
    const [quote] = await tx.select({ ...quoteFields, sentAt: quotes.sentAt, auto: quotes.autoNudgeEnabled, count: quotes.nudgeCount })
      .from(quotes).where(ownQuote(orgId, id)).for('update')
    if (!quote) throw unavailableQuote()
    const business = await quoteBusiness(tx, orgId)
    if (quote.status !== 'sent' || !quote.validUntil || quote.validUntil < business.today ||
        ((!quote.sentAt || autoNudgeEnabled !== undefined) && quote.updatedAt.toISOString() !== updatedAt)) {
      throw new AppError('This quote changed. Reopen it.', 409, 'QUOTE_CHANGED')
    }
    if (autoNudgeEnabled !== undefined && autoNudgeEnabled !== quote.auto) {
      if (autoNudgeEnabled && (quote.count >= 2 || !await automationOnline(orgId))) {
        throw new AppError('Automatic reminders are unavailable. Check SMS setup and worker status.', 409, 'QUOTE_REMINDERS_UNAVAILABLE')
      }
      await tx.update(quotes).set({ autoNudgeEnabled, autoNudgeProfileId: autoNudgeEnabled ? ctx.profileId : null })
        .where(ownQuote(orgId, id))
      await InternalAuditService.write({
        orgId, accountId, requestId: ctx.requestId, profileId: ctx.profileId,
        action: 'quote.reminders', entity: 'quote', entityId: id, changes: { autoNudgeEnabled },
      }, tx)
    }
    const sentAt = quote.sentAt ?? new Date()
    if (!quote.sentAt) {
      await tx.update(quotes).set({ sentAt }).where(ownQuote(orgId, id))
      await tx.insert(quoteEvents).values({ orgId, quoteId: id, kind: 'sent', at: sentAt, reason: 'confirmed_external' })
      await InternalAuditService.write({
        orgId, accountId, requestId: ctx.requestId, profileId: ctx.profileId,
        action: 'quote.sent', entity: 'quote', entityId: id, changes: { source: 'confirmed_external' },
      }, tx)
    }
    const result = { id, sentAt: sentAt.toISOString() }
    await intent.complete(tx, result)
    return result
  })
}

// A retry after a lost Panel response (even from another profile) must return the same draft.
export function quoteFromEnquiry(org: ResolvedOrg, ctx: PanelWriteContext, input: QuoteFromEnquiry) {
  const { orgId } = org
  const { profileId, requestId } = ctx
  const intent = panelWriteIntent(orgId, ctx, 'quote.from_enquiry', input)
  return db.transaction(async tx => {
    const accountId = await requireQuoteActor(tx, org, profileId)
    const saved = await intent.claim(tx)
    if (saved) return saved.response as { customerId: string; quoteId: string }
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'panel-enquiry:' + orgId + ':' + input.enquiryId}, 0))`)
    const [linked] = await tx.select({ customerId: quotes.customerId, quoteId: quotes.id }).from(quotes)
      .where(and(eq(quotes.orgId, orgId), eq(quotes.enquiryId, input.enquiryId)))
    if (linked) {
      await intent.complete(tx, linked)
      return linked
    }
    const [job] = await tx.select({ customerId: jobs.customerId, id: jobs.id }).from(jobs)
      .where(and(eq(jobs.orgId, orgId), eq(jobs.enquiryId, input.enquiryId)))
    const customerId = job?.customerId ?? (await enquiryCustomer(tx, org, input)).id
    const draft = await writeQuoteDraft(tx, orgId, { customerId, jobId: job?.id,
      items: [{ kind: 'labour', description: input.message.slice(0, 250), quantity: 1, unitPriceCents: input.amountCents }],
    })
    await tx.update(quotes).set({
      enquiryId: input.enquiryId, enquiryJob: job ? null : enquiryJobContext(input),
    }).where(ownQuote(orgId, draft.id))
    const result = { customerId, quoteId: draft.id }
    await InternalAuditService.write({ orgId, requestId, profileId, accountId, action: 'quote.from_enquiry',
      entity: 'quote', entityId: draft.id, changes: { enquiryId: input.enquiryId, customerId } }, tx)
    await intent.complete(tx, result)
    return result
  })
}
