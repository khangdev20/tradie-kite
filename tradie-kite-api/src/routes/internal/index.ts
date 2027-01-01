import { changeCompliance, listCompliance } from '../../services/compliance.service'
import {
  getInsightsProfitability,
  getInsightsSuburbs,
  getLatestMondayDigest,
} from '../../services/insights-digest.service'
import {
  listOrgActivity,
  readOrgSettings,
  updateOrgSettings,
} from '../../services/org-settings.service'
import {
  changeTeamJoinCode,
  changeTeamMemberRole,
  createTeamInvite,
  getTeamDirectory,
  removeTeamMember,
  revokeTeamInvite,
} from '../../services/team.service'
import { readReviewSettings, changeReviewSettings, dispatchReviews } from '../../services/review-requests'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { getStorefrontStatus, getStorefrontSnapshot, readOrgDirectory } from '../../services/storefront.service'
import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { timingSafeEqual } from 'node:crypto'
import type { ZodType } from 'zod'
import {
  repeatActionSchema, repeatQuerySchema, receivablesQuerySchema,
  insightsQuerySchema, insightsProfitabilitySchema, insightsSuburbsSchema, mondayDigestSchema,
  orgSettingsSchema, orgSettingsUpdateSchema, activityLogQuerySchema, activityLogPageSchema,
  teamDirectorySchema, teamCreateInviteBodySchema, teamInviteItemSchema,
  teamJoinCodeActionBodySchema, teamJoinCodeResultSchema, teamRoleChangeBodySchema, teamRemoveResultSchema,
  complianceWriteSchema, reviewSettingsWriteSchema,
  assignJobBodySchema, assignmentPreviewBodySchema, scheduleJobBodySchema, enquiryJobQuerySchema, enquiryJobsSchema,
  createJobFromEnquiryBodySchema,
  createJobFromEnquiryResponseSchema,
  cursorPageSchema,
  cursorQuerySchema,
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceJobsQuerySchema,
  invoiceListItemSchema,
  listCustomersQuerySchema,
  listInvoicesQuerySchema,
  listQuotesQuerySchema,
  listReviewsQuerySchema,
  nudgeQuotesResponseSchema,
  nudgeQuotesBodySchema,
  okResponseSchema,
  orgIntakeLinkSchema,
  overviewSchema,
  panelContextResponseSchema,
  panelCustomerCreateBodySchema,
  panelInvoiceActionSchema,
  panelInvoiceCreateBodySchema,
  panelInvoicePreviewBodySchema,
  panelJobCreateBodySchema,
  priceBookItemSchema, priceBookQuerySchema, priceBookRevisionSchema, priceBookUpdateSchema,
  panelQuoteDraftSchema,
  panelQuoteShareSchema, panelQuoteSendSchema,
  panelQuoteUpdateSchema,
  paymentsSummarySchema,
  quoteListItemSchema,
  internalQuotesSummarySchema,
  remindInvoiceResponseSchema,
  remindInvoiceBodySchema,
  replyToReviewBodySchema,
  reportsQuerySchema,
  reportsSummarySchema,
  resolveIntakeLinkBodySchema,
  resolveIntakeLinkResponseSchema,
  reviewListItemSchema,
  reviewsSummarySchema,
  scheduleQuerySchema,
  scheduleResponseSchema,
  sendSmsBodySchema,
  sendSmsResponseSchema,
  startPaymentBodySchema,
  startPaymentResponseSchema,
  updateCustomerNotesBodySchema,
} from '@tradiemate/contracts'
import { env } from '../../config/env'
import { OutboxService } from '../../services/outbox.service'
import { auth } from '../../config/auth'
import { findAuthAccount, sendProfileError } from '../../middleware/auth.middleware'
import { resolveSessionProfile, SessionProfileError } from '../../services/session-profile.service'
import { InternalOrgService, type ResolvedOrg } from '../../services/internal-org.service'
import { InternalFacadeService } from '../../services/internal-facade.service'
import { db } from '../../config/db'
import { listReceivables } from '../../services/receivables'
import { changeRepeat, repeatBoard } from '../../services/repeat-work'
import { createPanelRecord, requirePanelActor, requirePanelOwner } from '../../services/panel-create.service'
import { changePriceBook, listPriceBook } from '../../services/panel-price-book.service'
import { getPanelQuote, markQuoteSent, savePanelQuote, sharePanelQuote } from '../../services/panel-quote.service'
import {
  changePanelInvoice, getInvoiceJob, getPanelInvoice, listInvoiceJobs, previewPanelInvoice,
} from '../../services/panel-invoice.service'
import { InternalAuditService, InternalIdempotency } from '../../services/internal-audit.service'
import { importCommitBodySchema, importPreviewBodySchema, quoteFromEnquirySchema } from '@tradiemate/contracts'
import { quoteFromEnquiry } from '../../services/panel-quote.service'
import { archiveCall, listConfirmedCalls } from '../../services/missed-call/inbox'
import { previewCustomers, importCustomers } from '../../services/customer-import.service'
import { JobFromEnquiryService } from '../../services/job-from-enquiry.service'
import { smsSettingsWriteSchema, smsUnsubscribeSchema } from '@tradiemate/contracts'
import { readSmsSettings, changeSmsSettings } from '../../services/sms/settings'
import { unsubscribe } from '../../services/sms/preferences'
import { OrgIntakeLinkService } from '../../services/org-intake-link.service'
import { sendTransactionalSms } from '../../services/sms.service'
import { InternalPaymentService } from '../../services/internal-payment.service'
import { AppError } from '../../utils/errors'

/**
 * Internal API for the business service (ADR-0007, ADR-0036 Internal API v2).
 * Protections:
 *   1. Constant-time bearer token comparison (INTERNAL_SERVICE_TOKEN / _NEXT).
 *   2. Optional IP allowlist via INTERNAL_IP_ALLOWLIST.
 *   3. Org-scoped routes; writes require Idempotency-Key and write audit_log.
 */

function tokensMatch(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

function ipAllowed(ip: string | undefined): boolean {
  const list = (env.INTERNAL_IP_ALLOWLIST ?? '').trim()
  if (!list) return true
  if (!ip) return false
  return list.split(',').map((s) => s.trim()).includes(ip)
}

function requestIdOf(request: FastifyRequest): string {
  const header = request.headers['x-request-id']
  if (typeof header === 'string' && header.trim()) return header.trim().slice(0, 128)
  return request.id
}

function actorProfileId(request: FastifyRequest): string | null {
  const header = request.headers['x-actor-profile-id']
  return typeof header === 'string' && /^[0-9a-f-]{36}$/i.test(header) ? header : null
}

function requireIdempotencyKey(request: FastifyRequest): string {
  const raw = request.headers['idempotency-key']
  const key = typeof raw === 'string' ? raw.trim() : ''
  if (!key || key.length > 128) {
    throw new AppError('Idempotency-Key header is required.', 422, 'VALIDATION')
  }
  return key
}

function requirePanelProfileId(request: FastifyRequest) {
  const profileId = actorProfileId(request)
  if (!profileId || !UUID_RE.test(profileId)) {
    throw new AppError('An active business profile is required.', 403, 'FORBIDDEN_ROLE')
  }
  return profileId
}

async function requireFinanceOwner(request: FastifyRequest, org: ResolvedOrg) {
  const profileId = actorProfileId(request)
  if (!profileId || !UUID_RE.test(profileId)) throw new AppError('An owner profile is required.', 403, 'FORBIDDEN_ROLE')
  await requirePanelOwner(db, org, profileId)
  return profileId
}

function panelCreateContext(request: FastifyRequest) {
  return { profileId: requirePanelProfileId(request), requestId: requestIdOf(request), key: requireIdempotencyKey(request) }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function requireUuid(value: string, what: string): string {
  if (!UUID_RE.test(value)) throw new AppError(`Invalid ${what}.`, 422, 'VALIDATION')
  return value
}

function parseOrThrow<T>(schema: ZodType<T, any, any>, input: unknown, what: string): T {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new AppError(`Invalid ${what}.`, 422, 'VALIDATION', parsed.error.issues)
  return parsed.data
}

/**
 * Idempotency-Key + audit_log wrapper for Facade writes (ADR-0036).
 * Replays return the stored response without re-running side effects (SMS, writes).
 */
async function idempotentWrite<T>(
  request: FastifyRequest,
  org: ResolvedOrg,
  opts: {
    name: string
    entityId?: string
    hashPayload: unknown
    matchRequest?: boolean
    schema: ZodType<T, any, any>
    run: () => Promise<T>
    audit: { action: string; entity: string; entityId?: string; changes?: (data: T) => Record<string, unknown> }
  },
): Promise<T> {
  const key = requireIdempotencyKey(request)
  const scope = `internal.${opts.name}:${org.orgId}${opts.entityId ? `:${opts.entityId}` : ''}`
  const existing = await InternalIdempotency.begin({
    orgId: org.orgId,
    scope,
    key,
    requestHash: InternalIdempotency.hashRequest(opts.hashPayload),
    matchRequest: opts.matchRequest,
  })
  if (existing.hit) return opts.schema.parse(existing.response)

  try {
    const data = opts.schema.parse(await opts.run())
    await InternalIdempotency.complete(scope, key, data)
    await InternalAuditService.write({
      orgId: org.orgId,
      action: opts.audit.action,
      entity: opts.audit.entity,
      entityId: opts.audit.entityId ?? opts.entityId,
      requestId: requestIdOf(request),
      profileId: actorProfileId(request),
      changes: opts.audit.changes?.(data),
    })
    return data
  } catch (err) {
    await InternalIdempotency.fail(scope, key)
    throw err
  }
}

export async function internalRoutes(fastify: FastifyInstance) {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('Cache-Control', 'no-store')
    const configured = env.INTERNAL_SERVICE_TOKEN
    if (!configured) {
      return reply.status(503).send({
        success: false,
        error: { code: 'INTERNAL_API_DISABLED', message: 'Internal API not configured.' },
      })
    }
    const header = request.headers.authorization ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    const next = env.INTERNAL_SERVICE_TOKEN_NEXT
    const currentMatch = !!token && tokensMatch(token, configured)
    const nextMatch = !!token && !!next && tokensMatch(token, next)
    if (!currentMatch && !nextMatch) {
      request.log.warn({ requestId: requestIdOf(request), reason: 'INVALID_SERVICE_TOKEN' }, 'Internal request refused')
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid service token.', reason: 'INVALID_SERVICE_TOKEN' },
      })
    }
    if (!ipAllowed(request.ip)) {
      request.log.warn({ requestId: requestIdOf(request), reason: 'IP_NOT_ALLOWED' }, 'Internal request refused')
      return reply.status(403).send({
        success: false,
        error: { code: 'IP_NOT_ALLOWED', message: 'Caller IP not allowed.' },
      })
    }
  })

  fastify.addHook('onRequest', async (request) => {
    request.log.info({
      requestId: requestIdOf(request),
      route: request.routeOptions.url,
      method: request.method,
    }, 'internal.request')
  })

  /**
   * GET /internal/orgs/:id/entitlements
   */
  fastify.get<{ Params: { id: string } }>('/orgs/:id/entitlements', async (request, reply) => {
    const orgId = requireUuid(request.params.id, 'organisation ID')
    const resolved = await withTenant(orgId, () => OutboxService.resolveOrgEntitlements(orgId))
    if (!resolved) {
      return reply.status(404).send({
        success: false,
        error: { code: 'ORG_NOT_FOUND', message: 'Organisation not found.' },
      })
    }
    return reply.send({ success: true, data: resolved })
  })

  fastify.get<{ Querystring: { cursor?: string } }>('/orgs/storefront-directory', async (request) => {
    const cursor = request.query.cursor ? requireUuid(request.query.cursor, 'cursor') : null
    return { success: true, data: await readOrgDirectory(cursor) }
  })

  fastify.get<{ Params: { id: string } }>('/orgs/:id/storefront-status', async (request) => {
    const id = requireUuid(request.params.id, 'organisation ID')
    return { success: true, data: await getStorefrontStatus(id) }
  })

  fastify.get<{ Params: { id: string } }>('/orgs/:id/storefront-snapshot', async (request) => {
    const id = requireUuid(request.params.id, 'organisation ID')
    return { success: true, data: await getStorefrontSnapshot(id) }
  })

  fastify.post<{ Body: { kind: 'cookie' | 'bearer'; credential: string } }>('/sessions/resolve', {
    schema: {
      body: {
        type: 'object', required: ['kind', 'credential'],
        properties: {
          kind: { type: 'string', enum: ['cookie', 'bearer'] },
          credential: { type: 'string', minLength: 1, maxLength: 16384 },
        },
      },
    },
  }, async (request, reply) => {
    const { kind, credential } = request.body
    try {
      const invalid = new SessionProfileError(401, 'UNAUTHORIZED', 'Invalid or expired token')
      if (/[\x00-\x1f\x7f-\uffff]/.test(credential) || (kind === 'bearer' && /[\s,]/.test(credential))) throw invalid
      const headers = kind === 'bearer'
        ? new Headers({ authorization: `Bearer ${credential}` })
        : new Headers({ cookie: credential })
      const { response } = await auth.api.getSession({
        headers, returnHeaders: true, query: { disableRefresh: true, disableCookieCache: true },
      })
      if (!response?.session || !response.user) throw invalid
      const account = await findAuthAccount(response.user.id)
      if (!account) throw new SessionProfileError(403, 'PROFILE_ENDED', 'Profile access ended', 'ACCOUNT_MISSING')
      if (!account.isActive) throw new SessionProfileError(403, 'ACCOUNT_INACTIVE', 'Account inactive')
      const { activeProfile, expiresAt, changed } = await resolveSessionProfile(response.session, account.id)
      if (changed) reply.header('X-Profile-Changed', '1')
      return {
        success: true,
        data: { accountId: account.id, profileId: activeProfile.id, orgId: activeProfile.orgId,
          role: activeProfile.role, expiresAt: expiresAt.toISOString() },
      }
    } catch (error) {
      return sendProfileError(request, reply, error, true)
    }
  })

  /**
   * POST /internal/orgs/:orgId/jobs/from-enquiry
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/jobs/from-enquiry', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = createJobFromEnquiryBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid from-enquiry body.', 422, 'VALIDATION', parsed.error.issues)
    }
    const result = await JobFromEnquiryService.create(org, parsed.data, {
      key: requireIdempotencyKey(request), requestId: requestIdOf(request), profileId: actorProfileId(request),
    })
    return reply.send({ success: true, data: createJobFromEnquiryResponseSchema.parse(result) })
  })

  /**
   * POST /internal/orgs/:orgId/sms
   * Never log destination or body.
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/sms', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = sendSmsBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid SMS body.', 422, 'VALIDATION', parsed.error.issues)
    }
    if (parsed.data.purpose === 'review_request') {
      throw new AppError('Review requests require a settled invoice.', 422, 'VALIDATION')
    }
    if (parsed.data.purpose === 'quote_nudge') {
      throw new AppError('Review and select quotes first.', 422, 'VALIDATION')
    }
    const idempotencyKey = requireIdempotencyKey(request)
    const scope = `internal.sms:${org.orgId}:${parsed.data.purpose}:${idempotencyKey}`
    const requestHash = InternalIdempotency.hashRequest({
      purpose: parsed.data.purpose,
      bodyLen: parsed.data.body.length,
    })
    const existing = await InternalIdempotency.begin({
      orgId: org.orgId,
      scope,
      key: idempotencyKey,
      requestHash,
    })
    if (existing.hit) {
      const replay = sendSmsResponseSchema.parse(existing.response)
      return reply.send({ success: true, data: replay })
    }

    try {
      const result = await sendTransactionalSms({
        orgId: org.orgId,
        to: parsed.data.to,
        body: parsed.data.body,
        purpose: parsed.data.purpose,
        timezone: org.timezone,
      })
      const data = sendSmsResponseSchema.parse(result)
      await InternalIdempotency.complete(scope, idempotencyKey, data)
      await InternalAuditService.write({
        orgId: org.orgId,
        action: 'sms.sent',
        entity: 'sms',
        requestId: requestIdOf(request),
        profileId: actorProfileId(request),
        changes: { purpose: parsed.data.purpose, messageId: data.messageId },
      })
      request.log.info({
        requestId: requestIdOf(request),
        purpose: parsed.data.purpose,
        messageId: data.messageId,
      }, 'internal.sms.sent')
      return reply.send({ success: true, data })
    } catch (err) {
      await InternalIdempotency.fail(scope, idempotencyKey)
      throw err
    }
  })

  /**
   * POST /internal/orgs/:orgId/payments/start
   */
  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/payments/start', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const parsed = startPaymentBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid payment start body.', 422, 'VALIDATION', parsed.error.issues)
    }
    const idempotencyKey = requireIdempotencyKey(request)
    const scope = `internal.payments.start:${org.orgId}:${parsed.data.purpose}:${idempotencyKey}`
    const requestHash = InternalIdempotency.hashRequest(parsed.data)
    const existing = await InternalIdempotency.begin({
      orgId: org.orgId,
      scope,
      key: idempotencyKey,
      requestHash,
    })
    if (existing.hit) {
      const replay = startPaymentResponseSchema.parse(existing.response)
      return reply.send({ success: true, data: replay })
    }

    try {
      const result = await InternalPaymentService.start(org, parsed.data, requestIdOf(request))
      const data = startPaymentResponseSchema.parse(result)
      await InternalIdempotency.complete(scope, idempotencyKey, data)
      await InternalAuditService.write({
        orgId: org.orgId,
        action: 'payment.start',
        entity: 'payment',
        requestId: requestIdOf(request),
        profileId: actorProfileId(request),
        changes: { purpose: parsed.data.purpose },
      })
      return reply.send({ success: true, data })
    } catch (err) {
      await InternalIdempotency.fail(scope, idempotencyKey)
      throw err
    }
  })

  // —— Facade reads (ADR-0036 phase 2) ——

  /**
   * GET /internal/accounts/:accountId/panel-context
   * Profiles the account may switch to (same eligibility as /auth/me). Never exposes phone/email.
   */
  fastify.get<{ Params: { accountId: string }; Querystring: { profileId?: string } }>(
    '/accounts/:accountId/panel-context',
    async (request, reply) => {
      const accountId = requireUuid(request.params.accountId, 'account id')
      const profileId = request.query.profileId ? requireUuid(request.query.profileId, 'profile id') : undefined
      const data = panelContextResponseSchema.parse(await InternalFacadeService.panelContext(accountId, profileId))
      return reply.send({ success: true, data })
    },
  )

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/customers', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listCustomersQuerySchema, request.query, 'query')
    const data = cursorPageSchema(customerSummarySchema).parse(await InternalFacadeService.listCustomers(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const data = customerDetailSchema.parse(await InternalFacadeService.getCustomer(org, id))
    return reply.send({ success: true, data })
  })

  /** A customer's jobs and invoices, newest first (ADR-0042 B1). Inside the existing customers group. */
  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id/jobs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const query = parseOrThrow(cursorQuerySchema, request.query, 'query')
    const data = cursorPageSchema(customerJobSchema).parse(await InternalFacadeService.listCustomerJobs(org, id, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/receivables', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const query = parseOrThrow(receivablesQuerySchema, request.query, 'receivables')
    return { success: true, data: await listReceivables(org, requirePanelProfileId(request), query) }
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/insights/repeat', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const query = parseOrThrow(repeatQuerySchema, request.query, 'repeat work')
    return { success: true, data: await repeatBoard(org, requirePanelProfileId(request), query) }
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/insights/repeat', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(repeatActionSchema, request.body, 'repeat action')
    return { success: true, data: await changeRepeat(org, panelCreateContext(request), body) }
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const data = paymentsSummarySchema.parse(await InternalFacadeService.paymentsSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/invoices', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const query = parseOrThrow(listInvoicesQuerySchema, request.query, 'query')
    const data = cursorPageSchema(invoiceListItemSchema).parse(await InternalFacadeService.listInvoices(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reports', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const query = parseOrThrow(reportsQuerySchema, request.query, 'query')
    const data = reportsSummarySchema.parse(await InternalFacadeService.reports(org, query))
    return reply.send({ success: true, data })
  })

  // ADR-0173 Wave 4: Owner-only Insights (Profitability & Suburbs) + Monday Morning Digest
  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/insights/profitability', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    await requireFinanceOwner(request, org)
    const query = parseOrThrow(insightsQuerySchema, request.query, 'insights profitability')
    const data = insightsProfitabilitySchema.parse(await getInsightsProfitability(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/insights/suburbs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    await requireFinanceOwner(request, org)
    const query = parseOrThrow(insightsQuerySchema, request.query, 'insights suburbs')
    const data = insightsSuburbsSchema.parse(await getInsightsSuburbs(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/digest/latest', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    await requireFinanceOwner(request, org)
    const data = mondayDigestSchema.parse(await getLatestMondayDigest(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/overview', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = overviewSchema.parse(await InternalFacadeService.overview(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/schedule', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(scheduleQuerySchema, request.query, 'query')
    const data = scheduleResponseSchema.parse(await InternalFacadeService.schedule(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/price-book', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const query = parseOrThrow(priceBookQuerySchema, request.query, 'price book search')
    const data = await listPriceBook(org, requirePanelProfileId(request), query)
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/price-book', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const item = parseOrThrow(priceBookItemSchema, request.body, 'price book item')
    const data = await changePriceBook(org, panelCreateContext(request), { action: 'price_book.created', item })
    return reply.code(201).send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/price-book/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'price book id')
    const update = parseOrThrow(priceBookUpdateSchema, request.body, 'price book update')
    const data = await changePriceBook(org, panelCreateContext(request), { action: 'price_book.updated', id, ...update })
    return reply.send({ success: true, data })
  })

  fastify.delete<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/price-book/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'price book id')
    const { revision } = parseOrThrow(priceBookRevisionSchema, request.query, 'price book revision')
    const data = await changePriceBook(org, panelCreateContext(request), { action: 'price_book.archived', id, revision })
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/quotes/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = internalQuotesSummarySchema.parse(await InternalFacadeService.quotesSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/quotes', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listQuotesQuerySchema, request.query, 'query')
    const data = cursorPageSchema(quoteListItemSchema).parse(await InternalFacadeService.listQuotes(org, query))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/quotes/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const data = await getPanelQuote(org, requirePanelProfileId(request), requireUuid(request.params.id, 'quote id'))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reviews/summary', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const data = reviewsSummarySchema.parse(await InternalFacadeService.reviewsSummary(org))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/reviews', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const query = parseOrThrow(listReviewsQuerySchema, request.query, 'query')
    const data = cursorPageSchema(reviewListItemSchema).parse(await InternalFacadeService.listReviews(org, query))
    return reply.send({ success: true, data })
  })

  // ADR-0156. The owner and active org are rechecked in each invoice transaction.
  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/payments/invoice-jobs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const query = parseOrThrow(invoiceJobsQuerySchema, request.query, 'invoice job query')
    const data = await listInvoiceJobs(org, requirePanelProfileId(request), query)
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/payments/invoice-jobs/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const data = await getInvoiceJob(org, requirePanelProfileId(request), requireUuid(request.params.id, 'job id'))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/payments/invoices/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const data = await getPanelInvoice(org, requirePanelProfileId(request), requireUuid(request.params.id, 'invoice id'))
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/payments/invoices/preview', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(panelInvoicePreviewBodySchema, request.body, 'invoice preview')
    const data = await previewPanelInvoice(org, requirePanelProfileId(request), body)
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/payments/invoices', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(panelInvoiceCreateBodySchema, request.body, 'invoice')
    const data = await changePanelInvoice(org, panelCreateContext(request), { action: 'invoice.created', body })
    return reply.code(201).send({ success: true, data })
  })

  for (const verb of ['issue', 'link'] as const) {
    fastify.post<{ Params: { orgId: string; id: string } }>(`/orgs/:orgId/payments/invoices/:id/${verb}`, async (request, reply) => {
      if (verb === 'link') reply.header('Cache-Control', 'private, no-store')
      const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
      const id = requireUuid(request.params.id, 'invoice id')
      const { expectedOutstandingCents } = parseOrThrow(panelInvoiceActionSchema, request.body, 'balance')
      const data = await changePanelInvoice(org, panelCreateContext(request), {
        action: verb === 'issue' ? 'invoice.issued' : 'invoice.link_issued', id, expectedOutstandingCents,
      })
      return reply.send({ success: true, data })
    })
  }

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/compliance', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    return { success: true, data: await listCompliance(org, requirePanelProfileId(request)) }
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/compliance/:id', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const input = parseOrThrow(complianceWriteSchema, request.body, 'compliance action')
    const data = await changeCompliance(org, panelCreateContext(request), requireUuid(request.params.id, 'profile id'), input)
    return { success: true, data }
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/settings/review-requests', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    return { success: true, data: await readReviewSettings(org, requirePanelProfileId(request)) }
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/settings/review-requests', async (request) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(reviewSettingsWriteSchema, request.body, 'review settings')
    return { success: true, data: await changeReviewSettings(org, panelCreateContext(request), body) }
  })

  fastify.post('/reviews/dispatch', async () => ({ success: true, data: { submitted: await dispatchReviews() } }))

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/settings/missed-call-sms', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const data = await readSmsSettings(org, requirePanelProfileId(request))
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/settings/missed-call-sms', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(smsSettingsWriteSchema, request.body, 'text-back setting')
    const data = await changeSmsSettings(org, panelCreateContext(request), body)
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.post('/sms/unsubscribe', async (request, reply) => {
    const { token } = parseOrThrow(smsUnsubscribeSchema, request.body, 'unsubscribe link')
    const data = await unsubscribe(token)
    return reply.header('Cache-Control', 'no-store').send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/missed-calls/:id/archive', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const data = await archiveCall(org, requirePanelProfileId(request), requireUuid(request.params.id, 'call id'))
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string }; Querystring: { id?: string } }>('/orgs/:orgId/missed-calls', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = request.query.id ? requireUuid(request.query.id, 'call id') : undefined
    const data = await listConfirmedCalls(org, requirePanelProfileId(request), id)
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/quotes/from-enquiry', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(quoteFromEnquirySchema, request.body, 'enquiry quote')
    const data = await quoteFromEnquiry(org, panelCreateContext(request), body)
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/imports/preview', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(importPreviewBodySchema, request.body, 'customer file')
    const data = await previewCustomers(org, requirePanelProfileId(request), body.csv)
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/imports/commit', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(importCommitBodySchema, request.body, 'customer import')
    const data = await importCustomers(org, panelCreateContext(request), body)
    return reply.send({ success: true, data })
  })

  // —— Facade writes (ADR-0036 phase 3b): Idempotency-Key + audit_log ——

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/customers', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(panelCustomerCreateBodySchema, request.body, 'customer')
    const data = await createPanelRecord(org, { entity: 'customer', body }, panelCreateContext(request))
    return reply.code(201).send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/jobs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const body = parseOrThrow(panelJobCreateBodySchema, request.body, 'job')
    const data = await createPanelRecord(org, { entity: 'job', body }, panelCreateContext(request))
    return reply.code(201).send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/quotes', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const draft = parseOrThrow(panelQuoteDraftSchema, request.body, 'quote')
    const data = await savePanelQuote(org, panelCreateContext(request), draft)
    return reply.code(201).send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/quotes/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'quote id')
    const { draft, updatedAt } = parseOrThrow(panelQuoteUpdateSchema, request.body, 'quote update')
    const data = await savePanelQuote(org, panelCreateContext(request), draft, { id, updatedAt })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/quotes/:id/share', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'quote id')
    const { updatedAt } = parseOrThrow(panelQuoteShareSchema, request.body, 'quote version')
    const data = await sharePanelQuote(org, panelCreateContext(request), id, updatedAt)
    return reply.send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/customers/:id/notes', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'customer id')
    const body = parseOrThrow(updateCustomerNotesBodySchema, request.body, 'notes body')
    const data = await idempotentWrite(request, org, {
      name: 'customers.notes',
      entityId: id,
      hashPayload: { id, notes: body.notes },
      schema: okResponseSchema,
      run: () => InternalFacadeService.updateCustomerNotes(org, id, body.notes),
      audit: { action: 'customer.notes_updated', entity: 'customer', changes: () => ({ notesLength: body.notes.length }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/enquiries/jobs', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const { ids } = parseOrThrow(enquiryJobQuerySchema, request.body, 'enquiries')
    const rows = await InternalFacadeService.enquiryJobs(org, requirePanelProfileId(request), ids)
    const data = enquiryJobsSchema.parse(rows.map(r => ({ ...r, scheduledAt: r.scheduledAt?.toISOString() ?? null })))
    return reply.send({ success: true, data })
  })

  fastify.patch<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/jobs/:id/schedule', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'job id')
    const body = parseOrThrow(scheduleJobBodySchema, request.body, 'appointment')
    const data = await InternalFacadeService.scheduleJob(org, panelCreateContext(request), id, body)
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/jobs/:id/assignment/preview', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'job id')
    const body = parseOrThrow(assignmentPreviewBodySchema, request.body, 'assignment preview')
    const data = await InternalFacadeService.assignJob(org, panelCreateContext(request), id, body, true)
    return reply.header('Cache-Control', 'private, no-store').send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/jobs/:id/assignment', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'job id')
    const body = parseOrThrow(assignJobBodySchema, request.body, 'assignment body')
    const data = await InternalFacadeService.assignJob(org, panelCreateContext(request), id, body)
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/quotes/:id/sent', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(requireUuid(request.params.orgId, 'organisation id'))
    const id = requireUuid(request.params.id, 'quote id')
    const { updatedAt, autoNudgeEnabled } = parseOrThrow(panelQuoteSendSchema, request.body, 'quote version')
    const data = await markQuoteSent(org, panelCreateContext(request), id, updatedAt, autoNudgeEnabled)
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/quotes/nudge', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const { profileId, requestId } = panelCreateContext(request)
    const { nudgeRevision, quoteIds } = parseOrThrow(nudgeQuotesBodySchema, request.body, 'reminder confirmation')
    const data = await idempotentWrite(request, org, {
      name: 'quotes.nudge',
      hashPayload: { profileId, nudgeRevision, quoteIds },
      matchRequest: true,
      schema: nudgeQuotesResponseSchema,
      run: () => InternalFacadeService.nudgeQuotes(org, requestId, profileId, nudgeRevision, quoteIds),
      // Per-quote `quote.nudged` rows are written by the service; this is the batch summary.
      audit: { action: 'quote.nudge_batch', entity: 'quote', changes: (d) => ({ nudged: d.nudged }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.put<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/reviews/:id/reply', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'review id')
    const body = parseOrThrow(replyToReviewBodySchema, request.body, 'reply body')
    const data = await idempotentWrite(request, org, {
      name: 'reviews.reply',
      entityId: id,
      hashPayload: { id, replyLength: body.reply.length },
      schema: okResponseSchema,
      run: () => InternalFacadeService.replyToReview(org, id, body.reply),
      audit: { action: 'review.replied', entity: 'review', changes: () => ({ replyLength: body.reply.length }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/payments/invoices/:id/remind', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const id = requireUuid(request.params.id, 'invoice id')
    const profileId = requirePanelProfileId(request)
    await requirePanelActor(db, org, profileId)
    const { expectedOutstandingCents } = parseOrThrow(remindInvoiceBodySchema, request.body, 'confirmed balance')
    const data = await idempotentWrite(request, org, {
      name: 'payments.invoices.remind',
      entityId: id,
      hashPayload: { id, profileId, expectedOutstandingCents },
      matchRequest: true,
      schema: remindInvoiceResponseSchema,
      run: async () => {
        const { messageId } = await InternalFacadeService.remindInvoice(org, id, expectedOutstandingCents)
        return { messageId }
      },
      audit: { action: 'invoice.reminded', entity: 'invoice', changes: (d) => ({ messageId: d.messageId }) },
    })
    return reply.send({ success: true, data })
  })

  // —— Panel-independent organisation intake links (ADR-0173) ——

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/intake-link', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const data = orgIntakeLinkSchema.parse(await OrgIntakeLinkService.get(org))
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/intake-link/rotate', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const data = await idempotentWrite(request, org, {
      name: 'intake-link.rotate',
      entityId: org.orgId,
      hashPayload: { action: 'rotate', profileId },
      matchRequest: true,
      schema: orgIntakeLinkSchema,
      run: () => OrgIntakeLinkService.rotate(org),
      audit: { action: 'intake_link.rotated', entity: 'organisation', changes: (d) => ({ version: d.version, enabled: d.enabled }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/intake-link/revoke', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const data = await idempotentWrite(request, org, {
      name: 'intake-link.revoke',
      entityId: org.orgId,
      hashPayload: { action: 'revoke', profileId },
      matchRequest: true,
      schema: orgIntakeLinkSchema,
      run: () => OrgIntakeLinkService.revoke(org),
      audit: { action: 'intake_link.revoked', entity: 'organisation', changes: (d) => ({ version: d.version, enabled: d.enabled }) },
    })
    return reply.send({ success: true, data })
  })

  fastify.post('/intake-links/resolve', async (request, reply) => {
    const body = parseOrThrow(resolveIntakeLinkBodySchema, request.body, 'intake link key')
    const data = resolveIntakeLinkResponseSchema.parse(await OrgIntakeLinkService.resolve(body.key))
    return reply.send({ success: true, data })
  })

  // —— ADR-0176 Stage 2: Owner-only Org Settings & 12-Month Immutable Activity Log ——

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/settings', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const data = orgSettingsSchema.parse(await readOrgSettings(org))
    return reply.send({ success: true, data })
  })

  fastify.patch<{ Params: { orgId: string } }>('/orgs/:orgId/settings', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const body = parseOrThrow(orgSettingsUpdateSchema, request.body, 'organisation settings')
    let previousDueDays: number | undefined
    const data = await idempotentWrite(request, org, {
      name: 'settings.invoice-terms',
      entityId: org.orgId,
      hashPayload: { profileId, ...body },
      matchRequest: true,
      schema: orgSettingsSchema,
      run: async () => {
        const result = await updateOrgSettings(org, body)
        previousDueDays = result.previousDueDays
        return result.settings
      },
      audit: {
        action: 'settings.invoice_terms_updated',
        entity: 'organisation',
        changes: (d) => ({
          previousDueDays,
          defaultInvoiceDueDays: d.defaultInvoiceDueDays,
          settingsRevision: d.settingsRevision,
        }),
      },
    })
    return reply.send({ success: true, data })
  })

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/settings/activity', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    await requireFinanceOwner(request, org)
    const query = parseOrThrow(activityLogQuerySchema, request.query, 'activity log query')
    const data = activityLogPageSchema.parse(await listOrgActivity(org, query))
    return reply.send({ success: true, data })
  })

  // —— ADR-0175: Team & Licences directory, SMS invites, 24h Join Code, role changes & removal ——

  fastify.get<{ Params: { orgId: string } }>('/orgs/:orgId/team', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = requirePanelProfileId(request)
    const data = teamDirectorySchema.parse(await getTeamDirectory(org, profileId))
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/team/invites', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const body = parseOrThrow(teamCreateInviteBodySchema, request.body, 'team invite')
    const data = await idempotentWrite(request, org, {
      name: 'team.invite.create',
      entityId: org.orgId,
      hashPayload: { profileId, role: body.role, phoneHash: body.phone.replace(/\D/g, '').slice(-4), displayName: body.displayName ?? null },
      matchRequest: true,
      schema: teamInviteItemSchema,
      run: () => createTeamInvite(org, profileId, body),
      audit: {
        action: 'team.invited',
        entity: 'profile',
        changes: (d) => ({ role: d.role, inviteId: d.id }),
      },
    })
    return reply.send({ success: true, data })
  })

  fastify.delete<{ Params: { orgId: string; id: string } }>('/orgs/:orgId/team/invites/:id', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const inviteId = requireUuid(request.params.id, 'invite id')
    const data = await idempotentWrite(request, org, {
      name: 'team.invite.revoke',
      entityId: inviteId,
      hashPayload: { profileId, inviteId },
      matchRequest: true,
      schema: okResponseSchema,
      run: () => revokeTeamInvite(org, inviteId),
      audit: {
        action: 'team.invite_revoked',
        entity: 'profile',
        changes: () => ({ inviteId }),
      },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string } }>('/orgs/:orgId/team/join-code', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const profileId = await requireFinanceOwner(request, org)
    const body = parseOrThrow(teamJoinCodeActionBodySchema, request.body, 'join code action')
    const data = await idempotentWrite(request, org, {
      name: 'team.join-code',
      entityId: org.orgId,
      hashPayload: { profileId, action: body.action },
      matchRequest: true,
      schema: teamJoinCodeResultSchema,
      run: () => changeTeamJoinCode(org, body),
      audit: {
        action: body.action === 'rotate' ? 'team.join_code_rotated' : 'team.join_code_revoked',
        entity: 'organisation',
        changes: (d) => ({ active: d.active, version: d.version }),
      },
    })
    return reply.send({ success: true, data })
  })

  fastify.patch<{ Params: { orgId: string; profileId: string } }>('/orgs/:orgId/team/members/:profileId/role', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const actorProfileId = await requireFinanceOwner(request, org)
    const targetProfileId = requireUuid(request.params.profileId, 'profile id')
    const body = parseOrThrow(teamRoleChangeBodySchema, request.body, 'role change')
    const data = await idempotentWrite(request, org, {
      name: 'team.member.role',
      entityId: targetProfileId,
      hashPayload: { actorProfileId, targetProfileId, role: body.role },
      matchRequest: true,
      schema: okResponseSchema,
      run: () => changeTeamMemberRole(org, actorProfileId, targetProfileId, body.role),
      audit: {
        action: 'team.role_changed',
        entity: 'profile',
        changes: () => ({ role: body.role }),
      },
    })
    return reply.send({ success: true, data })
  })

  fastify.post<{ Params: { orgId: string; profileId: string } }>('/orgs/:orgId/team/members/:profileId/remove', async (request, reply) => {
    const org = await InternalOrgService.requireActiveOrg(request.params.orgId)
    const actorProfileId = await requireFinanceOwner(request, org)
    const targetProfileId = requireUuid(request.params.profileId, 'profile id')
    const data = await idempotentWrite(request, org, {
      name: 'team.member.remove',
      entityId: targetProfileId,
      hashPayload: { actorProfileId, targetProfileId },
      matchRequest: true,
      schema: teamRemoveResultSchema,
      run: () => removeTeamMember(org, actorProfileId, targetProfileId),
      audit: {
        action: 'team.removed',
        entity: 'profile',
        changes: (d) => ({
          unassignedCount: d.unassignedCount,
          handoverInProgressCount: d.handoverInProgressCount,
        }),
      },
    })
    return reply.send({ success: true, data })
  })
}
