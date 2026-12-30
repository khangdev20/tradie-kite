import { z } from 'zod'
import {
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  okResponseSchema,
  panelCustomerCreatedSchema,
  panelJobCreatedSchema,
  paymentsSummarySchema,
  remindInvoiceResponseSchema,
  type PanelCustomerCreateBody,
  type PanelJobCreateBody,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

const cursorPage = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() })

export const customersPageSchema = cursorPage(customerSummarySchema)
export const invoicesPageSchema = cursorPage(invoiceListItemSchema)
export const customerJobsPageSchema = cursorPage(customerJobSchema)
export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type CustomerDetail = z.infer<typeof customerDetailSchema>
export type CustomerJob = z.infer<typeof customerJobSchema>
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>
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

export function fetchPaymentsSummary() {
  return request('/v1/payments/summary', undefined, { schema: paymentsSummarySchema })
}

export function fetchInvoices(cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/payments/invoices${qs}`, undefined, { schema: invoicesPageSchema })
}

export function saveCustomerNotes(id: string, notes: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/customers/${id}/notes`, {
    method: 'PUT', body: JSON.stringify({ notes }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}

export function remindInvoice(id: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/payments/invoices/${id}/remind`, {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: remindInvoiceResponseSchema, idempotencyKey })
}
// —— Wave 2/3 reads ——
import {
  overviewResponseSchema,
  quotesSummarySchema,
  quoteListItemSchema,
  reportsSummarySchema,
  reviewsSummarySchema,
  reviewListItemSchema,
  scheduleResponseSchema,
  nudgeQuotesResponseSchema,
  replyToReviewBodySchema,
  assignJobBodySchema,
} from '@tradiemate/contracts/panel'

export const quotesPageSchema = cursorPage(quoteListItemSchema)
export const reviewsPageSchema = cursorPage(reviewListItemSchema)
export type OverviewResponse = z.infer<typeof overviewResponseSchema>
/** Core part of `/v1/overview`; `money` is null for managers (ADR-0042 D11). */
export type Overview = OverviewResponse['core']
export type ReportsSummary = z.infer<typeof reportsSummarySchema>
export type QuotesSummary = z.infer<typeof quotesSummarySchema>
export type QuoteListItem = z.infer<typeof quoteListItemSchema>
export type ReviewsSummary = z.infer<typeof reviewsSummarySchema>
export type ReviewListItem = z.infer<typeof reviewListItemSchema>
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>

export function fetchOverview(profileId: string) {
  return request('/v1/overview', forProfile(profileId), { schema: overviewResponseSchema })
}
export function fetchReports(period: string) {
  return request(`/v1/reports?period=${encodeURIComponent(period)}`, undefined, { schema: reportsSummarySchema })
}
export function fetchQuotesSummary() {
  return request('/v1/quotes/summary', undefined, { schema: quotesSummarySchema })
}
export function fetchQuotes(cursor?: string) {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return request(`/v1/quotes${qs}`, undefined, { schema: quotesPageSchema })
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
export function nudgeQuotes(expectedProfileId: string, idempotencyKey: string) {
  return request('/v1/quotes/nudge', {
    method: 'POST', headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: nudgeQuotesResponseSchema, idempotencyKey })
}
export function replyToReview(id: string, reply: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/reviews/${id}/reply`, {
    method: 'PUT', body: JSON.stringify({ reply }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}
/** Assigns the job to `profileId` on `day` (YYYY-MM-DD, business timezone). Both are required (ADR-0042 D2). */
export function assignJob(jobId: string, profileId: string, day: string, expectedProfileId: string, idempotencyKey: string) {
  return request(`/v1/jobs/${jobId}/assignment`, {
    method: 'PUT', body: JSON.stringify({ profileId, day }), headers: { 'X-Expected-Profile-Id': expectedProfileId },
  }, { schema: okResponseSchema, idempotencyKey })
}
export { replyToReviewBodySchema, assignJobBodySchema }
