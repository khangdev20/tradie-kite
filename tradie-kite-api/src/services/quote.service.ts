import { createHash } from 'node:crypto'
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import { panelQuoteDraftSchema, type PanelQuoteDraft } from '@tradiemate/contracts'
import { requireDeposits } from './quote-deposit'
import { quoteDeposit, includedInQuote, quoteAlternatives, quoteSelectionTotals, type QuoteSelection } from '@tradiemate/domain'
import { db, type DbTransaction } from '../config/db'
import { customerWebOrigin } from '../config/integrations'
import { idempotencyKeys } from '../db/schema/audit'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { quoteItems, quotes } from '../db/schema/quotes'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { issueDocumentLink } from './customer-link.service'
import { calculateInvoiceTotals } from './invoice.service'

export const unavailableQuote = () => new AppError('This quote is unavailable.', 404, 'QUOTE_NOT_FOUND')
const staleDraft = () => new AppError('Quote changed. Reopen it and try again.', 409, 'QUOTE_CHANGED')
export const ownQuote = (orgId: string, id: string) => and(eq(quotes.orgId, orgId), eq(quotes.id, id))

// Never include the legacy link_token column in a response.
export const quoteFields = {
  depositCents: quotes.depositCents, depositPercentBps: quotes.depositPercentBps,
  id: quotes.id, status: quotes.status, totalCents: quotes.totalCents, gstCents: quotes.gstCents,
  customerId: quotes.customerId, jobId: quotes.jobId, validUntil: quotes.validUntil,
  createdAt: quotes.createdAt, updatedAt: quotes.updatedAt,
}

const lineFields = {
  description: quoteItems.description, quantity: sql`${quoteItems.qty}`.mapWith(Number), kind: quoteItems.kind,
  unitPriceCents: quoteItems.unitPriceCents, lineTotalCents: quoteItems.lineTotalCents,
}

export function quoteLines(tx: DbTransaction, orgId: string, id: string) {
  return tx.select(lineFields).from(quoteItems).where(and(eq(quoteItems.orgId, orgId), eq(quoteItems.quoteId, id), eq(quoteItems.isSelected, true)))
    .orderBy(asc(quoteItems.sortOrder))
}

// IDs and selection flags stay private. Only the ordered item values cross the public boundary.
export async function quoteOfferRows(tx: DbTransaction, orgId: string, id: string) {
  const rows = await tx.select({
    id: quoteItems.id, selected: quoteItems.isSelected, optionGroup: quoteItems.optionGroup,
    isOptional: quoteItems.isOptional, line: lineFields,
  }).from(quoteItems).where(and(eq(quoteItems.orgId, orgId), eq(quoteItems.quoteId, id)))
    .orderBy(asc(quoteItems.sortOrder), asc(quoteItems.id))
  return rows.map(({ id, selected, line, optionGroup, isOptional }) => ({
    id, selected, item: { ...line, ...(optionGroup && { optionGroup }), ...(isOptional && { isOptional }) },
  }))
}

export async function quoteDocument(tx: DbTransaction, orgId: string, id: string, accepted: boolean) {
  const rows = await quoteOfferRows(tx, orgId, id)
  return rows.filter(row => !accepted || row.selected).map(row => row.item)
}

// Cumulative allocation keeps line GST equal to the rounded document GST, even for tiny amounts.
export function allocateQuoteGst(gstRegistered: boolean) {
  let subtotal = 0
  let allocated = 0
  return (net: number) => {
    subtotal += net
    const next = gstRegistered ? Math.round(subtotal / 10) : 0
    const gst = next - allocated
    allocated = next
    return gst
  }
}

export const canReadQuotes = (role: string) => role === 'owner' || role === 'manager'

// A job can have more than one proposal. Return distinct choices in one read, never a merged bill.
export async function acceptedJobQuotes(orgId: string, jobId: string, exec: typeof db | DbTransaction = db) {
  const rows = await exec.select({
    id: quotes.id, totalCents: quotes.totalCents, gstCents: quotes.gstCents,
    createdAt: quotes.createdAt, line: lineFields,
  }).from(quotes)
    .innerJoin(jobs, and(eq(jobs.orgId, quotes.orgId), eq(jobs.id, quotes.jobId), eq(jobs.customerId, quotes.customerId)))
    .innerJoin(quoteItems, and(eq(quoteItems.orgId, quotes.orgId), eq(quoteItems.quoteId, quotes.id), eq(quoteItems.isSelected, true)))
    .where(and(eq(quotes.orgId, orgId), eq(quotes.jobId, jobId), eq(quotes.status, 'accepted')))
    .orderBy(desc(quotes.createdAt), desc(quotes.id), asc(quoteItems.sortOrder))
  type Row = typeof rows[number]
  const choices = new Map<string, Omit<Row, 'line'> & { items: Row['line'][] }>()
  for (const { line, ...quote } of rows) {
    const choice = choices.get(quote.id)
    if (choice) choice.items.push(line)
    else choices.set(quote.id, { ...quote, items: [line] })
  }
  return [...choices.values()]
}

export async function quoteBusiness(tx: DbTransaction, orgId: string) {
  const [org] = await tx.select({
    name: organisations.name, ownerId: organisations.ownerId, gstRegistered: organisations.gstRegistered,
    today: sql<string>`(clock_timestamp() at time zone coalesce(${organisations.timezone}, 'Australia/Brisbane'))::date::text`,
    zone: sql<string>`coalesce(${organisations.timezone}, 'Australia/Brisbane')`,
  }).from(organisations).innerJoin(tradies, eq(tradies.id, organisations.ownerId))
    .where(and(eq(organisations.id, orgId), eq(organisations.isActive, true),
      eq(tradies.isActive, true), isNull(tradies.deletedAt))).for('share')
  if (!org) throw unavailableQuote()
  return org
}

export async function requireQuotedJob(tx: DbTransaction, orgId: string, customerId: string, id: string) {
  const [job] = await tx.select({ id: jobs.id }).from(jobs).where(and(
    eq(jobs.orgId, orgId), eq(jobs.id, id), eq(jobs.customerId, customerId),
    eq(jobs.status, 'UPCOMING'),
  )).for('share')
  if (!job) throw new AppError('This job is no longer available for a quote.', 409, 'QUOTE_JOB_UNAVAILABLE')
}

type SaveAction = { key: string } | { id: string; updatedAt: string }

export async function saveQuote(orgId: string, body: unknown, action: SaveAction) {
  const parsed = panelQuoteDraftSchema.safeParse(body)
  if (!parsed.success) throw new AppError('Check the customer and line items.', 422, 'INVALID_QUOTE')

  return db.transaction(async tx => {
    let claimId: string | undefined
    if ('key' in action) {
      const scope = `quote.create:${orgId}`
      const requestHash = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex')
      const [claim] = await tx.insert(idempotencyKeys).values({
        orgId, scope, key: action.key, requestHash, expiresAt: new Date(Date.now() + 7 * 86400000),
      }).onConflictDoNothing().returning({ id: idempotencyKeys.id })
      if (!claim) {
        const [prior] = await tx.select().from(idempotencyKeys).where(and(
          eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, action.key),
        ))
        if (prior?.requestHash !== requestHash || prior.status !== 'completed') {
          throw new AppError('This save key has already been used.', 409, 'IDEMPOTENCY_CONFLICT')
        }
        return prior.response
      }
      claimId = claim.id
    }
    const quote = await writeQuoteDraft(tx, orgId, parsed.data, 'id' in action ? action : undefined, 'app')
    if (claimId) {
      await tx.update(idempotencyKeys).set({ status: 'completed', response: quote })
        .where(and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.id, claimId)))
    }
    return quote
  })
}

/** The caller owns the transaction, audit and replay record. */
export async function writeQuoteDraft(
  tx: DbTransaction, orgId: string, draft: PanelQuoteDraft, edit?: { id: string; updatedAt: string }, source: 'panel' | 'app' = 'panel',
) {
  const { customerId, jobId, items } = draft
  const configurable = items.some(item => item.optionGroup || item.isOptional)
  if (edit) {
    const [current] = await tx.select({ ...quoteFields, optionGstRegistered: quotes.optionGstRegistered, enquiryId: quotes.enquiryId }).from(quotes).where(ownQuote(orgId, edit.id)).for('update')
    if (!current) throw unavailableQuote()
    // Older app editors submit only fields they recognise. Never flatten an existing offer.
    if (source === 'app' && ((current.optionGstRegistered != null && !configurable) || current.depositCents > 0)) {
      throw new AppError('Open this quote in Business Panel to edit its options.', 409, 'QUOTE_OPTIONS_REQUIRED')
    }
    if (current.enquiryId && (current.customerId !== customerId || current.jobId !== (jobId ?? null))) {
      throw new AppError('Keep the customer and job linked to this enquiry. Reopen the draft.', 409, 'ENQUIRY_LINK_CHANGED')
    }
    if (current.status !== 'draft' || current.updatedAt.toISOString() !== edit.updatedAt) throw staleDraft()
  }

  const org = await quoteBusiness(tx, orgId)
  const [customer] = await tx.select({ id: customers.id }).from(customers)
    .where(and(eq(customers.orgId, orgId), eq(customers.id, customerId)))
  if (!customer) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
  if (jobId) await requireQuotedJob(tx, orgId, customerId, jobId)

  const gstRegistered = org.gstRegistered === true
  // Validate each line independently. Mutually exclusive packages must never be added together.
  const lines = items.map((item, index) => ({
    ...calculateInvoiceTotals([item], { gstRegistered }).lines[0], sortOrder: index, kind: item.kind,
    isOptional: item.isOptional ?? false, optionGroup: item.optionGroup,
  }))
  const alternatives = quoteAlternatives(lines, gstRegistered)
  const lowest = alternatives.sort((a, b) => a.totalCents - b.totalCents)[0]
  const base: QuoteSelection = { optionGroup: lowest?.optionGroup, optionalIndexes: [] }
  const totals = quoteSelectionTotals(lines, gstRegistered, base)
  const maximum = quoteSelectionTotals(lines, gstRegistered, {
    optionGroup: alternatives[alternatives.length - 1]?.optionGroup,
    optionalIndexes: lines.flatMap((line, index) => line.isOptional ? [index] : []),
  })
  if (totals.totalCents <= 0 || maximum.totalCents > 2147483647) {
    throw new AppError('Check the quote total.', 422, 'INVALID_QUOTE_TOTAL')
  }
  const depositPercentBps = draft.depositPercentBps ?? null
  const depositCents = quoteDeposit(totals.totalCents, draft.depositCents, depositPercentBps)
  if (draft.depositCents || depositPercentBps) {
    await requireDeposits(tx, orgId)
    // An amount advertised for all alternatives must work even on the cheapest package.
    if (depositCents < 50 || depositCents > totals.totalCents ||
        quoteDeposit(maximum.totalCents, draft.depositCents, depositPercentBps) > 99_999_999) {
      throw new AppError('Choose a deposit of at least $0.50 within the lowest price and card limit.', 422, 'INVALID_DEPOSIT')
    }
  }
  const values = { customerId, jobId: jobId ?? null, ...totals, depositCents, depositPercentBps,
    optionGstRegistered: configurable ? gstRegistered : null }
  const [quote] = !edit
    ? await tx.insert(quotes).values({ ...values, orgId }).returning(quoteFields)
    : await tx.update(quotes).set(values).where(ownQuote(orgId, edit.id)).returning(quoteFields)
  if (edit) {
    await tx.delete(quoteItems).where(and(eq(quoteItems.orgId, orgId), eq(quoteItems.quoteId, quote.id)))
  }
  const allocate = allocateQuoteGst(gstRegistered)
  await tx.insert(quoteItems).values(lines.map((line, index) => ({
    ...line, orgId, quoteId: quote.id,
    isSelected: !line.optionGroup && !line.isOptional,
    gstCents: includedInQuote(line, index, base) ? allocate(line.lineTotalCents) : 0,
  })))
  return quote
}

export async function shareQuote(orgId: string, id: string, updatedAt: string) {
  return db.transaction(tx => issueQuoteLink(tx, orgId, id, updatedAt))
}

export async function issueQuoteLink(tx: DbTransaction, orgId: string, id: string, updatedAt: string) {
  const url = new URL('/quote', customerWebOrigin())
  const [quote] = await tx.select(quoteFields).from(quotes).where(ownQuote(orgId, id)).for('update')
  if (!quote) throw unavailableQuote()
  if (!['draft', 'sent'].includes(quote.status) || updatedAt !== quote.updatedAt.toISOString()) throw staleDraft()
  const org = await quoteBusiness(tx, orgId)
  if (quote.depositCents) await requireDeposits(tx, orgId)
  if (quote.jobId) await requireQuotedJob(tx, orgId, quote.customerId, quote.jobId)
  // Re-sharing must never extend a previously issued price.
  const [terms] = await tx.execute<{ valid_until: string; expiry: string }>(sql`
    select d::text valid_until, (d + 1)::timestamp at time zone ${org.zone} expiry
    from (select coalesce(${quote.validUntil}::date, ${org.today}::date + 13) as d) t`)
  if (terms.valid_until < org.today) throw new AppError('This quote has expired.', 409, 'QUOTE_EXPIRED')
  if (quote.status === 'draft' || !quote.validUntil) {
    await tx.update(quotes).set({ status: 'sent', validUntil: terms.valid_until }).where(ownQuote(orgId, id))
    // Issuing a private URL locks prices. Only an explicit send confirmation starts reminders.
  }
  const { token } = await issueDocumentLink(tx, orgId, id, 'quote', new Date(terms.expiry))
  url.hash = token
  return { url: url.toString(), validUntil: terms.valid_until }
}
