import { and, desc, eq, sql } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { db } from '../../config/db'
import { customers } from '../../db/schema/customers'
import { quotes } from '../../db/schema/quotes'
import { canReadQuotes, ownQuote, quoteBusiness, quoteFields, quoteDocument, saveQuote, shareQuote, unavailableQuote } from '../../services/quote.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'

function business(request: FastifyRequest) {
  const { role, orgId } = requireTenant(request)
  if (!canReadQuotes(role)) {
    throw new AppError('Ask your business owner for quote access.', 403, 'QUOTE_ACCESS_REQUIRED')
  }
  return orgId
}

function quoteId(request: FastifyRequest) {
  const route = z.object({ id: z.string().uuid() }).safeParse(request.params)
  if (!route.success) throw unavailableQuote()
  return route.data.id
}

const version = z.object({ updatedAt: z.string().datetime() })
const customerJoin = and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId))

// Mounted after the invoice group's auth and onboarding hooks.
export function registerQuoteActions(app: FastifyInstance) {
  app.get('/quotes', async request => {
    const orgId = business(request)
    const query = z.object({ cursor: z.string().uuid().optional() }).safeParse(request.query)
    if (!query.success) throw new AppError('Invalid quote cursor.', 422, 'INVALID_CURSOR')
    const { cursor } = query.data
    return db.transaction(async tx => {
      const org = await quoteBusiness(tx, orgId)
      const page = await tx.select({ ...quoteFields, customerName: customers.name })
        .from(quotes).innerJoin(customers, customerJoin)
        .where(and(eq(quotes.orgId, orgId), cursor
          ? sql`(${quotes.createdAt}, ${quotes.id}) < (select created_at, id from quotes where org_id = ${orgId} and id = ${cursor})`
          : undefined))
        .orderBy(desc(quotes.createdAt), desc(quotes.id)).limit(51)
      const rows = page.slice(0, 50).map(row => row.status === 'sent' && row.validUntil && row.validUntil < org.today
        ? { ...row, status: 'expired' } : row)
      return { success: true, data: {
        quotes: rows, gstRegistered: org.gstRegistered === true,
        nextCursor: page.length > 50 ? rows[49].id : null,
      } }
    })
  })

  app.get('/quotes/:id', async request => {
    const orgId = business(request)
    const id = quoteId(request)
    return db.transaction(async tx => {
      const [quote] = await tx.select({ ...quoteFields, customerName: customers.name, gstRegistered: quotes.optionGstRegistered })
        .from(quotes).innerJoin(customers, customerJoin).where(ownQuote(orgId, id)).for('share')
      if (!quote) throw unavailableQuote()
      const org = await quoteBusiness(tx, orgId)
      if (quote.status === 'sent' && quote.validUntil && quote.validUntil < org.today) quote.status = 'expired'
      const items = await quoteDocument(tx, orgId, id, quote.status === 'accepted')
      return { success: true, data: { ...quote, items, gstRegistered: quote.gstRegistered ?? (org.gstRegistered === true) } }
    })
  })

  app.post('/quotes', async (request, reply) => {
    const key = z.string().trim().min(1).max(128).safeParse(request.headers['idempotency-key'])
    if (!key.success) throw new AppError('A save key is required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
    const quote = await saveQuote(business(request), request.body, { key: key.data })
    return reply.code(201).send({ success: true, data: quote })
  })

  app.patch('/quotes/:id', async request => {
    const parsed = version.extend({ draft: z.unknown() }).strict().safeParse(request.body)
    if (!parsed.success) throw new AppError('Check your changes.', 422, 'INVALID_QUOTE')
    const quote = await saveQuote(business(request), parsed.data.draft, {
      id: quoteId(request), updatedAt: parsed.data.updatedAt,
    })
    return { success: true, data: quote }
  })

  app.post('/quotes/:id/share', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const parsed = version.strict().safeParse(request.body)
    if (!parsed.success) throw new AppError('Reopen your quote.', 422, 'INVALID_QUOTE')
    return { success: true, data: await shareQuote(business(request), quoteId(request), parsed.data.updatedAt) }
  })
}
