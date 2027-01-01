import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db, type DbTransaction } from '../../config/db'
import { customers } from '../../db/schema/customers'
import { jobs } from '../../db/schema/jobs'
import { quoteEvents, quotes } from '../../db/schema/quotes'
import { resolveDocumentLink } from '../../services/customer-link.service'
import { findEnquiryJob } from '../../services/enquiry-customer'
import { EntitlementService } from '../../services/entitlement.service'
import { ownQuote, quoteBusiness, quoteFields, quoteLines, requireQuotedJob, unavailableQuote } from '../../services/quote.service'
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

async function accessQuote(token: unknown, decision?: 'accepted' | 'declined') {
  const link = await resolveDocumentLink(token, 'quote')
  if (!link) throw unavailableQuote()
  const { orgId, targetId: id, hash } = link
  return withTenant(orgId, () => db.transaction(async tx => {
    // Both retries and different valid links converge on the same locked quote.
    const [quote] = await tx.select({ ...quoteFields, enquiryId: quotes.enquiryId, enquiryJob: quotes.enquiryJob }).from(quotes).where(ownQuote(orgId, id))
      .for(decision ? 'update' : 'share')
    if (!quote || !quote.validUntil || !['sent', 'accepted', 'declined'].includes(quote.status)) {
      throw unavailableQuote()
    }
    const org = await quoteBusiness(tx, orgId)
    const [valid] = await tx.execute(sql`select 1 from customer_link_tokens
      where org_id = ${orgId} and quote_id = ${id} and purpose = 'quote' and token_hash = ${hash}
        and revoked_at is null and expires_at > clock_timestamp() for share`)
    if (!valid || quote.validUntil < org.today) throw unavailableQuote()
    const items = await quoteLines(tx, orgId, id)
    if (!items.length) throw unavailableQuote()

    if (decision && quote.status !== decision) {
      if (quote.status !== 'sent') {
        throw new AppError('A decision has already been recorded.', 409, 'QUOTE_ALREADY_DECIDED')
      }
      if (decision === 'accepted') {
        quote.jobId = await acceptJob(tx, orgId, org.ownerId, quote, items[0].description)
      }
      await tx.update(quotes).set({ status: decision, jobId: quote.jobId, enquiryJob: null }).where(ownQuote(orgId, id))
      await tx.insert(quoteEvents).values({ orgId, quoteId: id, kind: decision })
      quote.status = decision
    }

    // Expose the document only. No customer contact details, internal IDs or profile data.
    return {
      businessName: org.name, validUntil: quote.validUntil, status: quote.status,
      totalCents: quote.totalCents, gstCents: quote.gstCents, items,
    }
  }))
}

export function registerQuoteDecisions(app: FastifyInstance) {
  app.get('/quote', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: await accessQuote(request.headers['x-customer-link']) }
  })

  app.post('/quote/decision', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const input = z.object({ decision: z.enum(['accepted', 'declined']) }).strict().safeParse(request.body)
    if (!input.success) throw new AppError('Choose accept or decline.', 422, 'INVALID_DECISION')
    return { success: true, data: await accessQuote(request.headers['x-customer-link'], input.data.decision) }
  })
}
