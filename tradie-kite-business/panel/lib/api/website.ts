import {
  createEnquiryResponseSchema,
  enquiriesListResponseSchema,
  enquiryAcceptResponseSchema,
  enquiryCloseResponseSchema,
  enquiryDetailSchema,
  enquiryQuoteResponseSchema,
  enquiryReplyResponseSchema,
  panelIntakeLinkResponseSchema,
  templatesListResponseSchema,
  trafficSummaryResponseSchema,
  type CreateEnquiryBody,
  type EnquiryAcceptBody, type EnquiryQuoteBody,
  type PanelIntakeLinkResponse,
  type TrafficSummaryResponse,
} from '@tradiemate/contracts/panel'
import { request } from '../api'

export type EnquiriesListResponse = ReturnType<typeof enquiriesListResponseSchema.parse>
export type EnquiryListItem = EnquiriesListResponse['items'][number]
export type EnquiryDetail = ReturnType<typeof enquiryDetailSchema.parse>
export type TemplatesListResponse = ReturnType<typeof templatesListResponseSchema.parse>
export type TemplateListItem = TemplatesListResponse['templates'][number]
export type { CreateEnquiryBody, EnquiryAcceptBody, PanelIntakeLinkResponse, TrafficSummaryResponse }

/** Organisation-scoped enquiries (ADR-0173). Keyset paged; independent of Website Add-on. */
export function fetchEnquiries(cursor?: string, status?: string) {
  const params = new URLSearchParams()
  if (cursor) params.set('cursor', cursor)
  if (status) params.set('status', status)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return request(`/v1/enquiries${qs}`, undefined, { schema: enquiriesListResponseSchema })
}

/** Full enquiry with the complete message, suburb/address, quote link, and photos. */
export function fetchEnquiry(id: string) {
  return request(`/v1/enquiries/${id}`, undefined, { schema: enquiryDetailSchema })
}

/** Create a manual enquiry from phone call or counter (ADR-0173). */
export function createEnquiry(body: CreateEnquiryBody, profileId: string, idempotencyKey: string) {
  return request('/v1/enquiries', {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
    body: JSON.stringify(body),
  }, { schema: createEnquiryResponseSchema, idempotencyKey })
}

/** Reply to an enquiry by SMS (ADR-0173 F04). */
export function replyEnquiry(id: string, text: string, profileId: string, idempotencyKey: string) {
  return request(`/v1/enquiries/${id}/reply`, {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
    body: JSON.stringify({ text }),
  }, { schema: enquiryReplyResponseSchema, idempotencyKey })
}

/** Accept an enquiry and create an unscheduled job in Core (with F01 customer disambiguation). */
export function acceptEnquiry(id: string, profileId: string, idempotencyKey: string, opts?: EnquiryAcceptBody) {
  return request(`/v1/enquiries/${id}/accept`, {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
    ...(opts ? { body: JSON.stringify(opts) } : {}),
  }, { schema: enquiryAcceptResponseSchema, idempotencyKey })
}

/** Create a real Core quote draft from an enquiry and mark it quoted (ADR-0173 F04). */
export function quoteEnquiry(id: string, profileId: string, idempotencyKey: string, body: EnquiryQuoteBody) {
  return request(`/v1/enquiries/${id}/quote`, {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
    body: JSON.stringify(body),
  }, { schema: enquiryQuoteResponseSchema, idempotencyKey })
}

/** Close an enquiry or mark it spam (ADR-0173 F04). */
export function closeEnquiry(
  id: string,
  reason: 'no_reply' | 'spam' | 'lost' | 'not_interested' | 'duplicate' | 'other',
  profileId: string,
) {
  return request(`/v1/enquiries/${id}/close`, {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
    body: JSON.stringify({ reason }),
  }, { schema: enquiryCloseResponseSchema })
}

/** Owner management of the organisation's TradieKite request link (ADR-0173). */
export function fetchIntakeLink() {
  return request('/v1/intake-link', undefined, { schema: panelIntakeLinkResponseSchema })
}

export function rotateIntakeLink(profileId: string, idempotencyKey: string) {
  return request('/v1/intake-link/rotate', {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
  }, { schema: panelIntakeLinkResponseSchema, idempotencyKey })
}

export function revokeIntakeLink(profileId: string, idempotencyKey: string) {
  return request('/v1/intake-link/revoke', {
    method: 'POST',
    headers: { 'X-Expected-Profile-Id': profileId },
  }, { schema: panelIntakeLinkResponseSchema, idempotencyKey })
}

/** Site traffic with a per-day visit series for the chart (ADR-0042 B3). */
export function fetchTraffic(range: '7d' | '30d' | '12m') {
  return request(`/v1/traffic?range=${encodeURIComponent(range)}`, undefined, { schema: trafficSummaryResponseSchema })
}

/** Template store: the templates the API actually has, with price and description (ADR-0042 B3). */
export function fetchTemplates() {
  return request('/v1/templates', undefined, { schema: templatesListResponseSchema })
}
