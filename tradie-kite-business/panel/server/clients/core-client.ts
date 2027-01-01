import { storefrontSnapshot } from '@tradiemate/contracts'
import type {
  CoreApiClient,
  CoreCallContext,
  CreateJobFromEnquiryInput,
  OrgEntitlements,
  SendSmsInput,
  StartPaymentInput,
  SwitchProfileInput,
} from '@tradiemate/contracts'

type CoreEnvelope<T> = { success: true; data: T } | { success: false; error?: { code?: string; message?: string; details?: unknown } }

export class CoreHttpError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'CoreHttpError'
    this.status = status
    this.code = code
    this.details = details
  }
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function unwrapData<T>(res: Response, body: unknown, label: string): T {
  if (!res.ok) {
    const top = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const raw = top.error
    // Core's envelope is { error: { code, message, details } }; the public auth API uses { error: 'text', code }.
    const err = raw && typeof raw === 'object'
      ? (raw as { code?: string; message?: string; details?: unknown })
      : { message: typeof raw === 'string' ? raw : undefined, code: typeof top.code === 'string' ? top.code : undefined, details: top.details }
    throw new CoreHttpError(
      res.status,
      err?.message ?? `core ${label} ${res.status}`,
      err?.code,
      err?.details,
    )
  }

  if (body && typeof body === 'object' && 'success' in body) {
    const envelope = body as CoreEnvelope<T>
    if (envelope.success === true && 'data' in envelope) return envelope.data
  }

  // Entitlements historically returned a bare payload in some stubs.
  return body as T
}

/**
 * CoreApiClient implementation (ADR-0006 / ADR-0036).
 * Uses INTERNAL_SERVICE_TOKEN as bearer. Never logs tokens, phones, emails, or SMS bodies.
 */
export function createCoreClient(coreApiUrl: string, serviceToken: string): CoreApiClient {
  const base = coreApiUrl.replace(/\/$/, '')
  const authHeader = { authorization: `Bearer ${serviceToken}`, accept: 'application/json' }

  async function post<T>(
    path: string,
    body: unknown,
    opts?: { idempotencyKey?: string; actorProfileId?: string; requestId?: string },
    timeoutMs = 3_000,
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...authHeader,
      'content-type': 'application/json',
    }
    if (opts?.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey
    if (opts?.actorProfileId) headers['x-actor-profile-id'] = opts.actorProfileId
    if (opts?.requestId) headers['x-request-id'] = opts.requestId

    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  /** Fetch with one retry on network failure (not on HTTP errors). Reads are safe to repeat. */
  async function fetchRetry(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(3_000) })
    } catch {
      return fetch(url, { ...init, signal: AbortSignal.timeout(3_000) })
    }
  }

  function withQuery(path: string, query?: Record<string, string | number | boolean | undefined>): string {
    if (!query) return path
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params.set(key, String(value))
    }
    const qs = params.toString()
    return qs ? `${path}?${qs}` : path
  }

  async function get<T>(path: string, query?: Record<string, string | number | boolean | undefined>, ctx?: CoreCallContext): Promise<T> {
    const headers: Record<string, string> = { ...authHeader }
    if (ctx?.actorProfileId) headers['x-actor-profile-id'] = ctx.actorProfileId
    if (ctx?.requestId) headers['x-request-id'] = ctx.requestId
    const res = await fetchRetry(`${base}${withQuery(path, query)}`, { headers, redirect: 'error', cache: 'no-store' })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  async function put<T>(
    path: string,
    body: unknown,
    opts: { idempotencyKey: string; actorProfileId?: string; requestId?: string },
    method: 'PUT' | 'PATCH' | 'DELETE' = 'PUT',
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...authHeader,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      'idempotency-key': opts.idempotencyKey,
    }
    if (opts.actorProfileId) headers['x-actor-profile-id'] = opts.actorProfileId
    if (opts.requestId) headers['x-request-id'] = opts.requestId
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: 'error',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3_000),
    })
    const json = await readJson(res)
    return unwrapData<T>(res, json, path)
  }

  const org = (orgId: string) => `/internal/orgs/${encodeURIComponent(orgId)}`

  return {
    async getStorefrontStatus(orgId) {
      const path = `/internal/orgs/${encodeURIComponent(orgId)}/storefront-status`
      const res = await fetch(`${base}${path}`, { headers: authHeader, cache: 'no-store', signal: AbortSignal.timeout(2_000) })
      const result = unwrapData<{ active: boolean; publicationEpoch: number }>(res, await readJson(res), path)
      if (typeof result?.active !== 'boolean' || !Number.isSafeInteger(result.publicationEpoch)) throw new Error('Invalid Core storefront status')
      return result
    },
    async getStorefrontSnapshot(orgId) {
      return storefrontSnapshot.parse(await get(`/internal/orgs/${encodeURIComponent(orgId)}/storefront-snapshot`))
    },
    async listActiveOrgs(cursor) {
      return get('/internal/orgs/storefront-directory', { cursor })
    },
    async getOrgEntitlements(orgId: string): Promise<OrgEntitlements> {
      const data = await get<OrgEntitlements>(`/internal/orgs/${encodeURIComponent(orgId)}/entitlements`)
      if (typeof data.version !== 'number' || typeof data.flags !== 'object' || data.flags === null) {
        throw new Error('core entitlements: malformed response')
      }
      return { orgId, version: data.version, flags: data.flags }
    },

    quoteFromEnquiry: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/quotes/from-enquiry`, body, { idempotencyKey, ...ctx }),
    archiveCall: (orgId, id, ctx) => post(`${org(orgId)}/missed-calls/${encodeURIComponent(id)}/archive`, {}, ctx),
    listReceivables: (orgId, query, ctx) => get(`${org(orgId)}/payments/receivables`, query, ctx),
    repeatBoard: (orgId, query, ctx) => get(`${org(orgId)}/insights/repeat`, query, ctx),
    // A batch can submit up to 20 individually rechecked messages (3.5 s provider timeout each).
    changeRepeat: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/insights/repeat`, body, { idempotencyKey, ...ctx }, body.action === 'sms' ? 85_000 : 12_000),
    listCompliance: (orgId, ctx) => get(`${org(orgId)}/compliance`, undefined, ctx),
    changeCompliance: (orgId, profileId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/compliance/${encodeURIComponent(profileId)}`, body, { idempotencyKey, ...ctx }),
    reviewSettings: (orgId, ctx) => get(`${org(orgId)}/settings/review-requests`, undefined, ctx),
    changeReviewSettings: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/settings/review-requests`, body, { idempotencyKey, ...ctx }),
    smsSettings: (orgId, ctx) => get(`${org(orgId)}/settings/missed-call-sms`, undefined, ctx),
    changeSmsSettings: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/settings/missed-call-sms`, body, { idempotencyKey, ...ctx }),
    unsubscribeSms: token => post('/internal/sms/unsubscribe', { token }),
    missedCalls: (orgId, ctx, id) => get(`${org(orgId)}/missed-calls`, id ? { id } : undefined, ctx),
    previewCustomers: (orgId, body, ctx) => post(`${org(orgId)}/imports/preview`, body, ctx, 15000),
    importCustomers: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/imports/commit`, body, { idempotencyKey, ...ctx }, 20000),

    async createJobFromEnquiry(input: CreateJobFromEnquiryInput) {
      const { orgId, idempotencyKey, actorProfileId, ...body } = input
      return post(`/internal/orgs/${encodeURIComponent(orgId)}/jobs/from-enquiry`, body, { idempotencyKey, actorProfileId })
    },

    getIntakeLink: (orgId, ctx) => get(`${org(orgId)}/intake-link`, undefined, ctx),
    rotateIntakeLink: (orgId, idempotencyKey, ctx) =>
      post(`${org(orgId)}/intake-link/rotate`, {}, { idempotencyKey, ...ctx }),
    revokeIntakeLink: (orgId, idempotencyKey, ctx) =>
      post(`${org(orgId)}/intake-link/revoke`, {}, { idempotencyKey, ...ctx }),
    resolveIntakeLink: (key) => post('/internal/intake-links/resolve', { key }, undefined, 2_000),

    async startPayment(input: StartPaymentInput) {
      const { orgId, idempotencyKey, ...body } = input
      return post(`/internal/orgs/${encodeURIComponent(orgId)}/payments/start`, body, { idempotencyKey })
    },

    async sendSms(input: SendSmsInput) {
      // Never put phone/body into logs. Body is sent only on the wire.
      return post(
        `/internal/orgs/${encodeURIComponent(input.orgId)}/sms`,
        { to: input.to, body: input.body, purpose: input.purpose },
        { idempotencyKey: input.idempotencyKey },
      )
    },

    // —— Facade reads ——
    listCustomers: (orgId, query) => get(`${org(orgId)}/customers`, query),
    getCustomer: (orgId, customerId) => get(`${org(orgId)}/customers/${encodeURIComponent(customerId)}`),
    listCustomerJobs: (orgId, customerId, query) => get(`${org(orgId)}/customers/${encodeURIComponent(customerId)}/jobs`, query),
    getPaymentsSummary: (orgId, ctx) => get(`${org(orgId)}/payments/summary`, undefined, ctx),
    listInvoices: (orgId, query, ctx) => get(`${org(orgId)}/payments/invoices`, query, ctx),
    listInvoiceJobs: (orgId, query, ctx) => get(`${org(orgId)}/payments/invoice-jobs`, query, ctx),
    getInvoiceJob: (orgId, id, ctx) => get(`${org(orgId)}/payments/invoice-jobs/${encodeURIComponent(id)}`, undefined, ctx),
    getInvoice: (orgId, id, ctx) => get(`${org(orgId)}/payments/invoices/${encodeURIComponent(id)}`, undefined, ctx),
    getReports: (orgId, query, ctx) => get(`${org(orgId)}/reports`, query, ctx),
    getInsightsProfitability: (orgId, query, ctx) => get(`${org(orgId)}/insights/profitability`, query, ctx),
    getInsightsSuburbs: (orgId, query, ctx) => get(`${org(orgId)}/insights/suburbs`, query, ctx),
    getLatestDigest: (orgId, ctx) => get(`${org(orgId)}/digest/latest`, undefined, ctx),
    getOrgSettings: (orgId, ctx) => get(`${org(orgId)}/settings`, undefined, ctx),
    updateOrgSettings: (orgId, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/settings`, body, { idempotencyKey, ...ctx }, 'PATCH'),
    listOrgActivity: (orgId, query, ctx) => get(`${org(orgId)}/settings/activity`, query, ctx),
    getTeamDirectory: (orgId, ctx) => get(`${org(orgId)}/team`, undefined, ctx),
    createTeamInvite: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/team/invites`, body, { idempotencyKey, ...ctx }),
    revokeTeamInvite: (orgId, inviteId, idempotencyKey, ctx) =>
      put(`${org(orgId)}/team/invites/${encodeURIComponent(inviteId)}`, undefined, { idempotencyKey, ...ctx }, 'DELETE'),
    changeTeamJoinCode: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/team/join-code`, body, { idempotencyKey, ...ctx }),
    changeTeamMemberRole: (orgId, profileId, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/team/members/${encodeURIComponent(profileId)}/role`, body, { idempotencyKey, ...ctx }, 'PATCH'),
    removeTeamMember: (orgId, profileId, idempotencyKey, ctx) =>
      post(`${org(orgId)}/team/members/${encodeURIComponent(profileId)}/remove`, {}, { idempotencyKey, ...ctx }),
    getOverview: (orgId) => get(`${org(orgId)}/overview`),
    getSchedule: (orgId, query) => get(`${org(orgId)}/schedule`, query),
    getQuotesSummary: (orgId) => get(`${org(orgId)}/quotes/summary`),
    listQuotes: (orgId, query) => get(`${org(orgId)}/quotes`, query),
    getQuote: (orgId, id, ctx) => get(`${org(orgId)}/quotes/${encodeURIComponent(id)}`, undefined, ctx),
    getReviewsSummary: (orgId) => get(`${org(orgId)}/reviews/summary`),
    listReviews: (orgId, query) => get(`${org(orgId)}/reviews`, query),
    getPanelContext: (accountId, query) =>
      get(`/internal/accounts/${encodeURIComponent(accountId)}/panel-context`, query),

    // —— Facade writes (Idempotency-Key on every call) ——
    createCustomer: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/customers`, body, { idempotencyKey, ...ctx }),
    createJob: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/jobs`, body, { idempotencyKey, ...ctx }),
    updateCustomerNotes: (orgId, customerId, notes, idempotencyKey, ctx) =>
      put(`${org(orgId)}/customers/${encodeURIComponent(customerId)}/notes`, { notes }, { idempotencyKey, ...ctx }),
    enquiryJobs: (orgId, ids, ctx) => post(`${org(orgId)}/enquiries/jobs`, { ids }, ctx),
    scheduleJob: (orgId, jobId, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/jobs/${encodeURIComponent(jobId)}/schedule`, body, { idempotencyKey, ...ctx }, 'PATCH'),
    assignJob: (orgId, jobId, body, idempotencyKey, ctx, preview) => preview
      ? post(`${org(orgId)}/jobs/${encodeURIComponent(jobId)}/assignment/preview`, body, { idempotencyKey, ...ctx })
      : put(`${org(orgId)}/jobs/${encodeURIComponent(jobId)}/assignment`, body, { idempotencyKey, ...ctx }),
    listPriceBook: (orgId, query, ctx) => get(`${org(orgId)}/price-book`, query, ctx),
    createPriceBookItem: (orgId, item, idempotencyKey, ctx) =>
      post(`${org(orgId)}/price-book`, item, { idempotencyKey, ...ctx }),
    updatePriceBookItem: (orgId, id, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/price-book/${encodeURIComponent(id)}`, body, { idempotencyKey, ...ctx }),
    archivePriceBookItem: (orgId, id, revision, idempotencyKey, ctx) =>
      put(withQuery(`${org(orgId)}/price-book/${encodeURIComponent(id)}`, { revision }), undefined, { idempotencyKey, ...ctx }, 'DELETE'),
    createQuote: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/quotes`, body, { idempotencyKey, ...ctx }),
    updateQuote: (orgId, id, body, idempotencyKey, ctx) =>
      put(`${org(orgId)}/quotes/${encodeURIComponent(id)}`, body, { idempotencyKey, ...ctx }),
    shareQuote: (orgId, id, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/quotes/${encodeURIComponent(id)}/share`, body, { idempotencyKey, ...ctx }),
    // Up to twenty individual submissions. One attempt, below the browser's deadline.
    markQuoteSent: (orgId, id, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/quotes/${encodeURIComponent(id)}/sent`, body, { idempotencyKey, ...ctx }),
    nudgeQuotes: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/quotes/nudge`, body, { idempotencyKey, ...ctx }, 20_000),
    replyToReview: (orgId, reviewId, reply, idempotencyKey, ctx) =>
      put(`${org(orgId)}/reviews/${encodeURIComponent(reviewId)}/reply`, { reply }, { idempotencyKey, ...ctx }),
    previewInvoice: (orgId, body, ctx) =>
      post(`${org(orgId)}/payments/invoices/preview`, body, ctx),
    createInvoice: (orgId, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/payments/invoices`, body, { idempotencyKey, ...ctx }),
    issueInvoice: (orgId, id, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/payments/invoices/${encodeURIComponent(id)}/issue`, body, { idempotencyKey, ...ctx }),
    shareInvoice: (orgId, id, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/payments/invoices/${encodeURIComponent(id)}/link`, body, { idempotencyKey, ...ctx }),
    remindInvoice: (orgId, id, body, idempotencyKey, ctx) =>
      post(`${org(orgId)}/payments/invoices/${encodeURIComponent(id)}/remind`, body, { idempotencyKey, ...ctx }),

    /**
     * Forward the user's own credential to core's public POST /auth/profile.
     * The service token is deliberately not used: core switches the profile of the presented session.
     */
    async switchProfile(input: SwitchProfileInput) {
      const headers: Record<string, string> = { accept: 'application/json', 'content-type': 'application/json' }
      if (input.kind === 'bearer') headers.authorization = `Bearer ${input.credential}`
      else headers.cookie = input.credential
      const res = await fetch(`${base}/auth/profile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ profileId: input.profileId }),
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
      })
      const json = await readJson(res)
      return unwrapData(res, json, '/auth/profile')
    },
  }
}
