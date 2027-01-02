/**
 * OpenAPI 3.1 document for Core public + partner surfaces (ADR-0044).
 * Generated from Zod contracts — run `npm run openapi:core` in packages/contracts.
 */
import type { ZodTypeAny } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import { publicComplianceSchema, publicQuoteSchema, quoteDecisionSchema } from './core-internal'
import { apiErrorSchema } from './api-error'
import {
  coreErrorBodySchema,
  createKeySchema,
  collectionBodySchema,
  expectedAmountSchema,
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
  jobNotesBodySchema,
  jobScheduleBodySchema,
  jobRescheduleBodySchema,
  jobPhotoNameSchema,
  removeJobPhotoResponseSchema,
  jobCompletionProofBodySchema,
  jobCompletionProofResponseSchema,
  jobTransitionBodySchema,
  partnerLeadBodySchema,
  partnerWebhookPayloadSchema,
} from './core-api'

type JsonSchema = Record<string, unknown>

function toSchema(schema: ZodTypeAny, target: 'openApi3' | 'jsonSchema7' = 'openApi3'): JsonSchema {
  const convert = zodToJsonSchema as unknown as (
    s: ZodTypeAny,
    o: { target: string; $refStrategy: string },
  ) => JsonSchema
  const { $schema: _ignored, ...rest } = convert(schema, {
    target,
    $refStrategy: 'none',
  })
  return rest
}

function ref(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` }
}

const invoiceDates = {
  timeZone: { type: 'string', description: 'IANA time zone of the issuing organisation.' },
  dueAt: { type: ['string', 'null'], format: 'date-time', description: 'Payable through this local date. Drafts have no due date.' },
  status: { type: 'string', description: 'Core returns OVERDUE for outstanding invoices after the due day.' },
  overdueDays: { type: ['integer', 'null'], minimum: 1, description: 'Calendar days past due, or null when unknown or not overdue.' },
}

const schemas: Record<string, JsonSchema> = {
  PublicCompliance: toSchema(publicComplianceSchema),
  PublicQuote: toSchema(publicQuoteSchema),
  QuoteDecision: toSchema(quoteDecisionSchema),
  CoreError: toSchema(coreErrorBodySchema),
  CursorMeta: toSchema(listCursorMetaSchema),
  InvoiceCreateBody: toSchema(invoiceCreateBodySchema),
  CollectionBody: {
    ...toSchema(collectionBodySchema),
    description: 'Send the balance shown in cents as expectedAmountCents. Core checks it under lock. Legacy requests without it cannot collect a partially paid invoice.',
  },
  InvoiceAmounts: {
    type: 'object', required: ['totalCents', 'paidCents'],
    properties: {
      totalCents: { type: 'integer' }, paidCents: { type: 'integer' }, ...invoiceDates,
      paidAt: { type: ['string', 'null'], format: 'date-time', description: 'Time payment was received, including confirmed offline cash.' },
    },
    description: 'Original total and amount received. Paid and void invoices have no balance due.',
  },
  OcrSettings: toSchema(legacySuccessEnvelopeSchema(ocrSettingsSchema)),
  ReceiptSuggestion: toSchema(legacySuccessEnvelopeSchema(receiptSuggestionSchema)),
  InvoiceSettings: toSchema(legacySuccessEnvelopeSchema(invoiceSettingsSchema)),
  InvoiceSuggestionRequest: {
    ...toSchema(invoiceSuggestionRequestSchema),
    description: 'Up to 8 distinct exact excerpts from the saved job notes, 2,000 characters total.',
  },
  InvoiceSuggestionResponse: toSchema(legacySuccessEnvelopeSchema(invoiceSuggestionResultSchema)),
  JobCreateBody: toSchema(jobCreateBodySchema),
  JobScheduleBody: toSchema(jobScheduleBodySchema, 'jsonSchema7'),
  JobRescheduleBody: toSchema(jobRescheduleBodySchema, 'jsonSchema7'),
  JobNotesBody: {
    ...toSchema(jobNotesBodySchema),
    description: 'Send the original text in baseNotes, including an empty string for known blank notes. Without it only an exact replay is accepted.',
  },
  JobTransitionBody: toSchema(jobTransitionBodySchema),
  RemoveJobPhotoResponse: toSchema(removeJobPhotoResponseSchema),
  JobCompletionProofBody: {
    ...toSchema(jobCompletionProofBodySchema),
    description: 'Provide a trimmed summary, photos, or both. Use each uploaded filename once, even across groups.',
    anyOf: [
      { required: ['summary'], properties: { summary: { pattern: '\\S' } } },
      { required: ['photos'], properties: { photos: { minItems: 1 } } },
    ],
  },
  // OpenAPI 3.1 uses JSON Schema null unions instead of the 3.0 nullable extension.
  JobCompletionProofResponse: toSchema(jobCompletionProofResponseSchema, 'jsonSchema7'),
  SessionRouteError: {
    oneOf: [
      toSchema(apiErrorSchema),
      toSchema(coreErrorBodySchema.extend({ error: coreErrorBodySchema.shape.error.passthrough() }).passthrough()),
    ],
  },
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

const proofExample = {
  summary: 'Replaced the kitchen tap cartridge and tested for leaks.',
  photos: [
    { name: 'a'.repeat(64) + '.jpg', kind: 'before' },
    { name: 'b'.repeat(64) + '.png', kind: 'after' },
  ],
}
const proofJob = { jobId: '4a8449dc-2ccc-4cbd-a419-dbe4d870d84e', completedAt: '2026-12-30T03:15:00.000Z' }
const proofSaved = {
  ...proofExample,
  id: '7b4672f7-a01b-4092-a11d-10eb986f46fe',
  recordedByProfileId: '3b6cca35-45b3-484b-a418-d7bc4ce187e9',
  recordedAt: '2026-12-30T03:19:00.000Z',
}
const proofSuccess = (description: string, proof: typeof proofSaved | null = proofSaved) => ({
  description,
  headers: { 'Cache-Control': { schema: { type: 'string', const: 'private, no-store' } } },
  content: { 'application/json': {
    schema: ref('JobCompletionProofResponse'), example: { success: true, data: { ...proofJob, proof } },
  } },
})
const jobError = (description: string) => ({
  description, content: { 'application/json': { schema: ref('SessionRouteError') } },
})
const proofErrors = {
  '401': jobError('A valid session is required.'),
  '403': jobError('Requires an active, onboarded profile on Free or Solo. Other plans return COMPLETION_PROOF_UNAVAILABLE.'),
  '404': jobError('JOB_NOT_FOUND. The job does not exist or is inaccessible.'),
  '422': jobError('VALIDATION_ERROR. Check the job ID, required profile header and any submitted fields.'),
}

const createKey = {
  name: 'Idempotency-Key', in: 'header', required: false, schema: toSchema(createKeySchema),
  description: 'Reuse for the same save and profile, including CREATE_JOB retries via sync. A new save needs a new key.',
}
const createResponses = {
  '201': { description: 'Created or replayed with the same ID' },
  '409': { description: 'Key reused for different input or saved record unavailable' },
  '422': { description: 'Invalid save key or input' },
}
const collectionResponses = {
  '200': { description: 'Payment request processed' },
  '409': { description: 'Check invoice status. INVOICE_BALANCE_CHANGED requires a fresh balance and confirmation.' },
  '422': { description: 'Invalid payment request' },
}
const jsonBody = (schema: JsonSchema) => ({ required: true, content: { 'application/json': { schema } } })
const invoiceResponse = (description: string, data: JsonSchema) => ({
  '200': { description, content: { 'application/json': { schema: { type: 'object', properties: { data } } } } },
})
const expectedAmountCents = {
  ...toSchema(expectedAmountSchema.unwrap()),
  description: 'Balance shown at confirmation, required for partial balances.',
}
const collect = (operationId: string) => ({
  operationId, tags: ['Payments'], security: [{ bearerAuth: [] }],
  requestBody: jsonBody(ref('CollectionBody')),
  responses: collectionResponses,
})
const jobCommandHeaders = [
  { name: 'X-Expected-Profile-Id', in: 'header', required: true, schema: { type: 'string', format: 'uuid' } },
  { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 1, maxLength: 128 } },
]
const pathId = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
const updateJobNotes = (operationId: string) => ({
  operationId, tags: ['Jobs'], security: [{ bearerAuth: [] }], parameters: [pathId],
  requestBody: jsonBody(ref('JobNotesBody')),
  responses: {
    '200': { description: 'Notes saved or already identical' },
    '409': { description: 'NOTES_CONFLICT. Keep local notes and read the saved notes before choosing a version.' },
    '422': { description: 'Invalid job notes' },
  },
})

const quoteAccess = {
  tags: ['Quotes'], servers: [{ url: '/' }], security: [{ customerLink: [] }],
}
const quoteResponses = {
  ...invoiceResponse('Offered lines before acceptance, approved lines afterwards.', ref('PublicQuote')),
  '404': { description: 'Invalid, revoked or expired quote link.' },
}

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
      customerLink: { type: 'apiKey', in: 'header', name: 'X-Customer-Link' },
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
    '/public/compliance': {
      get: { operationId: 'readComplianceProfile', servers: [{ url: '/' }], security: [{ customerLink: [] }],
        responses: { ...invoiceResponse('Current verified credentials only.', ref('PublicCompliance')),
          '404': { description: 'Unavailable profile' } } },
    },
    '/public/compliance/pdf': {
      get: { operationId: 'downloadComplianceProfile', servers: [{ url: '/' }], security: [{ customerLink: [] }],
        responses: { '200': { description: 'One-page A4 summary', content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } } },
          '404': { description: 'Unavailable profile' } } },
    },
    '/public/quote': {
      get: { ...quoteAccess, operationId: 'readCustomerQuote', responses: quoteResponses },
    },
    '/public/quote/checkout': {
      post: {
        ...quoteAccess, operationId: 'startQuoteDeposit',
        responses: {
          ...invoiceResponse('Stripe hosted checkout for the outstanding accepted deposit.', {
            type: 'object', required: ['url'], properties: { url: { type: 'string', format: 'uri' } },
          }),
          '404': quoteResponses['404'], '409': { description: 'Deposit unavailable or already settled.' },
          '502': { description: 'Stripe unavailable.' },
        },
      },
    },
    '/public/quote/decision': {
      post: {
        ...quoteAccess, operationId: 'decideCustomerQuote',
        description: 'Accepting a configurable quote requires selection, the reviewed total in cents and zero-based optional line indexes. Choose exactly one offered group when present. Omit selection on fixed quotes and declines. Include expectedDepositCents when accepting a quote requiring a deposit.',
        requestBody: jsonBody(ref('QuoteDecision')),
        responses: { ...quoteResponses, '409': { description: 'Decision, price or booking conflict.' },
          '422': { description: 'Invalid or incomplete selection.' } },
      },
    },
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
        responses: invoiceResponse('Cursor page of invoices', {
          type: 'object', properties: { invoices: { type: 'array', items: ref('InvoiceAmounts') } },
        }),
      },
    },
    '/invoices/{id}': {
      get: {
        operationId: 'getInvoice', tags: ['Invoices'], security: [{ bearerAuth: [] }], parameters: [pathId],
        responses: invoiceResponse('Invoice detail', ref('InvoiceAmounts')),
      },
    },
    '/invoices/{id}/send': {
      patch: {
        operationId: 'issueInvoice', tags: ['Invoices'], security: [{ bearerAuth: [] }], parameters: [pathId],
        responses: invoiceResponse('First issue sets a seven-calendar-day term. Replaying does not extend it or notify the customer.', {
          type: 'object', properties: {
            ...invoiceDates, invoiceId: { type: 'string', format: 'uuid' },
            sentAt: { type: ['string', 'null'], format: 'date-time' }, alreadySent: { type: 'boolean' },
          },
        }),
      },
    },
    '/invoices/{id}/paid': {
      patch: {
        operationId: 'markInvoicePaid', tags: ['Invoices'], security: [{ bearerAuth: [] }], parameters: [pathId],
        requestBody: jsonBody({
          type: 'object', required: ['paymentMethod'], properties: {
            paymentMethod: { type: 'string', enum: ['CASH', 'BANK_TRANSFER'] },
            expectedAmountCents,
            signatureData: { type: 'string' },
          },
        }),
        responses: collectionResponses,
      },
    },
    '/payments/record-cash': { post: collect('recordCash') },
    '/payments/tap-to-pay': { post: collect('startTapToPay') },
    '/sync': {
      post: {
        operationId: 'syncChanges', tags: ['Sync'], security: [{ bearerAuth: [] }],
        description: 'UPDATE_STATUS requires the original idempotencyKey, jobId, status and positive expectedVersion. Review conflicts per item. For CREATE_JOB use the original Idempotency-Key as idempotencyKey. For RECORD_CASH_PAYMENT and PAY_INVOICE include payload.expectedAmountCents exactly as confirmed, even across retries. For UPDATE_NOTES send jobId, notes and the original baseNotes in payload.',
        requestBody: jsonBody({
          type: 'object', required: ['orgId', 'profileId', 'queue'], properties: {
            orgId: { type: 'string' }, profileId: { type: 'string' },
            queue: { type: 'array', items: { type: 'object', required: ['action', 'payload'], properties: {
              action: { type: 'string' }, idempotencyKey: { type: 'string' },
              payload: { type: 'object', properties: {
                expectedVersion: { type: 'integer', minimum: 1 }, expectedAmountCents, baseNotes: toSchema(jobNotesBodySchema.shape.baseNotes.unwrap()),
                timestamp: { type: 'string', format: 'date-time', description: 'For offline cash, send the original time of receipt with its offset. Only legacy requests without a timestamp use server time.' },
                timestampConfirmed: { type: 'boolean', description: 'Set only after the user checks the receipt time. Required for cash older than 30 days. Future times remain invalid.' },
              } },
            } } },
          },
        }),
        responses: { '200': { description: 'One result per action. Keep failed payments (INVOICE_BALANCE_CHANGED or CASH_TIME_REVIEW) and conflicting notes (NOTES_CONFLICT) for review.' } },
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
        parameters: [createKey],
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobCreateBody') } },
        },
        responses: createResponses,
      },
    },
    '/jobs/{id}/notes': { patch: updateJobNotes('updateJobNotes') },
    '/jobs/{id}': {
      patch: updateJobNotes('patchJobNotes'),
      get: {
        operationId: 'getJob', tags: ['Jobs'], security: [{ bearerAuth: [] }],
        parameters: [pathId, { ...jobCommandHeaders[0], required: false },
          { name: 'X-Trip-Command-Key', in: 'header', schema: { type: 'string', maxLength: 128 },
            description: 'Read the saved trip result under X-Expected-Profile-Id, without starting a trip.' }],
        responses: {
          '200': { description: 'Current job and optional tripReceipt (appliedVersion, active, smsSent or null). No tracking URL.' },
          '409': { description: 'Profile changed. Check the active profile.' },
        },
      },
    },
    '/jobs/{id}/schedule': {
      patch: {
        operationId: 'scheduleRequest', tags: ['Jobs'], security: [{ bearerAuth: [] }], parameters: [pathId, jobCommandHeaders[0]],
        requestBody: jsonBody(ref('JobScheduleBody')),
        responses: {
          '200': { description: 'Accepted request scheduled with its appointment time zone.' },
          '409': { description: 'Review the changed request before confirming.' },
          '422': { description: 'Invalid address, time, zone, duration or version.' },
        },
      },
    },
    '/jobs/{id}/reschedule': {
      patch: {
        operationId: 'rescheduleJob', tags: ['Jobs'], security: [{ bearerAuth: [] }], parameters: [pathId, jobCommandHeaders[0]],
        requestBody: jsonBody(ref('JobRescheduleBody')),
        responses: {
          '200': { description: 'Appointment moved. Returns the new time, duration and incremented version.' },
          '409': { description: 'Appointment changed or no longer eligible. Read the current job before confirming again.' },
          '422': { description: 'Invalid or missing job, time, duration or version' },
        },
      },
    },
    '/jobs/{id}/start-commute': {
      post: {
        operationId: 'startCommute', tags: ['Jobs'], security: [{ bearerAuth: [] }],
        parameters: [pathId, ...jobCommandHeaders],
        requestBody: jsonBody({ type: 'object', required: ['expectedVersion'],
          properties: { expectedVersion: { type: 'integer', minimum: 1 } } }),
        responses: {
          '201': { description: 'New session, current version and SMS result if known.' },
          '200': { description: 'Replay only. Session activity and original appliedVersion, never the tracking URL.' },
          '409': { description: 'Review the job, profile or previous operation.' },
          '422': { description: 'Missing command precondition.' },
        },
      },
    },
    '/jobs/{id}/status': {
      patch: {
        operationId: 'transitionJobStatus',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [pathId, ...jobCommandHeaders],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobTransitionBody') } },
        },
        responses: {
          '200': { description: 'Current job, appliedVersion and replay indicator.' },
          '422': { description: 'Missing command precondition.' },
          '409': { description: 'Optimistic concurrency conflict', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
    '/jobs/{id}/photos/{name}': {
      delete: {
        operationId: 'removeJobPhoto', tags: ['Jobs'], security: [{ bearerAuth: [] }],
        description: 'Detach an uploaded photo from the active profile’s own job. Use the filename from data.key. The private object and device library are unchanged.',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'name', in: 'path', required: true, schema: toSchema(jobPhotoNameSchema) },
          { name: 'X-Expected-Profile-Id', in: 'header', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Photo no longer attached, including an identical retry.',
            headers: { 'Cache-Control': { schema: { type: 'string', const: 'private, no-store' } } },
            content: { 'application/json': { schema: ref('RemoveJobPhotoResponse') } },
          },
          '401': jobError('A valid session is required.'),
          '403': jobError('Requires an active, onboarded profile.'),
          '404': jobError('JOB_NOT_FOUND. The job does not exist or is inaccessible.'),
          '409': jobError('JOB_PHOTO_IN_PROOF or PROFILE_ENDED. The photo was not removed.'),
          '422': jobError('VALIDATION_ERROR. Check the job ID, filename and required profile header.'),
        },
      },
    },
    '/jobs/{id}/completion-proof': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        { name: 'X-Expected-Profile-Id', in: 'header', required: true,
          description: 'The active profile for the account that owns the job.',
          schema: { type: 'string', format: 'uuid' } },
      ],
      get: {
        operationId: 'getJobCompletionProof', tags: ['Jobs'], security: [{ bearerAuth: [] }],
        description: 'Read the private work report. Photos are listed before then after, sorted by filename in each group.',
        responses: {
          '200': proofSuccess('The proof is null until recorded. The completion time can be null before completion.', null),
          '409': jobError('PROFILE_ENDED. Restore the expected profile before retrying.'),
          ...proofErrors,
        },
      },
      put: {
        operationId: 'putJobCompletionProof', tags: ['Jobs'], security: [{ bearerAuth: [] }],
        description: 'Save one private report for a completed or invoiced job with a completion time. Upload photos to the same job first and use only the filename from data.key. This does not record customer approval or a payment.',
        requestBody: {
          required: true, content: { 'application/json': { schema: ref('JobCompletionProofBody'), example: proofExample } },
        },
        responses: {
          '200': proofSuccess('An identical retry returns the original proof. Photo order is ignored.'),
          '201': proofSuccess('Proof recorded.'),
          '409': jobError('PROFILE_ENDED, JOB_NOT_COMPLETED, JOB_PHOTO_NOT_ATTACHED or COMPLETION_PROOF_CONFLICT. Read the existing report before retrying a conflict.'),
          ...proofErrors,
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
        parameters: [createKey],
        tags: ['Customers'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('CustomerCreateBody') } },
        },
        responses: { ...createResponses, '400': { description: 'Invalid customer details' } },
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
