/**
 * OpenAPI 3 document for Business Panel Native routes (generated from the zod contracts in panel-api.ts).
 * Served by tradie-kite-business/panel at /docs.
 */
import type { ZodTypeAny } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import {
  apiErrorSchema,
  assetsListResponseSchema,
  completeAssetBodySchema,
  createAssetBodySchema,
  createAssetResponseSchema,
  createDomainBodySchema,
  createEnquiryBodySchema,
  createEnquiryResponseSchema,
  createSiteBodySchema,
  createSiteResponseSchema,
  domainSchema,
  domainsListResponseSchema,
  enquiriesListResponseSchema,
  enquiryAcceptBodySchema,
  enquiryAcceptResponseSchema,
  enquiryCloseBodySchema,
  enquiryCloseResponseSchema,
  enquiryDetailSchema,
  enquiryQuoteResponseSchema,
  enquiryReplyBodySchema,
  enquiryReplyResponseSchema,
  meResponseSchema,
  panelIntakeLinkResponseSchema,
  publicEnquiryBodySchema,
  publicEnquiryResponseSchema,
  publicPanelEnquiryBodySchema,
  publicPanelEnquiryResponseSchema,
  publicPanelIntakeInfoResponseSchema,
  publicTrackBodySchema,
  publicTrackResponseSchema,
  publishSiteResponseSchema,
  saveDraftResponseSchema,
  siteDetailSchema,
  siteVersionsResponseSchema,
  switchTemplateBodySchema,
  switchTemplateResponseSchema,
  trafficBreakdownResponseSchema,
  trafficSummaryResponseSchema,
  templatesListResponseSchema,
  overviewResponseSchema,
  rollbackSiteBodySchema,
  switchProfileBodySchema,
  switchProfileResponseSchema,
  templateCheckoutResponseSchema,
} from './panel-api'
import {
  scheduleJobBodySchema,
  assignJobBodySchema, assignmentResultSchema, assignmentPreviewBodySchema,
  cursorPageSchema,
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  nudgeQuotesBodySchema,
  nudgeQuotesResponseSchema,
  okResponseSchema,
  panelCustomerCreateBodySchema,
  panelCustomerCreatedSchema,
  repeatActionSchema, repeatBoardSchema, repeatResultSchema, receivablesSchema,
  complianceListSchema, complianceWriteSchema, complianceResultSchema, reviewSettingsSchema, reviewSettingsWriteSchema,
  smsSettingsSchema, smsSettingsWriteSchema, smsUnsubscribeSchema, smsStoppedSchema,
  enquiryQuoteBodySchema, missedCallsSchema, importPreviewBodySchema, importPreviewSchema, importCommitBodySchema, importResultSchema,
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
  quoteStateSchema,
  quotesSummarySchema,
  remindInvoiceBodySchema,
  remindInvoiceResponseSchema,
  replyToReviewBodySchema,
  reportsSummarySchema,
  reviewListItemSchema,
  reviewsSummarySchema,
  scheduleResponseSchema,
  updateCustomerNotesBodySchema,
} from './core-internal'

type JsonSchema = Record<string, unknown>

/** Convert a zod contract to an OpenAPI 3.0 schema object (no $ref indirection, no $schema key). */
function toSchema(schema: ZodTypeAny): JsonSchema {
  // The generic zodToJsonSchema<Target> signature recurses too deeply for ZodTypeAny; the output is plain JSON.
  const convert = zodToJsonSchema as unknown as (s: ZodTypeAny, o: { target: string; $refStrategy: string }) => JsonSchema
  const { $schema: _ignored, ...rest } = convert(schema, { target: 'openApi3', $refStrategy: 'none' })
  return rest
}

function ref(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` }
}

const schemas: Record<string, JsonSchema> = {
  ApiError: toSchema(apiErrorSchema),
  MeResponse: toSchema(meResponseSchema),
  SiteDetail: toSchema(siteDetailSchema),
  CreateSiteBody: toSchema(createSiteBodySchema),
  CreateSiteResponse: toSchema(createSiteResponseSchema),
  SaveDraftResponse: toSchema(saveDraftResponseSchema),
  SwitchTemplateBody: toSchema(switchTemplateBodySchema),
  SwitchTemplateResponse: toSchema(switchTemplateResponseSchema),
  PublishSiteResponse: toSchema(publishSiteResponseSchema),
  SiteVersionsResponse: toSchema(siteVersionsResponseSchema),
  CreateAssetBody: toSchema(createAssetBodySchema),
  CreateAssetResponse: toSchema(createAssetResponseSchema),
  CompleteAssetBody: toSchema(completeAssetBodySchema),
  AssetsListResponse: toSchema(assetsListResponseSchema),
  Domain: toSchema(domainSchema),
  DomainsListResponse: toSchema(domainsListResponseSchema),
  CreateDomainBody: toSchema(createDomainBodySchema),
  EnquiriesListResponse: toSchema(enquiriesListResponseSchema),
  EnquiryDetail: toSchema(enquiryDetailSchema),
  CreateEnquiryBody: toSchema(createEnquiryBodySchema),
  CreateEnquiryResponse: toSchema(createEnquiryResponseSchema),
  EnquiryAcceptBody: toSchema(enquiryAcceptBodySchema),
  EnquiryReplyBody: toSchema(enquiryReplyBodySchema),
  EnquiryReplyResponse: toSchema(enquiryReplyResponseSchema),
  EnquiryCloseBody: toSchema(enquiryCloseBodySchema),
  EnquiryCloseResponse: toSchema(enquiryCloseResponseSchema),
  EnquiryAcceptResponse: toSchema(enquiryAcceptResponseSchema),
  Receivables: toSchema(receivablesSchema),
  RepeatBoard: toSchema(repeatBoardSchema),
  RepeatAction: toSchema(repeatActionSchema),
  RepeatResult: toSchema(repeatResultSchema),
  ComplianceList: toSchema(complianceListSchema),
  ComplianceWrite: toSchema(complianceWriteSchema),
  ComplianceResult: toSchema(complianceResultSchema),
  ReviewSettings: toSchema(reviewSettingsSchema),
  ReviewSettingsWrite: toSchema(reviewSettingsWriteSchema),
  SmsSettings: toSchema(smsSettingsSchema),
  SmsSettingsWrite: toSchema(smsSettingsWriteSchema),
  SmsUnsubscribe: toSchema(smsUnsubscribeSchema),
  SmsStopped: toSchema(smsStoppedSchema),
  MissedCalls: toSchema(missedCallsSchema),
  CallEnquiry: toSchema(panelCustomerCreatedSchema),
  ImportPreviewBody: toSchema(importPreviewBodySchema),
  ImportPreview: toSchema(importPreviewSchema),
  ImportCommitBody: toSchema(importCommitBodySchema),
  ImportResult: toSchema(importResultSchema),
  EnquiryQuoteBody: toSchema(enquiryQuoteBodySchema),
  EnquiryQuoteResponse: toSchema(enquiryQuoteResponseSchema),
  PanelIntakeLinkResponse: toSchema(panelIntakeLinkResponseSchema),
  PublicPanelIntakeInfoResponse: toSchema(publicPanelIntakeInfoResponseSchema),
  PublicPanelEnquiryBody: toSchema(publicPanelEnquiryBodySchema),
  PublicPanelEnquiryResponse: toSchema(publicPanelEnquiryResponseSchema),
  TrafficSummaryResponse: toSchema(trafficSummaryResponseSchema),
  TemplatesListResponse: toSchema(templatesListResponseSchema),
  TrafficBreakdownResponse: toSchema(trafficBreakdownResponseSchema),
  PublicEnquiryBody: toSchema(publicEnquiryBodySchema),
  PublicEnquiryResponse: toSchema(publicEnquiryResponseSchema),
  PublicTrackBody: toSchema(publicTrackBodySchema),
  PublicTrackResponse: toSchema(publicTrackResponseSchema),
  RollbackSiteBody: toSchema(rollbackSiteBodySchema),
  SwitchProfileBody: toSchema(switchProfileBodySchema),
  SwitchProfileResponse: toSchema(switchProfileResponseSchema),
  TemplateCheckoutResponse: toSchema(templateCheckoutResponseSchema),
  OverviewResponse: toSchema(overviewResponseSchema),
  CustomersPage: toSchema(cursorPageSchema(customerSummarySchema)),
  CustomerDetail: toSchema(customerDetailSchema),
  CreateCustomerBody: toSchema(panelCustomerCreateBodySchema),
  CustomerCreated: toSchema(panelCustomerCreatedSchema),
  CreateJobBody: {
    ...toSchema(panelJobCreateBodySchema),
    description: 'Use the active business time zone. Choose customerId or enter both customerName and customerPhone.',
    oneOf: [
      { required: ['customerId'], not: { anyOf: [{ required: ['customerName'] }, { required: ['customerPhone'] }] } },
      { required: ['customerName', 'customerPhone'], not: { required: ['customerId'] } },
    ],
  },
  JobCreated: toSchema(panelJobCreatedSchema),
  CustomerJobsPage: toSchema(cursorPageSchema(customerJobSchema)),
  UpdateCustomerNotesBody: toSchema(updateCustomerNotesBodySchema),
  PaymentsSummary: toSchema(paymentsSummarySchema),
  InvoicesPage: toSchema(cursorPageSchema(invoiceListItemSchema)),
  InvoiceJobsPage: toSchema(cursorPageSchema(panelInvoiceJobSchema)),
  InvoiceJobDetail: toSchema(panelInvoiceJobDetailSchema),
  InvoicePreviewBody: toSchema(panelInvoicePreviewBodySchema),
  InvoicePreview: toSchema(panelInvoicePreviewSchema),
  InvoiceCreateBody: toSchema(panelInvoiceCreateBodySchema),
  InvoiceSaved: toSchema(panelInvoiceSavedSchema),
  InvoiceDetail: toSchema(panelInvoiceDetailSchema),
  InvoiceAction: toSchema(panelInvoiceActionSchema),
  InvoiceLink: toSchema(panelInvoiceLinkSchema),
  RemindInvoiceBody: toSchema(remindInvoiceBodySchema),
  RemindInvoiceResponse: toSchema(remindInvoiceResponseSchema),
  ReportsSummary: toSchema(reportsSummarySchema),
  QuotesSummary: toSchema(quotesSummarySchema),
  QuotesPage: toSchema(cursorPageSchema(quoteListItemSchema)),
  QuoteDetail: toSchema(panelQuoteDetailSchema),
  PriceBookPage: toSchema(priceBookPageSchema),
  PriceBookItem: toSchema(priceBookItemSchema),
  PriceBookUpdate: toSchema(priceBookUpdateSchema),
  PriceBookSaved: toSchema(priceBookSavedSchema),
  QuoteDraft: toSchema(panelQuoteDraftSchema),
  QuoteSaved: toSchema(panelQuoteSavedSchema),
  QuoteUpdate: toSchema(panelQuoteUpdateSchema),
  QuoteShare: toSchema(panelQuoteShareSchema),
  QuoteSend: toSchema(panelQuoteSendSchema),
  QuoteSent: toSchema(panelQuoteSentSchema),
  QuoteLink: toSchema(panelQuoteLinkSchema),
  NudgeQuotesBody: toSchema(nudgeQuotesBodySchema),
  NudgeQuotesResponse: toSchema(nudgeQuotesResponseSchema),
  ReviewsSummary: toSchema(reviewsSummarySchema),
  ReviewsPage: toSchema(cursorPageSchema(reviewListItemSchema)),
  ReplyToReviewBody: toSchema(replyToReviewBodySchema),
  ScheduleResponse: toSchema(scheduleResponseSchema),
  ScheduleJobBody: toSchema(scheduleJobBodySchema),
  AssignmentPreviewBody: toSchema(assignmentPreviewBodySchema),
  AssignmentResult: toSchema(assignmentResultSchema),
  AssignJobBody: toSchema(assignJobBodySchema),
  Ok: toSchema(okResponseSchema),
}

function op(
  summary: string,
  opts: {
    tag: string
    security?: boolean
    body?: string
    response: string
    status?: '200' | '201' | '202'
    intent?: boolean
    expectedProfile?: boolean
    params?: Record<string, JsonSchema>
    query?: Record<string, JsonSchema>
    requiredQuery?: Record<string, JsonSchema>
  },
) {
  const operation: Record<string, unknown> = {
    summary,
    tags: [opts.tag],
    responses: {
      [opts.status ?? '200']: { description: 'OK', content: { 'application/json': { schema: ref(opts.response) } } },
      '401': { description: 'Unauthorized', content: { 'application/json': { schema: ref('ApiError') } } },
      '403': { description: 'Forbidden', content: { 'application/json': { schema: ref('ApiError') } } },
      '404': { description: 'Not found', content: { 'application/json': { schema: ref('ApiError') } } },
      ...((opts.intent || opts.expectedProfile) && { '409': { description: 'Profile, data or request key conflict', content: { 'application/json': { schema: ref('ApiError') } } } }),
      '422': { description: 'Validation', content: { 'application/json': { schema: ref('ApiError') } } },
    },
  }
  if (opts.security !== false) {
    operation.security = [{ cookieAuth: [] }, { bearerAuth: [] }]
  }
  if (opts.body) {
    operation.requestBody = {
      required: true,
      content: { 'application/json': { schema: ref(opts.body) } },
    }
  }
  const parameters: unknown[] = []
  if (opts.intent || opts.expectedProfile) {
    parameters.push({ name: 'X-Expected-Profile-Id', in: 'header', required: true, schema: idParam })
  }
  if (opts.intent) {
    parameters.push({ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 1, maxLength: 128 } })
  }
  if (opts.params) {
    for (const [name, schema] of Object.entries(opts.params)) {
      parameters.push({ name, in: 'path', required: true, schema })
    }
  }
  if (opts.requiredQuery) {
    for (const [name, schema] of Object.entries(opts.requiredQuery)) {
      parameters.push({ name, in: 'query', required: true, schema })
    }
  }
  if (opts.query) {
    for (const [name, schema] of Object.entries(opts.query)) {
      parameters.push({ name, in: 'query', required: false, schema })
    }
  }
  if (parameters.length) operation.parameters = parameters
  return operation
}

const idParam = { type: 'string', format: 'uuid' }
const cursorQuery = {
  cursor: { type: 'string', format: 'uuid' },
  limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
}

export const panelOpenApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'TradieKite Business Panel API',
    version: '0.3.0',
    description:
      'Native and Facade Panel routes (ADR-0035 / ADR-0036). Schemas are generated from the zod contracts in @tradiemate/contracts (panel-api.ts, core-internal.ts).',
  },
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'better-auth.session_token' },
      bearerAuth: { type: 'http', scheme: 'bearer' },
    },
    schemas,
  },
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        tags: ['System'],
        security: [],
        responses: { '200': { description: 'OK' }, '503': { description: 'Unavailable' } },
      },
    },
    '/v1/me': {
      get: op('Current session', { tag: 'Session', response: 'MeResponse' }),
    },
    '/v1/sites': {
      get: op('List sites', { tag: 'Sites', response: 'CreateSiteResponse' }),
      post: op('Create site', { tag: 'Sites', body: 'CreateSiteBody', response: 'CreateSiteResponse' }),
    },
    '/v1/sites/{id}': {
      get: op('Site detail', {
        tag: 'Sites',
        response: 'SiteDetail',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/draft': {
      put: op('Save draft', {
        tag: 'Sites',
        response: 'SaveDraftResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/template': {
      put: op('Switch template', {
        tag: 'Sites',
        body: 'SwitchTemplateBody',
        response: 'SwitchTemplateResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/publish': {
      post: op('Publish site', {
        tag: 'Sites',
        response: 'PublishSiteResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/versions': {
      get: op('List versions / build status', {
        tag: 'Sites',
        response: 'SiteVersionsResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/assets': {
      get: op('List assets', {
        tag: 'Assets',
        response: 'AssetsListResponse',
        params: { id: idParam },
      }),
      post: op('Start asset upload', {
        tag: 'Assets',
        body: 'CreateAssetBody',
        response: 'CreateAssetResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/assets/{assetId}/complete': {
      post: op('Complete asset upload', {
        tag: 'Assets',
        body: 'CompleteAssetBody',
        response: 'CreateAssetResponse',
        params: { id: idParam, assetId: idParam },
      }),
    },
    '/v1/sites/{id}/assets/{assetId}': {
      delete: op('Soft-delete asset', {
        tag: 'Assets',
        response: 'SaveDraftResponse',
        params: { id: idParam, assetId: idParam },
      }),
    },
    '/v1/sites/{id}/domains': {
      get: op('List domains', {
        tag: 'Domains',
        response: 'DomainsListResponse',
        params: { id: idParam },
      }),
      post: op('Connect domain', {
        tag: 'Domains',
        body: 'CreateDomainBody',
        response: 'Domain',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}/verify': {
      post: op('Verify domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}/primary': {
      put: op('Set primary domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}': {
      delete: op('Remove domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/imports/preview': {
      post: op('Preview customer CSV', { tag: 'Customers', expectedProfile: true, body: 'ImportPreviewBody', response: 'ImportPreview' }),
    },
    '/v1/imports/commit': {
      post: op('Import selected customers', { tag: 'Customers', intent: true, body: 'ImportCommitBody', response: 'ImportResult' }),
    },
    '/v1/settings/missed-call-sms': {
      get: op('Read missed-call text-back settings', { tag: 'Enquiries', expectedProfile: true, response: 'SmsSettings' }),
      post: op('Set missed-call text-back (owner)', { tag: 'Enquiries', intent: true, body: 'SmsSettingsWrite', response: 'SmsSettings' }),
    },
    '/public/panel/sms/unsubscribe': {
      post: op('Stop texts from this business', { tag: 'Enquiries', security: false, body: 'SmsUnsubscribe', response: 'SmsStopped' }),
    },
    '/v1/inbox/calls': {
      get: op('Confirmed missed calls', { tag: 'Enquiries', response: 'MissedCalls' }),
    },
    '/v1/inbox/calls/{id}/enquiry': {
      post: op('Open an enquiry from a confirmed call', {
        tag: 'Enquiries', expectedProfile: true, response: 'CallEnquiry', params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/photos/{photoId}': {
      get: {
        tags: ['Enquiries'], summary: 'View a private photo with the current session and a short-lived token',
        parameters: [
          ...['id', 'photoId'].map(name => ({ name, in: 'path', required: true, schema: idParam })),
          ...['until', 'token'].map(name => ({ name, in: 'query', required: true, schema: { type: 'string' } })),
        ],
        responses: { '200': { description: 'Photo', content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } } },
      },
    },
    '/v1/enquiries': {
      get: op('List enquiries', {
        tag: 'Enquiries',
        response: 'EnquiriesListResponse',
        query: {
          status: { type: 'string' },
          siteId: { type: 'string', format: 'uuid' },
          intakeChannel: { type: 'string', enum: ['website', 'panel_manual', 'panel_link', 'missed_call'] },
          q: { type: 'string' },
          limit: { type: 'integer' },
          cursor: { type: 'string' },
        },
      }),
      post: op('Create manual enquiry from call or counter', {
        tag: 'Enquiries',
        intent: true,
        status: '201',
        body: 'CreateEnquiryBody',
        response: 'CreateEnquiryResponse',
      }),
    },
    '/v1/enquiries/{id}': {
      get: op('Enquiry detail', {
        tag: 'Enquiries',
        response: 'EnquiryDetail',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/reply': {
      post: op('Reply by text', {
        tag: 'Enquiries',
        expectedProfile: true,
        body: 'EnquiryReplyBody',
        response: 'EnquiryReplyResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/accept': {
      post: op('Accept enquiry → job', {
        tag: 'Enquiries',
        intent: true,
        body: 'EnquiryAcceptBody',
        response: 'EnquiryAcceptResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/quote': {
      post: op('Create or open the linked quote draft', {
        tag: 'Enquiries', intent: true, body: 'EnquiryQuoteBody',
        response: 'EnquiryQuoteResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/close': {
      post: op('Close or mark spam', {
        tag: 'Enquiries',
        expectedProfile: true,
        body: 'EnquiryCloseBody',
        response: 'EnquiryCloseResponse',
        params: { id: idParam },
      }),
    },
    '/v1/intake-link': {
      get: op('Get organisation TradieKite request link status (owner)', {
        tag: 'Enquiries',
        response: 'PanelIntakeLinkResponse',
      }),
    },
    '/v1/intake-link/rotate': {
      post: op('Enable or rotate organisation TradieKite request link (owner)', {
        tag: 'Enquiries',
        intent: true,
        response: 'PanelIntakeLinkResponse',
      }),
    },
    '/v1/intake-link/revoke': {
      post: op('Revoke organisation TradieKite request link (owner)', {
        tag: 'Enquiries',
        intent: true,
        response: 'PanelIntakeLinkResponse',
      }),
    },
    '/v1/traffic': {
      get: op('Traffic summary', {
        tag: 'Traffic',
        response: 'TrafficSummaryResponse',
        query: {
          siteId: { type: 'string', format: 'uuid' },
          range: { type: 'string', enum: ['7d', '30d', '12m'] },
          compare: { type: 'boolean' },
        },
      }),
    },
    '/v1/traffic/breakdown': {
      get: op('Traffic breakdown (90 days)', {
        tag: 'Traffic',
        response: 'TrafficBreakdownResponse',
        query: {
          siteId: { type: 'string', format: 'uuid' },
          by: { type: 'string', enum: ['page', 'device'] },
        },
      }),
    },
    '/v1/me/profile': {
      post: op('Switch active profile', {
        tag: 'Session',
        expectedProfile: true,
        body: 'SwitchProfileBody',
        response: 'SwitchProfileResponse',
      }),
    },
    '/v1/sites/{id}/rollback': {
      post: op('Roll back to an earlier version (creates a new version)', {
        tag: 'Sites',
        body: 'RollbackSiteBody',
        response: 'PublishSiteResponse',
        status: '202',
        params: { id: idParam },
      }),
    },
    '/v1/templates': {
      get: op('List live templates with price, ownership and which one is in use', { tag: 'Templates', response: 'TemplatesListResponse' }),
    },
    '/v1/templates/{id}/checkout': {
      post: op('Start template purchase (owner)', {
        tag: 'Templates',
        response: 'TemplateCheckoutResponse',
        params: { id: { type: 'string' } },
      }),
    },
    '/v1/overview': {
      get: op('Dashboard overview', { tag: 'Facade', response: 'OverviewResponse' }),
    },
    '/v1/customers': {
      get: op('List customers by name, phone or suburb', {
        tag: 'Facade', response: 'CustomersPage',
        query: { ...cursorQuery, q: { type: 'string', minLength: 1, maxLength: 200 }, owing: { type: 'string', enum: ['true', 'false'] } },
      }),
      post: op('Create customer', {
        tag: 'Facade', intent: true, status: '201', body: 'CreateCustomerBody', response: 'CustomerCreated',
      }),
    },
    '/v1/jobs': {
      post: op('Create an unassigned scheduled job', {
        tag: 'Facade', intent: true, status: '201', body: 'CreateJobBody', response: 'JobCreated',
      }),
    },
    '/v1/customers/{id}': {
      get: op('Customer detail', { tag: 'Facade', response: 'CustomerDetail', params: { id: idParam } }),
    },
    '/v1/customers/{id}/jobs': {
      get: op('Customer history: jobs and invoices (no amounts for managers)', {
        tag: 'Facade',
        response: 'CustomerJobsPage',
        params: { id: idParam },
        query: cursorQuery,
      }),
    },
    '/v1/customers/{id}/notes': {
      put: op('Save customer notes', {
        tag: 'Facade',
        expectedProfile: true,
        body: 'UpdateCustomerNotesBody',
        response: 'Ok',
        params: { id: idParam },
      }),
    },
    '/v1/payments/receivables': {
      get: op('Open invoice balances, local due status and latest reminder', {
        tag: 'Facade', expectedProfile: true, response: 'Receivables',
        query: { ...cursorQuery, overdue: { type: 'string', enum: ['true'] } },
      }),
    },
    '/v1/insights/repeat': {
      get: op('Repeat work and customer-specific reminder previews', {
        tag: 'Facade', expectedProfile: true, response: 'RepeatBoard',
        requiredQuery: { view: { type: 'string', enum: ['due', 'quiet', 'history', 'drafts'] } },
        query: { q: { type: 'string', maxLength: 100 }, page: { type: 'integer', minimum: 1, maximum: 10000 } },
      }),
      post: op('Set a service cycle, create drafts, confirm reminders or queue a draft for scheduling', {
        tag: 'Facade', intent: true, body: 'RepeatAction', response: 'RepeatResult',
      }),
    },
    '/v1/payments/summary': {
      get: op('Payments summary (owner)', { tag: 'Facade', expectedProfile: true, response: 'PaymentsSummary' }),
    },
    '/v1/payments/invoice-jobs': {
      get: op('Find jobs to invoice or reopen (owner)', {
        tag: 'Facade', expectedProfile: true, response: 'InvoiceJobsPage',
        query: { ...cursorQuery, q: { type: 'string', minLength: 1, maxLength: 200 } },
      }),
    },
    '/v1/payments/invoice-jobs/{id}': {
      get: op('Read job and accepted quotes (owner)', { tag: 'Facade', expectedProfile: true, params: { id: idParam }, response: 'InvoiceJobDetail' }),
    },
    '/v1/payments/invoices/preview': {
      post: op('Calculate invoice totals without assigning a number (owner)', {
        tag: 'Facade', expectedProfile: true, body: 'InvoicePreviewBody', response: 'InvoicePreview',
      }),
    },
    '/v1/payments/invoices': {
      get: op('List invoices (owner)', {
        tag: 'Facade', expectedProfile: true,
        response: 'InvoicesPage',
        query: { ...cursorQuery, status: { type: 'string', enum: ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID'] } },
      }),
      post: op('Create a numbered invoice draft (owner)', {
        tag: 'Facade', intent: true, status: '201', body: 'InvoiceCreateBody', response: 'InvoiceSaved',
      }),
    },
    '/v1/payments/invoices/{id}': {
      get: op('Read invoice and balance (owner)', { tag: 'Facade', expectedProfile: true, params: { id: idParam }, response: 'InvoiceDetail' }),
    },
    '/v1/payments/invoices/{id}/issue': {
      post: op('Issue an invoice without messaging the customer (owner)', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'InvoiceAction', response: 'InvoiceSaved',
      }),
    },
    '/v1/payments/invoices/{id}/link': {
      post: op('Create a payment link for an open invoice or share a receipt (owner only for receipts)', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'InvoiceAction', response: 'InvoiceLink',
      }),
    },
    '/v1/payments/invoices/{id}/remind': {
      post: op('Text a payment reminder for the confirmed balance', {
        tag: 'Facade', intent: true, body: 'RemindInvoiceBody',
        response: 'RemindInvoiceResponse',
        params: { id: idParam },
      }),
    },
    '/v1/reports': {
      get: op('Reports (owner)', {
        tag: 'Facade', expectedProfile: true,
        response: 'ReportsSummary',
        query: {
          period: { type: 'string', enum: ['week', 'month', 'quarter', 'year'] },
          from: { type: 'string', format: 'date' },
        },
      }),
    },
    '/v1/price-book': {
      get: op('Search active labour, materials and kits', {
        tag: 'Facade', expectedProfile: true, response: 'PriceBookPage',
        query: { ...cursorQuery, q: toSchema(priceBookQuerySchema.shape.q) },
      }),
      post: op('Save a price or kit', {
        tag: 'Facade', intent: true, status: '201', body: 'PriceBookItem', response: 'PriceBookSaved',
      }),
    },
    '/v1/price-book/{id}': {
      put: op('Replace a price or kit at the supplied revision', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'PriceBookUpdate', response: 'PriceBookSaved',
      }),
      delete: op('Archive a price or kit', {
        tag: 'Facade', intent: true, params: { id: idParam }, response: 'PriceBookSaved',
        requiredQuery: { revision: toSchema(priceBookRevisionSchema.shape.revision) },
      }),
    },
    '/v1/quotes/summary': {
      get: op('Quotes summary', { tag: 'Facade', response: 'QuotesSummary' }),
    },
    '/v1/quotes': {
      get: op('List quotes', {
        tag: 'Facade',
        response: 'QuotesPage',
        query: {
          ...cursorQuery,
          state: toSchema(quoteStateSchema),
        },
      }),
      post: op('Save a new quote draft', {
        tag: 'Facade', intent: true, status: '201', body: 'QuoteDraft', response: 'QuoteSaved',
      }),
    },
    '/v1/quotes/{id}': {
      get: op('Read a quote or reopen a draft', { tag: 'Facade', params: { id: idParam }, response: 'QuoteDetail' }),
      put: op('Update a quote draft at the supplied revision', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'QuoteUpdate', response: 'QuoteSaved',
      }),
    },
    '/v1/quotes/{id}/share': {
      post: op('Issue a private quote link without sending a message', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'QuoteShare', response: 'QuoteLink',
      }),
    },
    '/v1/quotes/{id}/sent': {
      post: op('Confirm the first external send or change the automatic SMS reminder setting', {
        tag: 'Facade', intent: true, params: { id: idParam }, body: 'QuoteSend', response: 'QuoteSent',
      }),
    },
    '/v1/quotes/nudge': {
      post: op('Send reminders for one to 20 selected quotes from the reviewed group', {
        tag: 'Facade', intent: true, body: 'NudgeQuotesBody', response: 'NudgeQuotesResponse',
      }),
    },
    '/v1/reviews/summary': {
      get: op('Reviews summary', { tag: 'Facade', response: 'ReviewsSummary' }),
    },
    '/v1/reviews': {
      get: op('List reviews', {
        tag: 'Facade',
        response: 'ReviewsPage',
        query: {
          ...cursorQuery,
          needsReply: { type: 'boolean' },
          profileId: { type: 'string', format: 'uuid' },
        },
      }),
    },
    '/v1/reviews/{id}/reply': {
      put: op('Reply to a review', {
        tag: 'Facade',
        expectedProfile: true,
        body: 'ReplyToReviewBody',
        response: 'Ok',
        params: { id: idParam },
      }),
    },
    '/v1/compliance': {
      get: op('Eligible profiles and active link status', { tag: 'Facade', expectedProfile: true, response: 'ComplianceList' }),
    },
    '/v1/compliance/{id}': {
      post: op('Issue, replace or revoke the private link', {
        tag: 'Facade', intent: true, body: 'ComplianceWrite', response: 'ComplianceResult', params: { id: idParam },
      }),
    },
    '/v1/settings/review-requests': {
      get: op('Read automatic review settings (owner)', { tag: 'Facade', expectedProfile: true, response: 'ReviewSettings' }),
      post: op('Configure review requests (owner)', {
        tag: 'Facade', intent: true, body: 'ReviewSettingsWrite', response: 'ReviewSettings',
      }),
    },
    '/v1/schedule': {
      get: op('Schedule board', {
        tag: 'Facade',
        response: 'ScheduleResponse',
        requiredQuery: { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' } },
      }),
    },
    '/v1/jobs/{id}/schedule': {
      patch: op('Set the first appointment on a waiting job', {
        tag: 'Facade', intent: true, body: 'ScheduleJobBody', response: 'Ok', params: { id: idParam },
      }),
    },
    '/v1/jobs/{id}/assignment/preview': {
      post: op('Check an appointment for conflicts and preview any eligible SMS without saving', {
        tag: 'Facade', intent: true, body: 'AssignmentPreviewBody', response: 'AssignmentResult', params: { id: idParam },
      }),
    },
    '/v1/jobs/{id}/assignment': {
      put: op('Save a time and assignee, optionally sending the reviewed SMS', {
        tag: 'Facade',
        intent: true,
        body: 'AssignJobBody',
        response: 'AssignmentResult',
        params: { id: idParam },
      }),
    },
    '/public/panel/enquiries/{key}': {
      get: op('Public TradieKite request link metadata (APP 5 notice, no private data)', {
        tag: 'Public',
        security: false,
        params: { key: { type: 'string', minLength: 16, maxLength: 128 } },
        response: 'PublicPanelIntakeInfoResponse',
      }),
      post: op('Public TradieKite request form submission (org-scoped, no website required)', {
        tag: 'Public',
        security: false,
        params: { key: { type: 'string', minLength: 16, maxLength: 128 } },
        body: 'PublicPanelEnquiryBody',
        response: 'PublicPanelEnquiryResponse',
        status: '201',
      }),
    },
    '/public/enquiries': {
      post: op('Public enquiry ingest', {
        tag: 'Public',
        security: false,
        body: 'PublicEnquiryBody',
        response: 'PublicEnquiryResponse',
      }),
    },
    '/public/track': {
      post: op('Public traffic track', {
        tag: 'Public',
        security: false,
        body: 'PublicTrackBody',
        response: 'PublicTrackResponse',
      }),
    },
  },
} as const

const WEBSITE_ADDON_PATH_PREFIXES = [
  '/v1/sites',
  '/v1/templates',
  '/v1/traffic',
  '/public/enquiries',
  '/public/track',
] as const

export function createPanelOpenApiDocument(opts?: { websiteAddon?: boolean }) {
  if (opts?.websiteAddon !== false) return panelOpenApiDocument
  const paths = Object.fromEntries(
    Object.entries(panelOpenApiDocument.paths).filter(
      ([path]) => !WEBSITE_ADDON_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)),
    ),
  )
  return {
    ...panelOpenApiDocument,
    paths,
  }
}
