import { z } from 'zod'
import {
  priceBookPageSchema, priceBookSavedSchema, type PriceBookItem, type PriceBookUpdate,
  insightsProfitabilitySchema, insightsSuburbsSchema, mondayDigestSchema,
  type InsightsPeriod, type InsightsProfitability, type InsightsSuburbs, type MondayDigest,
  orgSettingsSchema, activityLogPageSchema,
  type InvoiceDueDays, type OrgSettings, type OrgSettingsUpdate, type ActivityLogEntry, type ActivityLogPage,
  teamDirectorySchema, teamInviteItemSchema, teamJoinCodeResultSchema, teamRemoveResultSchema,
  type TeamAssignableRole, type TeamMember, type TeamInviteItem, type TeamDirectory,
  type TeamCreateInviteBody, type TeamJoinCodeActionBody, type TeamJoinCodeResult, type TeamRemoveResult,
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  okResponseSchema,
  panelCustomerCreatedSchema,
  panelInvoiceDetailSchema,
  panelInvoiceJobDetailSchema,
  panelInvoiceJobSchema,
  panelInvoiceLinkSchema,
  panelInvoicePreviewSchema,
  panelInvoiceSavedSchema,
  panelJobCreatedSchema,
  paymentsSummarySchema,
  remindInvoiceResponseSchema,
  type PanelCustomerCreateBody,
  type PanelInvoiceAction,
  type PanelInvoiceCreateBody,
  type PanelInvoicePreviewBody,
  type PanelJobCreateBody, type ScheduleJobBody,
} from '@tradiemate/contracts/panel'
import { PanelApiError, request } from '../api'

const cursorPage = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() })

export const customersPageSchema = cursorPage(customerSummarySchema)
export const invoicesPageSchema = cursorPage(invoiceListItemSchema)
const invoiceJobsPageSchema = cursorPage(panelInvoiceJobSchema)
export const customerJobsPageSchema = cursorPage(customerJobSchema)
export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type CustomerDetail = z.infer<typeof customerDetailSchema>
export type CustomerJob = z.infer<typeof customerJobSchema>
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>
export type InvoiceActionInput = PanelInvoiceAction & { id: string; idempotencyKey: string }
export type CreateInvoiceInput = { body: PanelInvoiceCreateBody; idempotencyKey: string }
export type PaymentsSummary = z.infer<typeof paymentsSummarySchema>

const forProfile = (id: string) => ({ headers: { 'X-Expected-Profile-Id': id } })

/** Both search and the owing filter apply before pagination. */
export function fetchCustomers(profileId: string, cursor?: string, owing?: boolean, q?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (owing) params.set('owing', 'true')
  if (q) params.set('q', q)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/customers${qs}`, forProfile(profileId), { schema: customersPageSchema })
}

/** Customer history: jobs and invoices (ADR-0042 B1). Business nulls invoice amounts for managers. */
export function fetchCustomerJobs(profileId: string, id: string, cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/customers/${encodeURIComponent(id)}/jobs${qs}`, forProfile(profileId), { schema: customerJobsPageSchema })
}

export function fetchCustomer(profileId: string, id: string) {
  return request(`/v1/customers/${encodeURIComponent(id)}`, forProfile(profileId), { schema: customerDetailSchema })
}

export function createCustomer(body: PanelCustomerCreateBody, profileId: string, idempotencyKey: string) {
  return request('/v1/customers', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: panelCustomerCreatedSchema, idempotencyKey })
}

export function createJob(body: PanelJobCreateBody, profileId: string, idempotencyKey: string) {
  return request('/v1/jobs', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: panelJobCreatedSchema, idempotencyKey })
}

export function fetchPaymentsSummary(profileId: string) {
  return request('/v1/payments/summary', forProfile(profileId), { schema: paymentsSummarySchema })
}

export function fetchInvoices(profileId: string, cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/payments/invoices${qs}`, forProfile(profileId), { schema: invoicesPageSchema })
}

export function fetchInvoiceJobs(profileId: string, cursor?: string, q?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (q) params.set('q', q)
  return request(`/v1/payments/invoice-jobs${params.size ? `?${params}` : ''}`, forProfile(profileId), { schema: invoiceJobsPageSchema })
}

export function fetchInvoiceJob(profileId: string, id: string) {
  return request(`/v1/payments/invoice-jobs/${encodeURIComponent(id)}`, forProfile(profileId), { schema: panelInvoiceJobDetailSchema })
}

export function previewInvoice(profileId: string, body: PanelInvoicePreviewBody) {
  return request('/v1/payments/invoices/preview', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: panelInvoicePreviewSchema })
}

export function createInvoice(profileId: string, { body, idempotencyKey }: CreateInvoiceInput) {
  return request('/v1/payments/invoices', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: panelInvoiceSavedSchema, idempotencyKey })
}

export function fetchInvoice(profileId: string, id: string) {
  return request(`/v1/payments/invoices/${encodeURIComponent(id)}`, forProfile(profileId), { schema: panelInvoiceDetailSchema })
}

function invoiceAction<T>(profileId: string, { id, idempotencyKey, expectedOutstandingCents }: InvoiceActionInput,
  action: 'issue' | 'link' | 'remind', schema: z.ZodType<T>) {
  return request(`/v1/payments/invoices/${encodeURIComponent(id)}/${action}`, {
    method: 'POST', body: JSON.stringify({ expectedOutstandingCents }), redirect: 'error', ...forProfile(profileId),
  }, { schema, idempotencyKey })
}

export function issueInvoice(profileId: string, input: InvoiceActionInput) {
  return invoiceAction(profileId, input, 'issue', panelInvoiceSavedSchema)
}
export function shareInvoice(profileId: string, input: InvoiceActionInput) {
  return invoiceAction(profileId, input, 'link', panelInvoiceLinkSchema)
}
export function remindInvoice(profileId: string, input: InvoiceActionInput) {
  return invoiceAction(profileId, input, 'remind', remindInvoiceResponseSchema)
}

export function saveCustomerNotes(id: string, notes: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/customers/${id}/notes`, {
    method: 'PUT', body: JSON.stringify({ notes }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}

// —— Wave 2/3 reads ——
import {
  overviewResponseSchema,
  panelQuoteDetailSchema,
  panelQuoteSavedSchema,
  panelQuoteLinkSchema, panelQuoteSentSchema,
  type PanelQuoteDraft,
  type PanelQuoteDetail,
  type PanelQuoteLink,
  quotesSummarySchema,
  quoteListItemSchema,
  reportsSummarySchema,
  reviewsSummarySchema,
  reviewListItemSchema,
  scheduleResponseSchema,
  nudgeQuotesResponseSchema,
  replyToReviewBodySchema,
  assignJobBodySchema, assignmentResultSchema, type AssignJobBody,
} from '@tradiemate/contracts/panel'

export const quotesPageSchema = cursorPage(quoteListItemSchema)
export const reviewsPageSchema = cursorPage(reviewListItemSchema)
export type OverviewResponse = z.infer<typeof overviewResponseSchema>
/** Core part of `/v1/overview`; `money` is null for managers (ADR-0042 D11). */
export type Overview = OverviewResponse['core']
export type ReportsSummary = z.infer<typeof reportsSummarySchema>
export type { InsightsPeriod, InsightsProfitability, InsightsSuburbs, MondayDigest }
export type QuotesSummary = z.infer<typeof quotesSummarySchema>
export type QuoteListItem = z.infer<typeof quoteListItemSchema>
export type { PanelQuoteDraft, PanelQuoteDetail, PanelQuoteLink }
export type SaveQuoteInput = { draft: PanelQuoteDraft; idempotencyKey: string; id?: string; updatedAt?: string }
export type ShareQuoteInput = { id: string; updatedAt: string; idempotencyKey: string }
export type ReviewsSummary = z.infer<typeof reviewsSummarySchema>
export type ReviewListItem = z.infer<typeof reviewListItemSchema>
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>

export function fetchOverview(profileId: string) {
  return request('/v1/overview', forProfile(profileId), { schema: overviewResponseSchema })
}
export function fetchReports(profileId: string, period: string) {
  return request(`/v1/reports?period=${encodeURIComponent(period)}`, forProfile(profileId), { schema: reportsSummarySchema })
}
export function fetchInsightsProfitability(profileId: string, period: InsightsPeriod) {
  return request(`/v1/insights/profitability?period=${encodeURIComponent(period)}`, forProfile(profileId), {
    schema: insightsProfitabilitySchema,
  })
}
export function fetchInsightsSuburbs(profileId: string, period: InsightsPeriod) {
  return request(`/v1/insights/suburbs?period=${encodeURIComponent(period)}`, forProfile(profileId), {
    schema: insightsSuburbsSchema,
  })
}
export function fetchLatestDigest(profileId: string) {
  return request('/v1/digest/latest', forProfile(profileId), {
    schema: mondayDigestSchema,
  })
}
export function fetchOrgSettings(profileId: string) {
  return request('/v1/settings', forProfile(profileId), {
    schema: orgSettingsSchema,
  })
}
export function updateOrgSettings(profileId: string, body: OrgSettingsUpdate, idempotencyKey: string) {
  return request('/v1/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
    ...forProfile(profileId),
  }, { schema: orgSettingsSchema, idempotencyKey })
}
export function fetchOrgActivity(profileId: string, cursor?: string, limit = 25) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  params.set('limit', String(limit))
  return request(`/v1/settings/activity?${params}`, forProfile(profileId), {
    schema: activityLogPageSchema,
  })
}
export function fetchTeamDirectory(profileId: string) {
  return request('/v1/team', forProfile(profileId), { schema: teamDirectorySchema })
}
export function createTeamInvite(profileId: string, body: TeamCreateInviteBody, idempotencyKey: string) {
  return request('/v1/team/invites', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: teamInviteItemSchema, idempotencyKey })
}
export function revokeTeamInvite(profileId: string, inviteId: string, idempotencyKey: string) {
  return request(`/v1/team/invites/${encodeURIComponent(inviteId)}`, {
    method: 'DELETE', ...forProfile(profileId),
  }, { schema: okResponseSchema, idempotencyKey })
}
export function changeTeamJoinCode(profileId: string, body: TeamJoinCodeActionBody, idempotencyKey: string) {
  return request('/v1/team/join-code', {
    method: 'POST', body: JSON.stringify(body), ...forProfile(profileId),
  }, { schema: teamJoinCodeResultSchema, idempotencyKey })
}
export function changeTeamMemberRole(profileId: string, memberProfileId: string, role: TeamAssignableRole, idempotencyKey: string) {
  return request(`/v1/team/members/${encodeURIComponent(memberProfileId)}/role`, {
    method: 'PATCH', body: JSON.stringify({ role }), ...forProfile(profileId),
  }, { schema: okResponseSchema, idempotencyKey })
}
export function removeTeamMember(profileId: string, memberProfileId: string, idempotencyKey: string) {
  return request(`/v1/team/members/${encodeURIComponent(memberProfileId)}/remove`, {
    method: 'POST', body: '{}', ...forProfile(profileId),
  }, { schema: teamRemoveResultSchema, idempotencyKey })
}
export type {
  InvoiceDueDays, OrgSettings, OrgSettingsUpdate, ActivityLogEntry, ActivityLogPage,
  TeamAssignableRole, TeamMember, TeamInviteItem, TeamDirectory,
  TeamCreateInviteBody, TeamJoinCodeActionBody, TeamJoinCodeResult, TeamRemoveResult,
}
export function fetchPriceBook(profileId: string, q: string, cursor?: string) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (cursor) params.set('cursor', cursor)
  return request(`/v1/price-book${params.size ? `?${params}` : ''}`, forProfile(profileId), { schema: priceBookPageSchema })
}

export type PriceBookChange =
  | { method: 'POST'; body: PriceBookItem }
  | { method: 'PUT'; id: string; body: PriceBookUpdate }
  | { method: 'DELETE'; id: string; revision: string }

export function changePriceBook(profileId: string, change: PriceBookChange, idempotencyKey: string) {
  const path = change.method === 'POST' ? '' : '/' + encodeURIComponent(change.id)
  const query = change.method === 'DELETE' ? '?revision=' + encodeURIComponent(change.revision) : ''
  return request('/v1/price-book' + path + query, {
    method: change.method, ...forProfile(profileId),
    body: change.method === 'DELETE' ? undefined : JSON.stringify(change.body),
  }, { schema: priceBookSavedSchema, idempotencyKey })
}

export function fetchQuotesSummary(profileId: string) {
  return request('/v1/quotes/summary', forProfile(profileId), { schema: quotesSummarySchema })
}
export function fetchQuotes(profileId: string, cursor?: string, state?: 'draft') {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (state) params.set('state', state)
  return request(`/v1/quotes${params.size ? `?${params}` : ''}`, forProfile(profileId), { schema: quotesPageSchema })
}
export function fetchQuote(profileId: string, id: string) {
  return request(`/v1/quotes/${encodeURIComponent(id)}`, forProfile(profileId), { schema: panelQuoteDetailSchema })
}
export function saveQuote(profileId: string, { id, updatedAt, draft, idempotencyKey }: SaveQuoteInput) {
  if (id !== undefined || updatedAt !== undefined) {
    if (!id || !updatedAt) throw new PanelApiError('Reopen the draft before saving.', 409, 'CONFLICT')
    return request(`/v1/quotes/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify({ updatedAt, draft }), ...forProfile(profileId),
    }, { schema: panelQuoteSavedSchema, idempotencyKey })
  }
  return request('/v1/quotes', {
    method: 'POST', body: JSON.stringify(draft), ...forProfile(profileId),
  }, { schema: panelQuoteSavedSchema, idempotencyKey })
}
export function shareQuote(profileId: string, { id, updatedAt, idempotencyKey }: ShareQuoteInput) {
  return request(`/v1/quotes/${encodeURIComponent(id)}/share`, {
    method: 'POST', body: JSON.stringify({ updatedAt }), redirect: 'error', ...forProfile(profileId),
  }, { schema: panelQuoteLinkSchema, idempotencyKey })
}
export function markQuoteSent(profileId: string, { id, updatedAt, idempotencyKey, autoNudgeEnabled }: ShareQuoteInput & { autoNudgeEnabled?: boolean }) {
  return request(`/v1/quotes/${encodeURIComponent(id)}/sent`, {
    method: 'POST', body: JSON.stringify({ updatedAt, autoNudgeEnabled }), ...forProfile(profileId),
  }, { schema: panelQuoteSentSchema, idempotencyKey })
}
export function fetchReviewsSummary(profileId: string) {
  return request('/v1/reviews/summary', forProfile(profileId), { schema: reviewsSummarySchema })
}
export function fetchReviews(activeProfileId: string, cursor?: string, profileId?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (profileId) params.set('profileId', profileId)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/reviews${qs}`, forProfile(activeProfileId), { schema: reviewsPageSchema })
}
export function fetchSchedule(profileId: string, from: string, to: string) {
  return request(`/v1/schedule?from=${from}&to=${to}`, forProfile(profileId), { schema: scheduleResponseSchema })
}

// —— Facade writes ——
export function nudgeQuotes(expectedProfileId: string, nudgeRevision: string, quoteIds: string[], idempotencyKey: string) {
  return request('/v1/quotes/nudge', {
    method: 'POST', body: JSON.stringify({ nudgeRevision, quoteIds }), ...forProfile(expectedProfileId),
  }, { schema: nudgeQuotesResponseSchema, idempotencyKey, timeoutMs: 30_000 })
}
export function replyToReview(id: string, reply: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/reviews/${id}/reply`, {
    method: 'PUT', body: JSON.stringify({ reply }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}
/** First appointment on an existing waiting job (ADR-0173). */
export function scheduleJob(jobId: string, body: ScheduleJobBody, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/jobs/${jobId}/schedule`, {
    method: 'PATCH', body: JSON.stringify(body), ...forProfile(expectedProfileId),
  }, { schema: okResponseSchema, idempotencyKey })
}
export function assignJob(jobId: string, body: AssignJobBody, expectedProfileId: string, idempotencyKey: string, preview = false) {
  return request(`/v1/jobs/${jobId}/assignment${preview ? '/preview' : ''}`, {
    method: preview ? 'POST' : 'PUT', body: JSON.stringify(body), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: assignmentResultSchema, idempotencyKey })
}
export { replyToReviewBodySchema, assignJobBodySchema }
