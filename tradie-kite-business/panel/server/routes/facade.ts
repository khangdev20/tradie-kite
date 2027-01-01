import { replyBuckets } from '../lib/reply-buckets'
import { createHash } from 'node:crypto'
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'
import { z } from 'zod'
import {
  repeatActionSchema, repeatBoardSchema, repeatResultSchema, repeatQuerySchema, receivablesSchema, receivablesQuerySchema,
  insightsQuerySchema, insightsProfitabilitySchema, insightsSuburbsSchema, mondayDigestSchema,
  orgSettingsSchema, orgSettingsUpdateSchema, activityLogQuerySchema, activityLogPageSchema,
  teamDirectorySchema, teamCreateInviteBodySchema, teamInviteItemSchema,
  teamJoinCodeActionBodySchema, teamJoinCodeResultSchema, teamRoleChangeBodySchema, teamRemoveResultSchema,
  complianceListSchema, complianceResultSchema, complianceWriteSchema, reviewSettingsSchema, reviewSettingsWriteSchema,
  importCommitBodySchema, importPreviewBodySchema, importPreviewSchema, importResultSchema,
  customerCandidateSchema,
  scheduleJobBodySchema, okResponseSchema,
  assignJobBodySchema, assignmentPreviewBodySchema, assignmentResultSchema, overlapSchema,
  cursorPageSchema,
  cursorQuerySchema,
  invoiceJobsQuerySchema,
  invoiceListItemSchema,
  listCustomersQuerySchema,
  listInvoicesQuerySchema,
  listQuotesQuerySchema,
  listReviewsQuerySchema,
  nudgeQuotesBodySchema,
  nudgeQuotesResponseSchema,
  panelCustomerCreateBodySchema,
  panelCustomerCreatedSchema,
  panelInvoiceActionSchema,
  panelInvoiceCreateBodySchema,
  panelInvoiceDetailSchema,
  panelInvoiceJobDetailSchema,
  panelInvoiceJobSchema,
  panelInvoiceLinkSchema,
  panelInvoicePreviewBodySchema,
  panelInvoicePreviewSchema,
  panelInvoiceSavedSchema,
  panelJobCreateBodySchema,
  panelJobCreatedSchema,
  panelQuoteDetailSchema,
  priceBookItemSchema, priceBookQuerySchema, priceBookRevisionSchema, priceBookUpdateSchema,
  priceBookPageSchema, priceBookSavedSchema,
  panelQuoteDraftSchema,
  panelQuoteLinkSchema,
  panelQuoteSavedSchema,
  panelQuoteShareSchema, panelQuoteSendSchema, panelQuoteSentSchema,
  panelQuoteUpdateSchema,
  paymentsSummarySchema,
  quoteListItemSchema,
  internalQuotesSummarySchema, quotesSummarySchema,
  remindInvoiceBodySchema,
  remindInvoiceResponseSchema,
  replyToReviewBodySchema,
  reportsQuerySchema,
  reportsSummarySchema,
  scheduleQuerySchema,
  updateCustomerNotesBodySchema,
  type CoreApiClient,
  type CoreCallContext,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { enquiries, sites, siteVersions, trafficDaily } from '@tradiemate/business-db/schema'
import { ApiError, conflict, coreAuth, coreUnavailable, forbiddenRole, mapCoreFailure, notFound, validation } from '../errors'
import { CoreHttpError } from '../clients/core-client'
import { canSeeMoney, redactCustomer, redactCustomerJob, redactOverview } from '../lib/role-redaction'

export type FacadeRouteOptions = { db: DB; core: CoreApiClient; websiteAddon?: boolean }

const WRITE_ROLES = ['owner', 'manager'] as const
const idSchema = z.string().uuid()
const quotePageSchema = cursorPageSchema(quoteListItemSchema)
const invoicePageSchema = cursorPageSchema(invoiceListItemSchema)
const invoiceJobsPageSchema = cursorPageSchema(panelInvoiceJobSchema)

function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown, what: string): T {
  const result = schema.safeParse(input)
  if (!result.success) throw validation(`Invalid ${what}`, result.error.issues)
  return result.data
}

function paramId(request: FastifyRequest, name = 'id'): string {
  return parse(idSchema, (request.params as Record<string, string>)[name], name)
}

/** Idempotency-Key from the client, else a deterministic key for a repeatable update. */
export function idempotencyKeyFor(request: FastifyRequest, seed: string): string {
  const raw = request.headers['idempotency-key']
  const header = typeof raw === 'string' ? raw.trim() : ''
  if (header) {
    if (header.length > 128) throw validation('Idempotency-Key is too long')
    return header
  }
  return createHash('sha256').update(seed).digest('hex')
}

// A create must carry the browser's original intent key. A generated key could
// duplicate a job if its response was lost or merge two intentional creates.
function intentKey(request: FastifyRequest): string {
  const key = request.headers['idempotency-key']
  if (typeof key !== 'string' || !key.trim() || key.trim().length > 128) {
    throw validation('A valid Idempotency-Key is required.')
  }
  return key.trim()
}

// Only return approved fields and messages. Upstream errors can include
// internal request details or parts of the customer's contact information.
async function checkedCore<T>(schema: z.ZodType<T>, call: () => Promise<T>, unavailable = 'Could not confirm the save. Check the list before trying again.'): Promise<T> {
  try {
    const result = schema.safeParse(await call())
    if (result.success) return result.data
  } catch (error) {
    if (error instanceof CoreHttpError) {
      const { code } = error
      switch (code) {
        case 'INVALID_CSV': throw validation('Check the CSV header and rows. Include name and phone columns and up to 2,000 customers.')
        case 'PREVIEW_CHANGED': throw conflict('Check for repeated updates or changes to customer records. Preview the file again.')
        case 'FORBIDDEN_ROLE': throw forbiddenRole()
        case 'ONBOARDING_INCOMPLETE':
          throw new ApiError(code, 'The owner needs to complete business setup before continuing.')
        case 'SUBSCRIPTION_LIMIT_REACHED':
          throw new ApiError(code, 'Your business has reached its monthly job limit.')
        case 'PRICE_BOOK_NOT_FOUND': throw notFound('This Price Book item is no longer available.')
        case 'PRICE_BOOK_CHANGED': throw conflict('This item changed. Cancel and reopen it to review the latest price.')
        case 'CUSTOMER_NOT_FOUND': throw notFound('This customer is no longer available.')
        case 'CUSTOMER_AMBIGUOUS': {
          const details = z.object({ candidates: z.array(customerCandidateSchema) }).safeParse(error.details)
          throw conflict('Select the correct customer from the list.', details.success ? { code, ...details.data } : undefined)
        }
        case 'REPEAT_DUPLICATE': throw conflict('Choose one service per mobile number.', { code })
        case 'REPEAT_CHANGED': throw conflict('Work or contact preferences changed. Refresh and check your selection.', { code })
        case 'CYCLE_CONFLICT': throw conflict('This service already uses a different interval. Use a distinct service name.', { code })
        case 'COMPLIANCE_UNAVAILABLE': throw notFound('This compliance profile is no longer available.')
        case 'COMPLIANCE_CHANGED': throw conflict('Check the updated credentials before sharing.', { code })
        case 'VERSION_CONFLICT': throw conflict('The record changed. Check the latest values.', { code })
        case 'SMS_NOT_READY': throw conflict('Check the SMS line and worker before enabling invitations.', { code })
        case 'JOB_CHANGED': throw conflict('This job changed. Check the latest schedule before booking it again.', { code })
        case 'DOCS_EXPIRED': throw conflict('Choose another team member. A licence or insurance document has expired.', { code })
        case 'JOB_NOT_ASSIGNABLE': throw conflict('Only upcoming appointments can be moved.', { code })
        case 'JOB_NEEDS_TIME': throw conflict('Set a date and time first.', { code })
        case 'SCHEDULE_SMS_CHANGED': throw conflict('SMS availability changed. Reopen this appointment or save without sending.', { code })
        case 'SCHEDULE_OVERLAP': {
          const overlap = overlapSchema.safeParse(error.details)
          throw conflict('This team member has another appointment at that time.', overlap.success ? { code, ...overlap.data } : undefined)
        }
        case 'PROFILE_NOT_FOUND': throw notFound('This team member is no longer available.')
        case 'ENQUIRY_LINK_CHANGED': throw conflict('The linked job or customer changed. Reopen the draft.', { code })
        case 'TIMEZONE_CHANGED': throw conflict('Your business time zone changed. Reload and check the time.')
        case 'INVALID_LOCAL_TIME': throw validation('Choose another time. The selected local time is missing or occurs twice.')
        case 'IDEMPOTENCY_CONFLICT': throw conflict('The previous request had different details. Review your changes.', { code })
        case 'IDEMPOTENCY_IN_PROGRESS': throw conflict('The previous request is still being processed. Check its status before trying again.', { code })
        case 'SMS_UNKNOWN': throw coreUnavailable('Delivery is unconfirmed. Check with the business before sending again.')
        case 'QUOTE_NOT_FOUND': throw notFound('This quote is no longer available.')
        case 'QUOTE_CHANGED': throw conflict('The quote changed. Reopen it before making changes.', { code })
        case 'QUOTE_EXPIRED': throw conflict('This quote has expired.', { code })
        case 'QUOTE_JOB_UNAVAILABLE': throw conflict('Choose an upcoming job for this customer.', { code })
        case 'INVALID_QUOTE_TOTAL': throw validation('Check the quote total and line prices.')
        case 'LINK_ALREADY_ISSUED': throw conflict('A link was already issued. Reopen the document to create another.', { code })
        case 'INVOICE_NOT_FOUND': throw notFound('This invoice is no longer available.')
        case 'JOB_NOT_FOUND': throw notFound('This job is no longer available.')
        case 'INVOICE_ALREADY_EXISTS': {
          const existing = z.object({ invoiceId: idSchema }).safeParse(error.details)
          throw conflict('This job already has an invoice. Open the existing invoice.', { code, ...existing.data })
        }
        case 'JOB_NOT_COMPLETED': throw conflict('Choose a completed job.', { code })
        case 'INVOICE_CUSTOMER_MISMATCH': throw conflict('The customer changed. Check the job again.', { code })
        case 'INVOICE_CUSTOMER_MISSING': throw conflict('Check that this invoice has a customer and a phone number.', { code })
        case 'INVOICE_ABN_REQUIRED': throw conflict('Add an ABN before creating the invoice.', { code })
        case 'INVOICE_QUOTE_CHANGED': throw conflict('Review the accepted quote again before continuing.', { code })
        case 'INVOICE_GST_CHANGED': throw conflict('GST registration changed. Check the invoice again.', { code })
        case 'INVOICE_TOTAL_CHANGED': throw conflict('The total changed. Review the invoice again.', { code })
        case 'INVOICE_BALANCE_CHANGED': throw conflict('The balance changed. Check the amount before continuing.', { code })
        case 'INVOICE_CANNOT_SEND': throw conflict('This invoice can no longer be issued.', { code })
        case 'INVOICE_NOT_ISSUED': throw conflict('Issue this invoice before creating a link.', { code })
        case 'INVOICE_NOT_PAYABLE': throw conflict('This invoice has no payable balance. Check its status.', { code })
        case 'INVOICE_NOT_REMINDABLE': throw conflict('This invoice is no longer eligible for a reminder.', { code })
        case 'NUDGE_GROUP_CHANGED': throw conflict('The recipients changed. Check the updated group before sending.', { code })
        case 'SMS_OPTED_OUT': throw conflict('This customer has opted out of text messages.', { code })
        case 'SMS_QUIET_HOURS':
        case 'SMS_RATE_LIMITED': {
          const wait = z.object({ retryAfter: z.number().int().nonnegative() }).safeParse(error.details)
          throw conflict(code === 'SMS_QUIET_HOURS'
            ? 'Reminders are unavailable during quiet hours.'
            : 'Too many reminders have been sent. Try again later.', { code, ...wait.data })
        }
        case 'SMS_PROVIDER_UNAVAILABLE': throw coreUnavailable('Text reminders are temporarily unavailable.')
        case 'WEB_URL_REQUIRED': throw coreUnavailable('Customer sharing is not configured.')
      }
      if (error.status === 401 || error.status === 403) throw coreAuth()
      if (error.status === 409) throw conflict('The details changed. Review them before saving.')
      if (error.status === 422) throw validation('Check the details and try again.')
    }
  }
  throw coreUnavailable(unavailable)
}

async function viaCore<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (err) {
    throw mapCoreFailure(err)
  }
}

/**
 * Facade routes (ADR-0035 §6 / ADR-0036): Core owns the data, the Panel reads and writes through CoreApiClient only.
 * Business never touches core tables. Core errors surface through mapCoreFailure.
 */
export const facadeRoutes: FastifyPluginAsync<FacadeRouteOptions> = async (app, { db, core, websiteAddon = true }) => {
  const ctxOf = (request: FastifyRequest, profileId: string): CoreCallContext => ({
    actorProfileId: profileId,
    requestId: request.id,
  })

  // These mixed-role reads include owner balances. Resolve the role again
  // before redaction so a cached owner session cannot outlive a role change.
  app.get('/v1/overview', async (request) => {
    const session = await app.requireSession(request, true)

    const [coreOverview, panelContextResult, flagsResult, newEnquiries, totalEnquiries] = await Promise.all([
      viaCore(() => core.getOverview(session.orgId)),
      core.getPanelContext(session.accountId, { profileId: session.profileId }).catch(() => null),
      websiteAddon ? app.getFreshFlags(session.orgId).catch(() => ({})) : Promise.resolve({}),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(enquiries)
        .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.status, 'new'))),
      db.select({ n: sql<number>`count(*)::int` }).from(enquiries).where(eq(enquiries.orgId, session.orgId)),
    ])

    // F03 (ADR-0173): count monthly enquiries directly from `enquiries` in the organisation's time zone,
    // never from website `traffic_daily.requests`.
    const tz = panelContextResult?.timezone || 'Australia/Brisbane'
    const [monthEnquiries] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(enquiries)
      .where(
        and(
          eq(enquiries.orgId, session.orgId),
          sql`${enquiries.createdAt} >= (date_trunc('month', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`,
        ),
      )

    const websiteEnabled = websiteAddon && app.planFlagOn(flagsResult, 'website')
    let viewsLast7Days = 0
    let sitesLive = 0
    let viewsThisMonth = 0
    let requestsThisMonth = 0
    let lastPublishedAt: string | null = null

    // Never query `sites`, `site_versions`, or `traffic_daily` when Website Add-on is off or unentitled.
    if (websiteEnabled) {
      const since = new Date(Date.now() - 6 * 24 * 60 * 60_000).toISOString().slice(0, 10)
      const monthStart = `${new Date().toISOString().slice(0, 8)}01`
      const [views, live, month, published] = await Promise.all([
        db
          .select({ n: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int` })
          .from(trafficDaily)
          .where(and(eq(trafficDaily.orgId, session.orgId), gte(trafficDaily.day, since))),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(sites)
          .where(and(eq(sites.orgId, session.orgId), eq(sites.status, 'live'))),
        db
          .select({
            views: sql<number>`coalesce(sum(${trafficDaily.visits}), 0)::int`,
            requests: sql<number>`coalesce(sum(${trafficDaily.requests}), 0)::int`,
          })
          .from(trafficDaily)
          .where(and(eq(trafficDaily.orgId, session.orgId), gte(trafficDaily.day, monthStart))),
        db
          .select({ at: sql<Date | null>`max(${siteVersions.publishedAt})` })
          .from(siteVersions)
          .where(eq(siteVersions.orgId, session.orgId)),
      ])
      viewsLast7Days = Number(views[0]?.n ?? 0)
      sitesLive = Number(live[0]?.n ?? 0)
      viewsThisMonth = Number(month[0]?.views ?? 0)
      requestsThisMonth = Number(month[0]?.requests ?? 0)
      lastPublishedAt = published[0]?.at ? new Date(published[0].at).toISOString() : null
    }

    return {
      core: redactOverview(session.role, coreOverview),
      native: {
        enquiriesNew: Number(newEnquiries[0]?.n ?? 0),
        enquiriesTotal: Number(totalEnquiries[0]?.n ?? 0),
        enquiriesThisMonth: Number(monthEnquiries?.n ?? 0),
        websiteEnabled,
        viewsLast7Days,
        sitesLive,
        viewsThisMonth,
        requestsThisMonth,
        lastPublishedAt,
      },
    }
  })

  // —— Customers ——
  app.post('/v1/imports/preview', async (request, reply) => {
    const session = await app.requireRole(request, ['owner', 'manager'])
    const body = importPreviewBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Choose a customer CSV file up to 400 KB.')
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(importPreviewSchema, () => core.previewCustomers!(session.orgId, body.data,
      { actorProfileId: session.profileId, requestId: request.id }))
  })

  app.post('/v1/imports/commit', async request => {
    const session = await app.requireRole(request, ['owner', 'manager'])
    const body = importCommitBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Review your selection before importing.')
    const key = intentKey(request)
    return checkedCore(importResultSchema, () => core.importCustomers!(session.orgId, body.data, key,
      { actorProfileId: session.profileId, requestId: request.id }))
  })

  app.post('/v1/customers', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const body = parse(panelCustomerCreateBodySchema, request.body, 'customer')
    const key = intentKey(request)
    const result = await checkedCore(panelCustomerCreatedSchema, () =>
      core.createCustomer(session.orgId, body, key, ctxOf(request, session.profileId)))
    return reply.code(201).send(result)
  })

  app.post('/v1/jobs', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const body = parse(panelJobCreateBodySchema, request.body, 'job')
    const key = intentKey(request)
    const result = await checkedCore(panelJobCreatedSchema, () =>
      core.createJob(session.orgId, body, key, ctxOf(request, session.profileId)))
    return reply.code(201).send(result)
  })

  app.get('/v1/customers', async (request) => {
    const session = await app.requireSession(request, true)
    const query = parse(listCustomersQuerySchema, request.query, 'query')
    // Filtering by who owes would show money to a role that may not see it (ADR-0042 B2).
    if (query.owing && !canSeeMoney(session.role)) throw forbiddenRole('Only the owner can filter customers by what they owe')
    const page = await viaCore(() => core.listCustomers(session.orgId, query))
    return { ...page, items: page.items.map((customer) => redactCustomer(session.role, customer)) }
  })

  app.get('/v1/customers/:id', async (request) => {
    const session = await app.requireSession(request, true)
    const id = paramId(request)
    const customer = await viaCore(() => core.getCustomer(session.orgId, id))
    if (customer.id !== id) throw notFound('Customer not found.')
    return redactCustomer(session.role, customer)
  })

  /** Customer history (ADR-0042 B1): jobs and invoices, invoice amounts hidden from managers. */
  app.get('/v1/customers/:id/jobs', async (request) => {
    const session = await app.requireSession(request, true)
    const id = paramId(request)
    const query = parse(cursorQuerySchema, request.query, 'query')
    const page = await viaCore(() => core.listCustomerJobs(session.orgId, id, query))
    return { ...page, items: page.items.map((job) => redactCustomerJob(session.role, job)) }
  })

  app.put('/v1/customers/:id/notes', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(updateCustomerNotesBodySchema, request.body, 'notes body')
    const key = idempotencyKeyFor(request, `customer.notes:${session.orgId}:${id}:${body.notes}`)
    return viaCore(() => core.updateCustomerNotes(session.orgId, id, body.notes, key, ctxOf(request, session.profileId)))
  })

  // Bind each financial read and write to a freshly verified owner and the
  // profile displayed by the browser, including when another tab switched.
  async function financeContext(request: FastifyRequest) {
    const session = await app.requireSession(request, true)
    if (!canSeeMoney(session.role)) throw forbiddenRole()
    if (request.headers['x-expected-profile-id'] !== session.profileId) {
      throw new ApiError('PROFILE_CHANGED', 'Check your active profile and try again.')
    }
    return { orgId: session.orgId, ctx: ctxOf(request, session.profileId) }
  }

  async function collectionContext(request: FastifyRequest) {
    const session = await app.requireSession(request, true)
    if (session.role !== 'owner' && session.role !== 'manager') throw forbiddenRole()
    if (request.headers['x-expected-profile-id'] !== session.profileId) {
      throw new ApiError('PROFILE_CHANGED', 'Check your active profile and try again.')
    }
    return { orgId: session.orgId, ctx: ctxOf(request, session.profileId) }
  }

  app.get('/v1/payments/receivables', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, ctx } = await collectionContext(request)
    const query = parse(receivablesQuerySchema, request.query, 'receivables')
    return checkedCore(receivablesSchema, () => core.listReceivables(orgId, query, ctx), 'Could not load open balances.')
  })

  app.get('/v1/insights/repeat', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, ctx } = await collectionContext(request)
    const query = parse(repeatQuerySchema, request.query, 'repeat work')
    return checkedCore(repeatBoardSchema, () => core.repeatBoard(orgId, query, ctx), 'Could not load repeat work.')
  })

  app.post('/v1/insights/repeat', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, ctx } = await collectionContext(request)
    const body = parse(repeatActionSchema, request.body, 'repeat action')
    const key = intentKey(request)
    return checkedCore(repeatResultSchema, () => core.changeRepeat(orgId, body, key, ctx))
  })

  app.get('/v1/payments/summary', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    return checkedCore(paymentsSummarySchema, () => core.getPaymentsSummary(orgId, ctx), 'Could not load payments.')
  })

  app.get('/v1/payments/invoices', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const query = parse(listInvoicesQuerySchema, request.query, 'query')
    return checkedCore(invoicePageSchema, () => core.listInvoices(orgId, query, ctx), 'Could not load invoices.')
  })

  app.get('/v1/payments/invoice-jobs', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const query = parse(invoiceJobsQuerySchema, request.query, 'query')
    return checkedCore(invoiceJobsPageSchema, () => core.listInvoiceJobs(orgId, query, ctx), 'Could not load jobs.')
  })

  app.get('/v1/payments/invoice-jobs/:id', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const id = paramId(request)
    const job = await checkedCore(panelInvoiceJobDetailSchema, () => core.getInvoiceJob(orgId, id, ctx), 'Could not open this job.')
    if (job.jobId !== id) throw notFound('Job not found.')
    return job
  })

  app.post('/v1/payments/invoices/preview', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const body = parse(panelInvoicePreviewBodySchema, request.body, 'invoice preview')
    return checkedCore(panelInvoicePreviewSchema, () => core.previewInvoice(orgId, body, ctx), 'Could not calculate invoice totals.')
  })

  app.post('/v1/payments/invoices', async (request, reply) => {
    const { orgId, ctx } = await financeContext(request)
    const body = parse(panelInvoiceCreateBodySchema, request.body, 'invoice')
    const key = intentKey(request)
    const saved = await checkedCore(panelInvoiceSavedSchema, () => core.createInvoice(orgId, body, key, ctx))
    return reply.code(201).send(saved)
  })

  app.get('/v1/payments/invoices/:id', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const id = paramId(request)
    const invoice = await checkedCore(panelInvoiceDetailSchema, () => core.getInvoice(orgId, id, ctx), 'Could not open this invoice.')
    if (invoice.id !== id) throw notFound('Invoice not found.')
    return invoice
  })

  app.post('/v1/payments/invoices/:id/issue', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const id = paramId(request)
    const body = parse(panelInvoiceActionSchema, request.body, 'invoice amount')
    const key = intentKey(request)
    const saved = await checkedCore(panelInvoiceSavedSchema, () => core.issueInvoice(orgId, id, body, key, ctx),
      'Could not confirm the issue. Check the invoice before trying again.')
    if (saved.id !== id) throw coreUnavailable('Check the invoice status before trying again.')
    return saved
  })

  app.post('/v1/payments/invoices/:id/link', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, ctx } = await collectionContext(request)
    const id = paramId(request)
    const body = parse(panelInvoiceActionSchema, request.body, 'invoice balance')
    const key = intentKey(request)
    return checkedCore(panelInvoiceLinkSchema, () => core.shareInvoice(orgId, id, body, key, ctx),
      'Could not confirm the link. Check the invoice before issuing another link.')
  })

  app.post('/v1/payments/invoices/:id/remind', async (request) => {
    const { orgId, ctx } = await collectionContext(request)
    const id = paramId(request)
    const body = parse(remindInvoiceBodySchema, request.body, 'invoice balance')
    const key = intentKey(request)
    return checkedCore(remindInvoiceResponseSchema, () => core.remindInvoice(orgId, id, body, key, ctx),
      'Could not confirm the reminder. Check the invoice before trying again.')
  })

  // —— Reports (owner) ——
  app.get('/v1/reports', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const query = parse(reportsQuerySchema, request.query, 'query')
    return checkedCore(reportsSummarySchema, () => core.getReports(orgId, query, ctx), 'Could not load the report.')
  })

  // —— Insights & Monday Digest (owner · ADR-0173 Wave 4) ——
  app.get('/v1/insights/profitability', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const query = parse(insightsQuerySchema, request.query, 'insights profitability')
    return checkedCore(
      insightsProfitabilitySchema,
      () => core.getInsightsProfitability(orgId, query, ctx),
      'Could not load job profitability.',
    )
  })

  app.get('/v1/insights/suburbs', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    const query = parse(insightsQuerySchema, request.query, 'insights suburbs')
    return checkedCore(
      insightsSuburbsSchema,
      () => core.getInsightsSuburbs(orgId, query, ctx),
      'Could not load suburb insights.',
    )
  })

  app.get('/v1/digest/latest', async (request) => {
    const { orgId, ctx } = await financeContext(request)
    return checkedCore(
      mondayDigestSchema,
      () => core.getLatestDigest(orgId, ctx),
      'Could not load the Monday digest.',
    )
  })

  app.get('/v1/price-book', async (request, reply) => {
    const { orgId, profileId } = await app.requireSession(request, true)
    if (request.headers['x-expected-profile-id'] !== profileId) {
      throw new ApiError('PROFILE_CHANGED', 'Check your active profile and try again.')
    }
    reply.header('Cache-Control', 'private, no-store')
    const query = parse(priceBookQuerySchema, request.query, 'price book search')
    return checkedCore(priceBookPageSchema, () => core.listPriceBook(orgId, query, ctxOf(request, profileId)),
      'Could not load Price Book. Try again.')
  })

  app.post('/v1/price-book', async (request, reply) => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const item = parse(priceBookItemSchema, request.body, 'price book item')
    const key = intentKey(request)
    const result = await checkedCore(priceBookSavedSchema, () => core.createPriceBookItem(orgId, item, key, ctxOf(request, profileId)))
    return reply.code(201).send(result)
  })

  app.put('/v1/price-book/:id', async request => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(priceBookUpdateSchema, request.body, 'price book update')
    const key = intentKey(request)
    return checkedCore(priceBookSavedSchema, () => core.updatePriceBookItem(orgId, id, body, key, ctxOf(request, profileId)))
  })

  app.delete('/v1/price-book/:id', async request => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const { revision } = parse(priceBookRevisionSchema, request.query, 'price book revision')
    const key = intentKey(request)
    return checkedCore(priceBookSavedSchema, () => core.archivePriceBookItem(orgId, id, revision, key, ctxOf(request, profileId)))
  })

  // —— Quotes ——
  app.get('/v1/quotes/summary', async (request) => {
    const session = await app.requireSession(request)
    const { replyOutcomes, replyTimezone, ...summary } = await checkedCore(internalQuotesSummarySchema,
      () => core.getQuotesSummary(session.orgId), 'Could not load the quote summary.')
    if (!replyOutcomes?.length || !replyTimezone) return summary
    const rows = await db.select({ id: enquiries.quoteId, created: enquiries.createdAt, replied: enquiries.repliedAt })
      .from(enquiries).where(and(eq(enquiries.orgId, session.orgId), isNull(enquiries.redactedAt),
        inArray(enquiries.quoteId, replyOutcomes.map(row => row.id))))
    return quotesSummarySchema.parse({ ...summary, fastReplies: replyBuckets(replyOutcomes, rows, replyTimezone) })
  })

  app.get('/v1/quotes', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(listQuotesQuerySchema, request.query, 'query')
    return checkedCore(quotePageSchema, () => core.listQuotes(session.orgId, query), 'Could not load quotes.')
  })

  app.get('/v1/quotes/:id', async (request) => {
    const { orgId, profileId } = await app.requireSession(request)
    const id = paramId(request)
    const quote = await checkedCore(panelQuoteDetailSchema, () =>
      core.getQuote(orgId, id, ctxOf(request, profileId)), 'Could not open this quote.')
    if (quote.id !== id) throw notFound('Quote not found.')
    return quote
  })

  app.post('/v1/quotes', async (request, reply) => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const body = parse(panelQuoteDraftSchema, request.body, 'quote draft')
    const key = intentKey(request)
    const result = await checkedCore(panelQuoteSavedSchema, () => core.createQuote(orgId, body, key, ctxOf(request, profileId)))
    return reply.code(201).send(result)
  })

  app.put('/v1/quotes/:id', async (request) => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(panelQuoteUpdateSchema, request.body, 'quote update')
    const key = intentKey(request)
    return checkedCore(panelQuoteSavedSchema, () => core.updateQuote(orgId, id, body, key, ctxOf(request, profileId)))
  })

  app.post('/v1/quotes/:id/share', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(panelQuoteShareSchema, request.body, 'quote revision')
    const key = intentKey(request)
    return checkedCore(panelQuoteLinkSchema, () => core.shareQuote(orgId, id, body, key, ctxOf(request, profileId)),
      'Could not confirm the link. Check the quote before issuing another link.')
  })

  app.post('/v1/quotes/:id/sent', async (request) => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(panelQuoteSendSchema, request.body, 'quote revision')
    const key = intentKey(request)
    const result = await checkedCore(panelQuoteSentSchema, () => core.markQuoteSent(orgId, id, body, key, ctxOf(request, profileId)))
    if (result.id !== id) throw notFound('Quote not found.')
    // A retry after Core succeeded repairs a failed Business write with the original timestamp.
    await db.update(enquiries).set({
      repliedAt: sql`least(${enquiries.repliedAt}, ${result.sentAt}::timestamptz)`,
    }).where(and(eq(enquiries.orgId, orgId), eq(enquiries.quoteId, id),
      sql`${enquiries.redactedAt} is null and (${enquiries.repliedAt} is null or ${enquiries.repliedAt} > ${result.sentAt}::timestamptz)`))
    return result
  })

  app.post('/v1/quotes/nudge', async (request) => {
    const { orgId, profileId } = await app.requireRole(request, [...WRITE_ROLES])
    const body = parse(nudgeQuotesBodySchema, request.body, 'recipient confirmation')
    const key = intentKey(request)
    return checkedCore(nudgeQuotesResponseSchema, () => core.nudgeQuotes(orgId, body, key, ctxOf(request, profileId)),
      'Could not confirm the reminders. Check the updated group before trying again.')
  })

  // —— Reviews ——
  app.get('/v1/reviews/summary', async (request) => {
    const session = await app.requireSession(request)
    return viaCore(() => core.getReviewsSummary(session.orgId))
  })

  app.get('/v1/reviews', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(listReviewsQuerySchema, request.query, 'query')
    return viaCore(() => core.listReviews(session.orgId, query))
  })

  app.put('/v1/reviews/:id/reply', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(replyToReviewBodySchema, request.body, 'reply body')
    const key = idempotencyKeyFor(request, `review.reply:${session.orgId}:${id}:${body.reply}`)
    return viaCore(() => core.replyToReview(session.orgId, id, body.reply, key, ctxOf(request, session.profileId)))
  })

  // —— Schedule ——
  app.get('/v1/compliance', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(complianceListSchema, () => core.listCompliance(session.orgId, ctxOf(request, session.profileId)))
  })

  app.post('/v1/compliance/:id', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(complianceWriteSchema, request.body, 'compliance action')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(complianceResultSchema, () =>
      core.changeCompliance(session.orgId, id, body, key, ctxOf(request, session.profileId)))
  })

  app.get('/v1/settings/review-requests', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(reviewSettingsSchema, () => core.reviewSettings(session.orgId, ctxOf(request, session.profileId)))
  })

  app.post('/v1/settings/review-requests', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const body = parse(reviewSettingsWriteSchema, request.body, 'review settings')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(reviewSettingsSchema, () =>
      core.changeReviewSettings(session.orgId, body, key, ctxOf(request, session.profileId)))
  })

  // —— ADR-0176 Stage 2: Owner-only Org Settings & 12-Month Immutable Activity Log ——
  app.get('/v1/settings', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(orgSettingsSchema, () =>
      core.getOrgSettings(session.orgId, ctxOf(request, session.profileId)))
  })

  app.patch('/v1/settings', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const body = parse(orgSettingsUpdateSchema, request.body, 'organisation settings')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(orgSettingsSchema, () =>
      core.updateOrgSettings(session.orgId, body, key, ctxOf(request, session.profileId)))
  })

  app.get('/v1/settings/activity', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const query = parse(activityLogQuerySchema, request.query, 'activity log query')
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(activityLogPageSchema, () =>
      core.listOrgActivity(session.orgId, query, ctxOf(request, session.profileId)))
  })

  // —— ADR-0175: Team & Licences directory (Owner & Manager) and Owner management writes ——
  app.get('/v1/team', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(teamDirectorySchema, () =>
      core.getTeamDirectory(session.orgId, ctxOf(request, session.profileId)))
  })

  app.post('/v1/team/invites', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const body = parse(teamCreateInviteBodySchema, request.body, 'team invite')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(teamInviteItemSchema, () =>
      core.createTeamInvite(session.orgId, body, key, ctxOf(request, session.profileId)))
  })

  app.delete('/v1/team/invites/:id', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const id = paramId(request)
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(okResponseSchema, () =>
      core.revokeTeamInvite(session.orgId, id, key, ctxOf(request, session.profileId)))
  })

  app.post('/v1/team/join-code', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const body = parse(teamJoinCodeActionBodySchema, request.body, 'join code action')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(teamJoinCodeResultSchema, () =>
      core.changeTeamJoinCode(session.orgId, body, key, ctxOf(request, session.profileId)))
  })

  app.patch('/v1/team/members/:id/role', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const id = paramId(request)
    const body = parse(teamRoleChangeBodySchema, request.body, 'role change')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(okResponseSchema, () =>
      core.changeTeamMemberRole(session.orgId, id, body, key, ctxOf(request, session.profileId)))
  })

  app.post('/v1/team/members/:id/remove', async (request, reply) => {
    const session = await app.requireRole(request, ['owner'])
    const id = paramId(request)
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(teamRemoveResultSchema, () =>
      core.removeTeamMember(session.orgId, id, key, ctxOf(request, session.profileId)))
  })

  app.get('/v1/schedule', async (request) => {
    const session = await app.requireSession(request)
    const query = parse(scheduleQuerySchema, request.query, 'query')
    return viaCore(() => core.getSchedule(session.orgId, query))
  })

  app.patch('/v1/jobs/:id/schedule', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(scheduleJobBodySchema, request.body, 'appointment')
    const key = intentKey(request)
    return checkedCore(okResponseSchema, () =>
      core.scheduleJob(session.orgId, id, body, key, ctxOf(request, session.profileId)))
  })

  app.post('/v1/jobs/:id/assignment/preview', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(assignmentPreviewBodySchema, request.body, 'assignment preview')
    const key = intentKey(request)
    reply.header('Cache-Control', 'private, no-store')
    return checkedCore(assignmentResultSchema, () =>
      core.assignJob(session.orgId, id, body, key, ctxOf(request, session.profileId), true))
  })

  app.put('/v1/jobs/:id/assignment', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const id = paramId(request)
    const body = parse(assignJobBodySchema, request.body, 'assignment body')
    const key = intentKey(request)
    return checkedCore(assignmentResultSchema, () => core.assignJob(session.orgId, id, body, key, ctxOf(request, session.profileId)))
  })
}
