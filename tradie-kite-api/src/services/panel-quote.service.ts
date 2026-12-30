import { and, eq } from 'drizzle-orm'
import {
  panelQuoteDetailSchema, panelQuoteLinkSchema, panelQuoteSavedSchema, type PanelQuoteDraft,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { quotes } from '../db/schema/quotes'
import { AppError } from '../utils/errors'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'
import { issueQuoteLink, ownQuote, quoteBusiness, quoteFields, quoteLines, unavailableQuote, writeQuoteDraft } from './quote.service'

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
    const [quote] = await tx.select({ ...quoteFields, customerName: customers.name, jobTitle: jobs.title })
      .from(quotes)
      .innerJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
      .leftJoin(jobs, and(eq(jobs.orgId, quotes.orgId), eq(jobs.id, quotes.jobId), eq(jobs.customerId, quotes.customerId)))
      .where(ownQuote(org.orgId, id)).for('share', { of: quotes })
    if (!quote) throw unavailableQuote()
    const business = await quoteBusiness(tx, org.orgId)
    if (quote.status === 'sent' && quote.validUntil && quote.validUntil < business.today) quote.status = 'expired'
    const items = await quoteLines(tx, org.orgId, id)
    if (!items.length) throw unavailableQuote()
    return panelQuoteDetailSchema.parse({
      ...quote, createdAt: quote.createdAt.toISOString(), updatedAt: quote.updatedAt.toISOString(),
      gstRegistered: business.gstRegistered === true, items,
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
