/**
 * OpenAPI 3.1 document for Core public + partner surfaces (ADR-0044).
 * Generated from Zod contracts — run `npm run openapi:core` in packages/contracts.
 */
import type { ZodTypeAny } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import {
  coreErrorBodySchema,
  listCursorMetaSchema,
  customerCreateBodySchema,
  invoiceCreateBodySchema,
  invoiceSuggestionRequestSchema,
  invoiceSuggestionResultSchema,
  invoiceSettingsSchema,
  ocrSettingsSchema,
  receiptSuggestionSchema,
  legacySuccessEnvelopeSchema,
  jobCreateBodySchema,
  jobTransitionBodySchema,
  partnerLeadBodySchema,
  partnerWebhookPayloadSchema,
} from './core-api'

type JsonSchema = Record<string, unknown>

function toSchema(schema: ZodTypeAny): JsonSchema {
  const convert = zodToJsonSchema as unknown as (
    s: ZodTypeAny,
    o: { target: string; $refStrategy: string },
  ) => JsonSchema
  const { $schema: _ignored, ...rest } = convert(schema, {
    target: 'openApi3',
    $refStrategy: 'none',
  })
  return rest
}

function ref(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` }
}

const schemas: Record<string, JsonSchema> = {
  CoreError: toSchema(coreErrorBodySchema),
  CursorMeta: toSchema(listCursorMetaSchema),
  InvoiceCreateBody: toSchema(invoiceCreateBodySchema),
  OcrSettings: toSchema(legacySuccessEnvelopeSchema(ocrSettingsSchema)),
  ReceiptSuggestion: toSchema(legacySuccessEnvelopeSchema(receiptSuggestionSchema)),
  InvoiceSettings: toSchema(legacySuccessEnvelopeSchema(invoiceSettingsSchema)),
  InvoiceSuggestionRequest: {
    ...toSchema(invoiceSuggestionRequestSchema),
    description: 'Up to 8 distinct exact excerpts from the saved job notes, 2,000 characters total.',
  },
  InvoiceSuggestionResponse: toSchema(legacySuccessEnvelopeSchema(invoiceSuggestionResultSchema)),
  JobCreateBody: toSchema(jobCreateBodySchema),
  JobTransitionBody: toSchema(jobTransitionBodySchema),
  CustomerCreateBody: toSchema(customerCreateBodySchema),
  PartnerLeadBody: toSchema(partnerLeadBodySchema),
  PartnerWebhookPayload: toSchema(partnerWebhookPayloadSchema),
}

const consentHeader = {
  name: 'X-OCR-Consent', in: 'header', schema: { type: 'string', enum: ['openai'] },
  description: 'Only after explicit consent for this upload. Omit to request manual review.',
}
const scanSettings = (operationId: string) => ({
  operationId, tags: ['OCR'], security: [{ bearerAuth: [] }],
  responses: { '200': { description: 'Current trial eligibility only. Never cache.',
    content: { 'application/json': { schema: ref('OcrSettings') } } } },
})

export const coreOpenApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'TradieKite Core API',
    version: '1.0.0',
    description:
      'Core public and partner HTTP contracts (ADR-0044). Legacy mobile routes may still wrap successes as `{ success, data }` during the dual-envelope compatibility period. Partner routes use `{ data, meta }` and `{ error: { code, message, details } }` only.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      partnerApiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
        description: 'Use `Bearer pk_live_…` or `Bearer sk_live_…`.',
      },
    },
    schemas,
  },
  paths: {
    '/documents/ocr-settings': { get: scanSettings('getDocumentScanSettings') },
    ...Object.fromEntries(['upload', 'presign', '{id}/complete'].map((path, index) => [
      '/documents/' + path, { post: {
        operationId: ['uploadDocument', 'presignDocument', 'completeDocument'][index],
        tags: ['Documents'], security: [{ bearerAuth: [] }],
        description: 'Optional OCR consent must accompany both presign and completion. All submissions require human review.',
        parameters: [consentHeader, ...(index === 2 ? [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ] : [])],
        responses: { [['202', '201', '200'][index]]: { description: 'Private document upload' } },
      } },
    ])),
    '/earnings/expenses/receipt-scan': {
      get: scanSettings('getReceiptScanSettings'),
      post: {
        operationId: 'suggestReceiptFields', tags: ['OCR'], security: [{ bearerAuth: [] }],
        parameters: [{ ...consentHeader, required: true },
          { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 1, maxLength: 128 } }],
        requestBody: { required: true, description: 'One JPEG or PNG up to 5 MiB.',
          content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } },
        responses: {
          '200': { description: 'Preview only. No expense saved or GST decision made.',
            content: { 'application/json': { schema: ref('ReceiptSuggestion') } } },
          ...Object.fromEntries(Object.entries({ 401: 'Session required', 403: 'Not eligible or missing consent',
            409: 'Request already used', 413: 'Too large', 422: 'Unclear receipt or invalid input',
            429: 'Limit reached', 503: 'Unavailable', 504: 'Timed out' }).map(([code, description]) => [code, { description }])),
        },
      },
    },
    '/invoices/settings': {
      get: {
        operationId: 'getInvoiceSettings', tags: ['Invoices'], security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'jobId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'Idempotency-Key', in: 'header', required: false,
            description: 'Recheck a previously reserved suggestion before applying. Does not reserve another call.',
            schema: { type: 'string', minLength: 1, maxLength: 128 } },
        ],
        responses: {
          '200': { description: 'Missing suggestion permission means disabled.', content: { 'application/json': { schema: ref('InvoiceSettings') } } },
        },
      },
    },
    '/invoices/line-suggestions': {
      post: {
        operationId: 'suggestInvoiceLines', tags: ['Invoices'], security: [{ bearerAuth: [] }],
        description: 'Internal preview only. No invoice, numbering, payment, or ledger writes.',
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 1, maxLength: 128 } }],
        requestBody: { required: true, content: { 'application/json': { schema: ref('InvoiceSuggestionRequest') } } },
        responses: {
          '200': { description: 'Private, no-store. Review before adding.', content: { 'application/json': { schema: ref('InvoiceSuggestionResponse') } } },
          ...Object.fromEntries(Object.entries({
            401: 'Session required', 403: 'Not eligible', 404: 'Job or quote unavailable',
            409: 'State changed or request already used', 422: 'Invalid selection or key',
            429: 'Limit reached', 503: 'Preview unavailable', 504: 'Preview timed out',
          }).map(([code, description]) => [code, { description, content: { 'application/json': { schema: ref('CoreError') } } }])),
        },
      },
    },
    '/invoices': {
      post: {
        operationId: 'createInvoice',
        tags: ['Invoices'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('InvoiceCreateBody') } },
        },
        responses: {
          '201': { description: 'Invoice created' },
          '422': { description: 'Validation error', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
      get: {
        operationId: 'listInvoices',
        tags: ['Invoices'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of invoices' } },
      },
    },
    '/jobs': {
      get: {
        operationId: 'listJobs',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of jobs' } },
      },
      post: {
        operationId: 'createJob',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobCreateBody') } },
        },
        responses: { '201': { description: 'Job created' } },
      },
    },
    '/jobs/{id}/status': {
      patch: {
        operationId: 'transitionJobStatus',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobTransitionBody') } },
        },
        responses: {
          '200': { description: 'Status updated' },
          '409': { description: 'Optimistic concurrency conflict', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
    '/customers': {
      get: {
        operationId: 'listCustomers',
        tags: ['Customers'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of customers' } },
      },
      post: {
        operationId: 'createCustomer',
        tags: ['Customers'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('CustomerCreateBody') } },
        },
        responses: { '201': { description: 'Customer created' } },
      },
    },
    '/partner/leads': {
      post: {
        operationId: 'partnerCreateLead',
        tags: ['Partner'],
        security: [{ partnerApiKey: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('PartnerLeadBody') } },
        },
        responses: {
          '201': { description: 'Lead accepted' },
          '403': { description: 'Scope denied', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
    '/partner/jobs/{id}': {
      get: {
        operationId: 'partnerGetJob',
        tags: ['Partner'],
        security: [{ partnerApiKey: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': { description: 'Job detail' },
          '403': { description: 'Scope denied', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
  },
} as const

export function buildCoreOpenApiJson(): string {
  return `${JSON.stringify(coreOpenApiDocument, null, 2)}\n`
}
