/**
 * Shared Zod contracts for Core public + partner HTTP surfaces (ADR-0044).
 * Source of truth for OpenAPI 3.1 export and request validation.
 */
import { z } from 'zod'

const uuid = z.string().uuid()

export const createKeySchema = z.string().trim().min(1).max(128)
export const expectedAmountSchema = z.number().int().min(1).optional()
export const collectionBodySchema = z.object({ invoiceId: uuid, expectedAmountCents: expectedAmountSchema })

/** Nested error shape for partner routes and newly standardised Core responses. */
export const coreErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
})
export type CoreErrorBody = z.infer<typeof coreErrorBodySchema>

/** Temporary dual-envelope: legacy mobile routes may still wrap with success. */
export const legacySuccessEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ success: z.literal(true), data })

export const dataEnvelopeSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.object({
    data,
    meta: z.record(z.unknown()).optional(),
  })

/** Opaque (created_at, id) cursor for public Core list routes — distinct from internal UUID cursors. */
export const listCursorQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
})

export const listCursorMetaSchema = z.object({
  nextCursor: z.string().nullable(),
  limit: z.number().int(),
})

export const invoiceLineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.number().positive().finite().max(9999999.999).refine(n => Number(n.toFixed(3)) === n),
  unitPriceCents: z.number().int().nonnegative(),
  unit: z.string().trim().min(1).max(32).optional(),
  discountCents: z.number().int().nonnegative().optional(),
  discountPercent: z.number().min(0).max(100).optional(),
}).superRefine((item, ctx) => {
  if (item.discountCents !== undefined && item.discountPercent !== undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Cannot combine discountCents and discountPercent',
      path: ['discountCents'],
    })
  }
})

export const invoiceCreateBodySchema = z.object({
  jobId: uuid,
  customerId: uuid.optional(),
  // When present, the accepted quote's lines precede any additional work.
  quoteId: uuid.optional(),
  // Guards against organisation settings changing between preview and issue.
  expectedGstRegistered: z.boolean().optional(),
  items: z.array(invoiceLineItemSchema).min(1),
})
export type InvoiceCreateBody = z.infer<typeof invoiceCreateBodySchema>

export const invoiceSuggestionRequestSchema = z.object({
  jobId: uuid, jobUpdatedAt: z.string().datetime({ offset: true }), quoteId: uuid.optional(),
  excerpts: z.array(z.string().min(1).max(2000)).min(1).max(8),
}).strict().refine(({ excerpts }) =>
  excerpts.every(s => s.trim().length > 0) && new Set(excerpts).size === excerpts.length &&
  excerpts.join('').length <= 2000)
export type InvoiceSuggestionRequest = z.infer<typeof invoiceSuggestionRequestSchema>

export const invoiceSuggestionResultSchema = z.object({
  lines: z.array(z.object({
    sourceIndex: z.number().int().min(0).max(7),
    description: z.string().trim().min(1).max(160),
    quantity: z.number().positive().max(9999999.999).refine(n => Number(n.toFixed(3)) === n).nullable(),
    unit: z.string().min(1).max(32).nullable(),
    unitPriceCents: z.number().int().positive().max(2147483647).nullable(),
    reviewReasons: z.array(z.enum(['CHECK_QUANTITY', 'CHECK_UNIT', 'CHECK_PRICE', 'CHECK_GST', 'POSSIBLE_DUPLICATE'])),
  }).strict()).max(8),
  warnings: z.array(z.enum(['CHECK_SOURCE', 'NOT_BILLABLE', 'POSSIBLE_DUPLICATE'])),
}).strict()
export type InvoiceSuggestionResult = z.infer<typeof invoiceSuggestionResultSchema>

export const invoiceSettingsSchema = z.object({
  hasAbn: z.boolean(), gstRegistered: z.boolean(), acceptedQuotes: z.array(z.object({}).passthrough()).optional(),
  canSuggestInvoiceLines: z.boolean().optional(),
})

export const jobStatusSchema = z.enum([
  'DRAFT', 'UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED', 'CANCELLED',
])

const appointmentTimeZone = z.string().max(80).regex(/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/)
  .refine(zone => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone })
      return true
    } catch { return false }
  }, 'Unknown IANA time zone')
  .describe('IANA appointment zone. Supply scheduledAt as local time with its explicit numeric UTC offset.')
  .optional()

export const jobCreateBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  customerName: z.string().trim().min(1).max(200).optional(),
  customerPhone: z.string().trim().min(5).max(20).optional(),
  customerId: uuid.optional(),
  description: z.string().max(5000).optional(),
  jobType: z.string().max(100).optional(),
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  appointmentTimeZone,
  estimatedDurationMin: z.number().int().positive().max(24 * 60).optional(),
  urgency: z.enum(['EMERGENCY', 'TODAY', 'THIS_WEEK', 'FLEXIBLE']).optional(),
  source: z.enum(['MANUAL', 'PHONE_CALL', 'CUSTOMER_BOOKING', 'REFERRAL', 'WEBSITE']).optional(),
  notes: z.string().max(5000).optional(),
})

export const jobScheduleBodySchema = jobCreateBodySchema.pick({ address: true, scheduledAt: true, estimatedDurationMin: true })
  .required().extend({ appointmentTimeZone, expectedVersion: z.number().int().positive() })

export const jobRescheduleBodySchema = z.object({
  appointmentTimeZone,
  scheduledAt: z.string().datetime({ offset: true }),
  estimatedDurationMin: jobCreateBodySchema.shape.estimatedDurationMin,
  expectedVersion: z.number().int().min(1),
})

export const jobNotesBodySchema = z.object({
  notes: z.string().max(5000),
  // An omitted base is unknown. An empty string means the user saw an empty note.
  baseNotes: z.string().max(5000).optional(),
})

export const jobTransitionBodySchema = z.object({
  status: jobStatusSchema,
  expectedVersion: z.number().int().positive(),
})

export const jobPhotoNameSchema = z.string().regex(/^[a-f0-9]{64}\.(jpg|png)$/)
export const removeJobPhotoResponseSchema = legacySuccessEnvelopeSchema(z.object({
  jobId: uuid,
  name: jobPhotoNameSchema,
}).strict())

const completionSummary = z.string().trim().max(2000).regex(/^[^\u0000\uD800-\uDFFF]*$/u,
  'Use plain text without null characters or incomplete Unicode sequences.')
const completionPhotos = z.array(z.object({
  name: jobPhotoNameSchema,
  kind: z.enum(['before', 'after']),
}).strict()).max(12).superRefine((photos, ctx) => {
  const names = new Set<string>()
  for (const [index, photo] of photos.entries()) {
    if (names.has(photo.name)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [index, 'name'], message: 'Choose each photo only once.' })
    }
    names.add(photo.name)
  }
})

export const jobCompletionProofBodySchema = z.object({
  summary: completionSummary.optional(),
  photos: completionPhotos.default([]),
}).strict().refine(({ summary, photos }) => summary || photos.length > 0, {
  message: 'Describe the work or select at least one uploaded photo.', path: ['summary'],
})
export type JobCompletionProofBody = z.infer<typeof jobCompletionProofBodySchema>

export const jobCompletionProofResponseSchema = legacySuccessEnvelopeSchema(z.object({
  jobId: uuid,
  completedAt: z.string().datetime().nullable(),
  proof: z.object({
    id: uuid,
    summary: completionSummary.min(1).nullable(),
    photos: completionPhotos,
    recordedByProfileId: uuid,
    recordedAt: z.string().datetime(),
  }).strict().nullable(),
}).strict()).strict()
export type JobCompletionProofResponse = z.infer<typeof jobCompletionProofResponseSchema>

export const customerCreateBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(1).max(20),
  email: z.string().trim().email().max(255).nullish(),
  address: z.string().trim().max(500).nullish(),
  suburb: z.string().trim().max(100).nullish(),
  state: z.string().trim().max(3).nullish(),
  postcode: z.string().trim().max(4).nullish(),
  notes: z.string().max(5000).nullish(),
})

export const partnerLeadBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(5).max(20),
  email: z.string().trim().email().max(255).optional(),
  address: z.string().trim().min(1).max(500).optional(),
  message: z.string().trim().min(1).max(4000).optional(),
  source: z.string().trim().max(50).optional(),
})

export const partnerScopesSchema = z.enum([
  'leads:write',
  'jobs:read',
  'invoices:read',
])
export type PartnerScope = z.infer<typeof partnerScopesSchema>

export const PARTNER_EVENT_TYPES = [
  'job.created',
  'job.completed',
  'invoice.paid',
] as const
export type PartnerEventType = (typeof PARTNER_EVENT_TYPES)[number]

export const partnerWebhookPayloadSchema = z.object({
  id: uuid,
  type: z.enum(PARTNER_EVENT_TYPES),
  orgId: uuid,
  occurredAt: z.string().datetime(),
  data: z.record(z.unknown()),
})

// —— Expenses + mobile tax report (ADR-0047 Slice 2) ——

const dayYmd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const ocrSettingsSchema = z.object({ canScan: z.boolean() }).strict()
export const receiptSuggestionSchema = z.object({
  supplier: z.string().trim().min(1).max(200).nullable(),
  spentOn: z.string().date().nullable(),
  amountCents: z.number().int().positive().max(2147483647).nullable(),
  printedGstCents: z.number().int().nonnegative().max(2147483647).nullable(),
  possibleDuplicate: z.boolean(),
}).strict()
export type ReceiptSuggestion = z.infer<typeof receiptSuggestionSchema>

export const expenseCategorySchema = z.enum([
  'MATERIALS', 'TOOLS', 'VEHICLE', 'SUBCONTRACTORS', 'INSURANCE', 'OFFICE', 'OTHER',
])
export type ExpenseCategory = z.infer<typeof expenseCategorySchema>

/** Client sends GST-inclusive total + explicit claimable flag; never client gstCents. */
export const expenseCreateBodySchema = z.object({
  supplier: z.string().trim().min(1).max(200),
  category: expenseCategorySchema.optional(),
  spentOn: z.string().date(),
  amountCents: z.number().int().positive().max(2147483647),
  /** Explicit labelled toggle on the app — required, no hidden default. */
  gstClaimable: z.boolean(),
  jobId: uuid.nullish(),
}).strict()
export type ExpenseCreateBody = z.infer<typeof expenseCreateBodySchema>

export const expenseSchema = z.object({
  id: uuid,
  supplier: z.string(),
  category: expenseCategorySchema,
  hasReceipt: z.boolean(),
  jobTitle: z.string().nullable().optional(),
  spentOn: dayYmd,
  amountCents: z.number().int().nonnegative(),
  gstCents: z.number().int().nonnegative(),
  currency: z.string(),
  jobId: uuid.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type Expense = z.infer<typeof expenseSchema>

export const expenseListResponseSchema = z.object({
  expenses: z.array(expenseSchema),
  nextCursor: z.string().nullable(),
  canWrite: z.boolean(),
})
export type ExpenseListResponse = z.infer<typeof expenseListResponseSchema>

export const expenseCreateResponseSchema = z.object({
  expense: expenseSchema,
})
export type ExpenseCreateResponse = z.infer<typeof expenseCreateResponseSchema>

export const taxReportQuerySchema = z.object({
  period: z.enum(['month', 'quarter', 'year']).default('quarter'),
})
export type TaxReportQuery = z.infer<typeof taxReportQuerySchema>

export const taxReportResponseSchema = z.object({
  period: z.string(),
  from: dayYmd,
  to: dayYmd,
  totals: z.object({
    incomeCents: z.number().int(),
    expensesCents: z.number().int(),
    gstCollectedCents: z.number().int(),
    gstOnExpensesCents: z.number().int(),
    gstBalanceCents: z.number().int(),
  }),
  bas: z.object({
    from: dayYmd,
    to: dayYmd,
    salesInclGstCents: z.number().int(),
    gstCollectedCents: z.number().int(),
    gstOnExpensesCents: z.number().int(),
    basGstToPayCents: z.number().int(),
  }).nullable(),
  exclusions: z.array(z.string()),
  /** True when there are no paid invoices and no (non-deleted) expenses in scope. */
  empty: z.boolean(),
})
export type TaxReportResponse = z.infer<typeof taxReportResponseSchema>
