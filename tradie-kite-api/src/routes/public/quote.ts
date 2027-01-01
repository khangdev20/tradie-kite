import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { publicQuoteSchema, quoteDecisionSchema, type QuoteDecision } from '@tradiemate/contracts'
import { includedInQuote, quoteSelectionTotals, validSelection } from '@tradiemate/domain'
import { db, type DbTransaction } from '../../config/db'
import { customers } from '../../db/schema/customers'
import { jobs } from '../../db/schema/jobs'
import { quoteEvents, quotes } from '../../db/schema/quotes'
import { resolveDocumentLink } from '../../services/customer-link.service'
import { findEnquiryJob } from '../../services/enquiry-customer'
import { EntitlementService } from '../../services/entitlement.service'
import { allocateQuoteGst, ownQuote, quoteBusiness, quoteFields, quoteOfferRows, requireQuotedJob, unavailableQuote } from '../../services/quote.service'
import { AppError } from '../../utils/errors'

type QuoteIntake = Pick<typeof quotes.$inferSelect, 'customerId' | 'jobId' | 'enquiryId' | 'enquiryJob'>

async function acceptJob(tx: DbTransaction, orgId: string, ownerId: string, quote: QuoteIntake, title: string) {
  const { customerId, enquiryId, enquiryJob } = quote
  const linked = enquiryId ? await findEnquiryJob(tx, orgId, enquiryId, quote) : null
  const jobId = linked?.id ?? quote.jobId
  if (jobId) {
    await requireQuotedJob(tx, orgId, customerId, jobId)
    return jobId
  }
  const source = enquiryJob?.source ?? (enquiryId ? 'PANEL' : 'WEBSITE')
  try {
    await EntitlementService.consumeJobSlot(ownerId, tx)
  } catch (error) {
    if (error instanceof AppError && error.code === 'SUBSCRIPTION_LIMIT_REACHED') {
      throw new AppError('Please contact the business to confirm this job.', 409, 'QUOTE_BOOKING_UNAVAILABLE')
    }
    throw error
  }
  const [customer] = await tx.update(customers).set({
    totalJobs: sql`${customers.totalJobs} + 1`, lastJobAt: new Date(), updatedAt: new Date(),
  }).where(and(eq(customers.id, customerId), eq(customers.orgId, orgId))).returning()
  if (!customer) throw unavailableQuote()
  const [job] = await tx.insert(jobs).values({
    orgId, tradieId: ownerId, customerId, title, status: 'UPCOMING', source, enquiryId,
    ...(enquiryId ? {
      address: enquiryJob?.address || enquiryJob?.suburb || 'Address TBC', suburb: enquiryJob?.suburb,
      callLogId: source === 'PHONE_CALL' ? enquiryId : undefined, estimatedDurationMin: 60,
    } : { address: customer.address, suburb: customer.suburb, state: customer.state, postcode: customer.postcode }),
  }).returning({ id: jobs.id })
  return job.id
}

async function accessQuote(token: unknown, input?: QuoteDecision) {
  const decision = input?.decision
  const selection = input?.selection
  const link = await resolveDocumentLink(token, 'quote')
  if (!link) throw unavailableQuote()
  const { orgId, targetId: id, hash } = link
  return withTenant(orgId, () => db.transaction(async tx => {
    // Both retries and different valid links converge on the same locked quote.
    const [quote] = await tx.select({ ...quoteFields, optionGstRegistered: quotes.optionGstRegistered, enquiryId: quotes.enquiryId, enquiryJob: quotes.enquiryJob }).from(quotes).where(ownQuote(orgId, id))
      .for(decision ? 'update' : 'share')
    if (!quote || !quote.validUntil || !['sent', 'accepted', 'declined'].includes(quote.status)) {
      throw unavailableQuote()
    }
    const org = await quoteBusiness(tx, orgId)
    const [valid] = await tx.execute(sql`select 1 from customer_link_tokens
      where org_id = ${orgId} and quote_id = ${id} and purpose = 'quote' and token_hash = ${hash}
        and revoked_at is null and expires_at > clock_timestamp() for share`)
    if (!valid || quote.validUntil < org.today) throw unavailableQuote()
    const rows = await quoteOfferRows(tx, orgId, id)
    if (!rows.length) throw unavailableQuote()
    const items = rows.map(row => row.item)
    const configured = quote.optionGstRegistered != null
    const alreadyDecided = () => new AppError('A decision has already been recorded.', 409, 'QUOTE_ALREADY_DECIDED')
    if (decision && quote.status !== 'sent' && decision !== quote.status) throw alreadyDecided()
    if (selection && (!configured || decision !== 'accepted')) {
      throw new AppError('Unexpected quote selection.', 422, 'INVALID_QUOTE_SELECTION')
    }

    if (decision === 'accepted' && configured) {
      if (!selection || !validSelection(items, selection)) {
        throw new AppError('Check the chosen package and extras.', 422, 'INVALID_QUOTE_SELECTION')
      }
      const totals = quoteSelectionTotals(items, quote.optionGstRegistered!, selection)
      const chosen = rows.map(({ item }, index) => includedInQuote(item, index, selection))
      if (quote.status === 'accepted' && rows.some((row, i) => row.selected !== chosen[i])) throw alreadyDecided()
      if (selection.expectedTotalCents !== totals.totalCents) {
        throw new AppError('Review the latest quote price.', 409, 'QUOTE_TOTAL_CHANGED')
      }
      if (quote.status === 'sent') {
        // One update for all lines, inside the same lock and transaction as the job and decision.
        const allocate = allocateQuoteGst(quote.optionGstRegistered!)
        const changes = rows.map((row, i) => ({
          id: row.id, selected: chosen[i], gst: chosen[i] ? allocate(row.item.lineTotalCents) : 0,
        }))
        await tx.execute(sql`update quote_items qi set is_selected = pick.selected, gst_cents = pick.gst
          from jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) as pick(id uuid, selected boolean, gst integer)
          where qi.org_id = ${orgId} and qi.quote_id = ${id} and qi.id = pick.id`)
        rows.forEach((row, index) => { row.selected = chosen[index] })
        Object.assign(quote, totals)
      }
    }

    if (decision && quote.status === 'sent') {
      if (decision === 'accepted') {
        const first = rows.find(row => row.selected && row.item.optionGroup)
          ?? rows.find(row => row.selected && !row.item.isOptional)
        if (!first) throw unavailableQuote()
        quote.jobId = await acceptJob(tx, orgId, org.ownerId, quote, first.item.description)
      }
      await tx.update(quotes).set({
        status: decision, jobId: quote.jobId, enquiryJob: null,
        totalCents: quote.totalCents, gstCents: quote.gstCents,
      }).where(ownQuote(orgId, id))
      await tx.insert(quoteEvents).values({ orgId, quoteId: id, kind: decision })
      quote.status = decision
    }

    // Expose the document only. No customer contact details, internal IDs or profile data.
    return publicQuoteSchema.parse({
      businessName: org.name, validUntil: quote.validUntil, status: quote.status,
      totalCents: quote.totalCents, gstCents: quote.gstCents,
      ...(configured && { gstRegistered: quote.optionGstRegistered }),
      items: quote.status === 'accepted' ? rows.filter(row => row.selected).map(row => row.item) : items,
    })
  }))
}

export function registerQuoteDecisions(app: FastifyInstance) {
  app.get('/quote', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: await accessQuote(request.headers['x-customer-link']) }
  })

  app.post('/quote/decision', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const input = quoteDecisionSchema.safeParse(request.body)
    if (!input.success) throw new AppError('Choose accept or decline.', 422, 'INVALID_DECISION')
    return { success: true, data: await accessQuote(request.headers['x-customer-link'], input.data) }
  })
}
