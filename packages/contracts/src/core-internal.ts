/**
 * Zod contracts for core internal API v2 (ADR-0036).
 * Core validates responses; business parses what it receives.
 */
import { z } from 'zod'
import { calculateFromTotal, offeredGroups, quoteGroups } from '@tradiemate/domain'
export { quoteGroups, quoteGroupNames, quoteAlternatives, quoteDeposit, type QuoteGroup } from '@tradiemate/domain'

const uuid = z.string().uuid()
const isoDateTime = z.string().datetime({ offset: true })
const cursorLimit = z.coerce.number().int().min(1).max(100).default(25)
const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

export const smsPurposeSchema = z.enum([
  'enquiry_reply',
  'quote_nudge',
  'review_request',
  'payment_reminder',
])
export type SmsPurpose = z.infer<typeof smsPurposeSchema>

export const intakeChannelSchema = z.enum(['website', 'panel_manual', 'panel_link', 'missed_call'])
export type IntakeChannel = z.infer<typeof intakeChannelSchema>

export const createJobFromEnquiryBodySchema = z.object({
  enquiryId: uuid,
  customerName: z.string().min(1).max(200),
  customerPhone: z.string().min(5).max(20),
  customerEmail: z.string().email().optional(),
  suburb: z.string().max(100).optional(),
  address: z.string().max(500).optional(),
  message: z.string().min(1).max(5000),
  sourceChannel: z.string().max(50).optional(),
  intakeChannel: intakeChannelSchema.optional(),
  customerId: uuid.optional(),
  createNewCustomer: z.boolean().optional(),
  photoKeys: z.array(z.string().min(1).max(512)).max(20).optional(),
})

export const enquiryQuoteBodySchema = z.object({
  customerId: uuid.optional(),
  createNewCustomer: z.boolean().optional(),
  amountCents: z.number().int().positive().max(999999999),
}).strict().refine(v => !(v.customerId && v.createNewCustomer), 'Choose one customer option')
export type EnquiryQuoteBody = z.infer<typeof enquiryQuoteBodySchema>
export const quoteFromEnquirySchema = createJobFromEnquiryBodySchema.extend({
  amountCents: z.number().int().positive().max(999999999),
})
export type QuoteFromEnquiry = z.infer<typeof quoteFromEnquirySchema>

export const missedCallSchema = z.object({
  id: uuid, name: z.string(), phone: z.string(), suburb: z.string(), message: z.string(),
  preferredTime: z.string(), confirmedAt: isoDateTime,
})
export const missedCallsSchema = z.object({ items: z.array(missedCallSchema), textBackEnabled: z.boolean() })
export const publicComplianceSchema = z.object({
  businessName: z.string(), abn: z.string().nullable(), holder: z.string(),
  documents: z.array(z.object({
    label: z.string(), issuer: z.string().nullable(), number: z.string().nullable(), expiresAt: isoDateTime,
  })),
  timezone: z.string(),
})
export type PublicCompliance = z.infer<typeof publicComplianceSchema>
export const complianceListSchema = z.object({
  profiles: z.array(publicComplianceSchema.extend({
    profileId: uuid, revision: z.string().length(64), linkExpiresAt: isoDateTime.nullable(),
  })),
})
export type ComplianceList = z.infer<typeof complianceListSchema>
export const complianceWriteSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue'), revision: z.string().length(64), days: z.number().int().min(1).max(30).default(30) }).strict(),
  z.object({ action: z.literal('revoke'), revision: z.string().length(64) }).strict(),
])
export type ComplianceWrite = z.infer<typeof complianceWriteSchema>
export const complianceResultSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue'), url: z.string().url(), expiresAt: isoDateTime }),
  z.object({ action: z.literal('revoke') }),
])
export type ComplianceResult = z.infer<typeof complianceResultSchema>

// Only direct destinations. Do not accept arbitrary Google redirects or lookalike hosts.
export function isGoogleReviewUrl(value: string) {
  if (!/^https:\/\//i.test(value) || /[\s\\#]/.test(value)) return false
  try {
    const u = new URL(value)
    if (u.username || u.password || u.port || u.protocol !== 'https:') return false
    const query = [...u.searchParams]
    if (u.hostname === 'search.google.com') return u.pathname === '/local/writereview' &&
      query.length === 1 && query[0][0] === 'placeid' && /^[\w-]+$/.test(query[0][1])
    if (query.some(([key, val]) => !['g_st', 'g_ep', 'g_mp', 'entry', 'hl', 'utm_source', 'share'].includes(key) ||
      !/^[\w.=-]*$/.test(val))) return false
    if (u.hostname === 'g.page') return /^\/(?:r\/)?[\w.-]+\/review\/?$/.test(u.pathname)
    if (u.hostname === 'maps.app.goo.gl') return /^\/[a-zA-Z0-9]+\/?$/.test(u.pathname)
    return ['google.com', 'www.google.com', 'www.google.com.au', 'google.com.au'].includes(u.hostname) &&
      /^\/maps\/place\/[^/]+/.test(u.pathname)
  } catch { return false }
}
const googleReviewUrl = z.string().trim().max(512).refine(isGoogleReviewUrl, 'Use a direct Google review or Google Maps place link.').nullable()
export const reviewSettingsWriteSchema = z.object({
  enabled: z.boolean(), googleReviewUrl, revision: z.number().int().nonnegative(),
}).strict()
export const reviewSettingsSchema = reviewSettingsWriteSchema.extend({
  ready: z.boolean(), timezone: z.string(), pending: z.number().int().nonnegative(),
  submitted: z.number().int().nonnegative(), uncertain: z.number().int().nonnegative(),
})
export type ReviewSettingsWrite = z.infer<typeof reviewSettingsWriteSchema>
export type ReviewSettings = z.infer<typeof reviewSettingsSchema>

export const smsSettingsSchema = z.object({
  enabled: z.boolean(),
  active: z.boolean(),
  revision: z.number().int().nonnegative(),
  timezone: z.string().nullable(),
  reason: z.enum(['configuration', 'request_link', 'timezone', 'preferences', 'paused']).nullable(),
  oneWay: z.boolean(),
}).strict()
export const smsSettingsWriteSchema = z.object({
  enabled: z.boolean(), revision: z.number().int().nonnegative(),
}).strict()
export const smsUnsubscribeSchema = z.object({ token: z.string().min(50).max(350).regex(/^[a-zA-Z0-9_.-]+$/) }).strict()
export const smsStoppedSchema = z.object({ stopped: z.literal(true) }).strict()
export type SmsSettings = z.infer<typeof smsSettingsSchema>
export type SmsSettingsWrite = z.infer<typeof smsSettingsWriteSchema>
export type MissedCalls = z.infer<typeof missedCallsSchema>

export const customerCandidateSchema = z.object({
  id: uuid,
  name: z.string(),
  phone: z.string(),
  suburb: z.string().nullable(),
})

export const orgIntakeLinkSchema = z.object({
  enabled: z.boolean(),
  key: z.string().min(16).max(128).nullable(),
  version: z.number().int().nonnegative(),
  rotatedAt: isoDateTime.nullable(),
})

export const resolveIntakeLinkBodySchema = z.object({
  key: z.string().min(16).max(128),
})

export const resolveIntakeLinkResponseSchema = z.object({
  orgId: uuid,
  orgName: z.string().min(1),
  version: z.number().int().positive(),
})

export const createJobFromEnquiryResponseSchema = z.object({
  jobId: uuid,
  customerId: uuid,
})

export const sendSmsBodySchema = z.object({
  to: z.string().min(5).max(20),
  body: z.string().min(1).max(1600),
  purpose: smsPurposeSchema,
})

export const sendSmsResponseSchema = z.object({
  messageId: z.string().min(1),
})

export const startPaymentBodySchema = z.discriminatedUnion('purpose', [
  z.object({
    purpose: z.literal('invoice'),
    invoiceId: uuid,
  }),
  z.object({
    purpose: z.literal('template'),
    templateId: z.string().min(1).max(120),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
    amountCents: z.number().int().positive().optional(),
  }),
  z.object({
    purpose: z.literal('plan'),
    planCode: z.string().min(1).max(64),
    successUrl: z.string().url(),
    cancelUrl: z.string().url(),
  }),
])

export const startPaymentResponseSchema = z.object({
  clientSecret: z.string().min(1).optional(),
  url: z.string().url().optional(),
}).refine((v) => Boolean(v.clientSecret || v.url), {
  message: 'Either clientSecret or url is required',
})

export const cursorQuerySchema = z.object({
  cursor: uuid.optional(),
  limit: cursorLimit,
})

export const moneyCentsSchema = z.object({
  amountCents: z.number().int(),
  gstCents: z.number().int().optional(),
  gstIncluded: z.boolean().optional(),
})

export const customerSummarySchema = z.object({
  id: uuid,
  name: z.string(),
  phone: z.string(),
  suburb: z.string().nullable(),
  source: z.string(),
  jobsCount: z.number().int().nonnegative(),
  /** `null` when the caller's role may not see money (managers, ADR-0042 D11). Core always sends a number. */
  spentCents: z.number().int().nonnegative().nullable(),
  lastJobAt: isoDateTime.nullable(),
  /**
   * Unpaid balance of sent and overdue invoices, and the overdue part of it (ADR-0042 B2).
   * `null` for roles that may not see money. Optional: older Core omits them.
   */
  owedCents: z.number().int().nullable().optional(),
  overdueCents: z.number().int().nullable().optional(),
})

export const customerDetailSchema = customerSummarySchema.extend({
  email: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
})

// ADR-0156. Core resolves both the customer and the local wall time inside the
// active organisation. Do not accept a caller-selected organisation or actor.
const customerName = z.string().trim().min(1).max(200)
const customerPhone = z.string().trim().max(20).refine(
  (value) => /^\+?[\d(). -]+$/.test(value) && value.replace(/\D/g, '').length >= 5,
  'Enter a phone number with at least five digits.',
)
const address = z.string().trim().min(1).max(500)
export const panelCustomerCreateBodySchema = z.object({
  confirmDuplicate: z.literal(true).optional(),
  name: customerName,
  phone: customerPhone,
  email: z.string().trim().email().max(255).optional(),
  address: address.optional(),
  suburb: z.string().trim().min(1).max(100).optional(),
  notes: z.string().trim().min(1).max(5000).optional(),
}).strict()
export const importPreviewBodySchema = z.object({ csv: z.string().min(1).max(400000) }).strict()
export const customerImportRowSchema = z.object({
  row: z.number().int(), customer: panelCustomerCreateBodySchema.nullable(),
  error: z.string().nullable(), matches: z.array(customerCandidateSchema), repeated: z.boolean(),
})
export const importPreviewSchema = z.object({
  rows: z.array(customerImportRowSchema).max(2000), revision: z.string().length(64),
})
export const importCommitBodySchema = importPreviewBodySchema.extend({
  revision: z.string().length(64),
  decisions: z.array(z.discriminatedUnion('action', [
    z.object({ action: z.literal('skip') }).strict(),
    z.object({ action: z.literal('create') }).strict(),
    z.object({ action: z.literal('update'), customerId: uuid }).strict(),
  ])).min(1).max(2000),
})
export const importResultSchema = z.object({
  created: z.number().int(), updated: z.number().int(), skipped: z.number().int(),
})
export type ImportPreview = z.infer<typeof importPreviewSchema>
export type ImportCommit = z.infer<typeof importCommitBodySchema>
export type ImportResult = z.infer<typeof importResultSchema>

export const panelCustomerCreatedSchema = z.object({ id: uuid })

export const panelJobCreateBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  address,
  day: z.string().date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm'),
  timezone: z.string().trim().min(1).max(100),
  customerId: uuid.optional(),
  customerName: customerName.optional(),
  customerPhone: customerPhone.optional(),
}).strict().refine(
  (job) => job.customerId
    ? job.customerName === undefined && job.customerPhone === undefined
    : !!job.customerName && !!job.customerPhone,
  { path: ['customerId'], message: 'Choose an existing customer or enter a name and phone number.' },
)
export const panelJobCreatedSchema = z.object({ jobId: uuid, customerId: uuid, scheduledAt: isoDateTime })
export type PanelCustomerCreateBody = z.infer<typeof panelCustomerCreateBodySchema>
export type PanelCustomerCreated = z.infer<typeof panelCustomerCreatedSchema>
export type PanelJobCreateBody = z.infer<typeof panelJobCreateBodySchema>
export type PanelJobCreated = z.infer<typeof panelJobCreatedSchema>

export const paymentsSummarySchema = z.object({
  owedCents: z.number().int(),
  overdueCents: z.number().int(),
  paidThisMonthCents: z.number().int(),
  gstCents: z.number().int(),
  nextPayoutCents: z.number().int().nullable(),
  nextPayoutAt: isoDateTime.nullable(),
  /** Counts behind the totals (ADR-0042 B2). Optional: older Core omits them. */
  invoiceCount: z.number().int().nonnegative().optional(),
  owedCount: z.number().int().nonnegative().optional(),
  overdueCount: z.number().int().nonnegative().optional(),
})

export const invoiceListItemSchema = z.object({
  id: uuid,
  number: z.string(),
  status: z.string(),
  totalCents: z.number().int(),
  gstCents: z.number().int(),
  // Older readers can still list invoices. Only enable money actions with a
  // balance confirmed by Core, including partial payments and void invoices.
  paidCents: z.number().int().nonnegative().optional(),
  outstandingCents: z.number().int().nonnegative().optional(),
  jobId: uuid.nullish(),
  customerId: uuid.nullish(),
  customerName: z.string().nullable(),
  dueAt: isoDateTime.nullable(),
  paidAt: isoDateTime.nullable(),
  /** Person on the invoice's job (ADR-0042 B1). Optional: older Core omits it. */
  profileId: uuid.nullable().optional(),
  profileName: z.string().nullable().optional(),
})

export const reportsSummarySchema = z.object({
  period: z.string(),
  revenueCents: z.number().int(),
  jobsCount: z.number().int(),
  averageJobCents: z.number().int(),
  repeatRate: z.number().nullable(),
  weeklyRevenueCents: z.array(z.number().int()),
  basGstCollectedCents: z.number().int(),
  basGstOnExpensesCents: z.number().int(),
  exclusions: z.array(z.string()),
  /** First and last day of the selected period, today for a period to date (ADR-0042 B2). Optional: older Core omits them. */
  from: dayString.optional(),
  to: dayString.optional(),
  /** Paid invoice totals including GST for the selected period, and per week. */
  salesInclGstCents: z.number().int().optional(),
  weeklySalesInclGstCents: z.array(z.number().int()).optional(),
  /**
   * The current BAS quarter to date, whatever period is selected; cash basis (paid invoices).
   * `basGstToPayCents` is signed: negative means a refund. `null` when the business is not
   * GST registered. Replaces `basGstCollectedCents` / `basGstOnExpensesCents` in the Panel.
   */
  bas: z.object({
    from: dayString,
    to: dayString,
    salesInclGstCents: z.number().int(),
    gstCollectedCents: z.number().int(),
    gstOnExpensesCents: z.number().int(),
    basGstToPayCents: z.number().int(),
  }).nullable().optional(),
  /**
   * The previous calendar period cut to the same number of elapsed days (ADR-0042 B4): 1 to 5
   * December compares with 1 to 5 November. `null` when that window had no paid invoices and no
   * completed jobs. Optional: older Core omits it.
   */
  previous: z.object({
    from: dayString,
    to: dayString,
    revenueCents: z.number().int(),
    jobsCount: z.number().int(),
    averageJobCents: z.number().int(),
    repeatRate: z.number().nullable(),
  }).nullable().optional(),
  /**
   * Revenue in the selected period by the person assigned to each invoice's job, on the same basis
   * as `revenueCents`, largest first (ADR-0042 B5). A null person is work with nobody assigned.
   * The items add up to `revenueCents`. Optional: older Core omits it.
   */
  byProfile: z.array(z.object({
    profileId: uuid.nullable(),
    name: z.string().nullable(),
    revenueCents: z.number().int(),
  })).optional(),
})

/** How an invoice was paid, in the Panel's words (ADR-0042 B1). */
export const paymentMethodSchema = z.enum(['card', 'cash', 'bank_transfer', 'other'])
export type PaymentMethod = z.infer<typeof paymentMethodSchema>

/** Kinds Core sends in Overview "needs you" (ADR-0042 D3). */
export const needsAttentionKindSchema = z.enum(['invoice_overdue', 'review_reply', 'quote_stale'])
export type NeedsAttentionKind = z.infer<typeof needsAttentionKindSchema>

export const overviewSchema = z.object({
  money: paymentsSummarySchema.extend({
    keepForBasCents: z.number().int(),
    /** Unpaid balance of invoices due within 30 days, overdue included: money in only (ADR-0042 B2). */
    expectedNext30Cents: z.number().int().optional(),
    expectedNext30Count: z.number().int().nonnegative().optional(),
    /** `paidThisMonthCents - keepForBasCents`, month basis like the tile. */
    afterBasCents: z.number().int().optional(),
    /**
     * Paid invoice totals last month, cut to the same day of the month (ADR-0042 B4). `null` when
     * nothing was paid in that window. "Owed" is a point-in-time figure and has no comparison.
     */
    paidPreviousMonthToDateCents: z.number().int().nullable().optional(),
  }),
  today: z.array(z.object({
    jobId: uuid,
    title: z.string(),
    suburb: z.string().nullable(),
    scheduledAt: isoDateTime.nullable(),
    status: z.string(),
    profileId: uuid.nullable(),
    profileName: z.string().nullable(),
  })),
  needsAttention: z.array(z.object({
    kind: needsAttentionKindSchema,
    id: uuid,
    label: z.string(),
    /** Second line: customer name, amount owing or quote age (ADR-0042 B1). Optional: older Core omits it. */
    detail: z.string().nullable().optional(),
  })),
  recentPayments: z.array(z.object({
    invoiceId: uuid,
    amountCents: z.number().int(),
    paidAt: isoDateTime,
    customerName: z.string().nullable(),
    /** ADR-0042 B1. Optional: older Core omits them. */
    invoiceNumber: z.string().optional(),
    method: paymentMethodSchema.nullable().optional(),
  })),
})

/** Customer and notes on a schedule card (ADR-0042 B1). Optional: older Core omits them. */
const scheduleJobExtras = {
  version: z.number().int().nonnegative().optional(),
  durationMinutes: z.number().int().positive().optional(),
  travel: z.object({
    minutes: z.number().int().nonnegative(),
    gapMinutes: z.number().int(),
    source: z.enum(['route', 'distance']),
    fromSuburb: z.string().nullable(),
  }).optional(),
  customerId: uuid.nullable().optional(),
  customerName: z.string().nullable().optional(),
  customerPhone: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
}

/**
 * Licence and insurance state of a person, by the assignment rule (`blockingDocuments`).
 * `expiring` means a document ends within 60 days. Status only, never document details.
 */
export const licenceStatusSchema = z.enum(['ok', 'expiring', 'blocked', 'none_on_file'])
export type LicenceStatus = z.infer<typeof licenceStatusSchema>

export const schedulePersonSchema = z.object({
  profileId: uuid,
  name: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  licenceStatus: licenceStatusSchema,
  licenceExpiresAt: isoDateTime.nullable(),
})

export const waitingJobSchema = z.object({
  jobId: uuid, version: z.number().int().nonnegative(), title: z.string(),
  suburb: z.string().nullable(), customerName: z.string().nullable(), profileId: uuid.nullable(),
})
export type WaitingJob = z.infer<typeof waitingJobSchema>

export const enquiryJobQuerySchema = z.object({ ids: z.array(uuid).min(1).max(100) }).strict()
export const enquiryJobsSchema = z.array(z.object({
  enquiryId: uuid, jobId: uuid, status: z.string(), scheduledAt: isoDateTime.nullable(),
}))
export type EnquiryJobs = z.infer<typeof enquiryJobsSchema>

export const scheduleResponseSchema = z.object({
  unscheduledJobs: z.array(waitingJobSchema).optional(),
  from: z.string(),
  to: z.string(),
  days: z.array(z.object({
    day: z.string(),
    people: z.array(z.object({
      profileId: uuid,
      name: z.string(),
      jobs: z.array(z.object({
        jobId: uuid,
        title: z.string(),
        suburb: z.string().nullable(),
        status: z.string(),
        scheduledAt: isoDateTime.nullable(),
        ...scheduleJobExtras,
      })),
    })),
  })),
  unassigned: z.array(z.object({
    jobId: uuid,
    title: z.string(),
    suburb: z.string().nullable(),
    scheduledAt: isoDateTime.nullable(),
    status: z.string(),
    ...scheduleJobExtras,
  })),
  /** Every active profile, including people with no jobs in range (ADR-0042 B1). Optional: older Core omits it. */
  people: z.array(schedulePersonSchema).optional(),
})

// ADR-0156. The revision identifies the exact group shown for confirmation.
// Core rechecks eligibility before sending. No phone numbers leave Core here.
// Short display reference only. Selection and authorisation always use the full UUID.
export const quoteReference = (id: string) => 'Q-' + id.replace(/-/g, '').slice(0, 12).toUpperCase()

const nudgeRevision = z.string().trim().min(1).max(128)
export const nudgeQuotesBodySchema = z.object({
  nudgeRevision,
  quoteIds: z.array(uuid).min(1).max(20).refine(ids => new Set(ids).size === ids.length, 'Choose each quote once.'),
}).strict()
export type NudgeQuotesBody = z.infer<typeof nudgeQuotesBodySchema>

const replyBucket = z.object({ decided: z.number().int().nonnegative(), won: z.number().int().nonnegative() })

export const quotesSummarySchema = z.object({
  depositsAvailable: z.boolean().optional(),
  fastReplies: z.object({
    underHour: replyBucket, sameDay: replyBucket, later: replyBucket,
  }).optional(),
  winRate: z.number().nullable(),
  waitingCents: z.number().int(),
  averageReplyHours: z.number().nullable(),
  exclusions: z.array(z.string()),
  /** How many customers "Nudge" would text now (ADR-0042 D6). Optional: older Core omits it. */
  nudgeEligibleCount: z.number().int().min(0).max(20).optional(),
  nudgeRevision: nudgeRevision.optional(),
  nudgeRecipients: z.array(z.object({
    quoteId: uuid, customerName: z.string(), phoneEnding: z.string().regex(/^\d{4}$/),
    reference: z.string().min(1), jobTitle: z.string().min(1), totalCents: z.number().int().nonnegative(),
    startingPrice: z.boolean().optional(), gstCents: z.number().int().nonnegative(), message: z.string().min(1), segments: z.number().int().positive(),
  })).max(20).optional(),
  nudgeUnavailable: z.enum(['setup', 'preferences', 'hours']).optional(),
  gstRegistered: z.boolean().optional(),
  /**
   * ADR-0042 B4. With these fields present, `winRate` and `averageReplyHours` cover the month to
   * date by decision date. Expiry is midnight after the last valid local day.
   * Customer response time requires a confirmed send and an actual decision.
   */
  periodFrom: dayString.optional(),
  periodTo: dayString.optional(),
  /** Quotes sent and still waiting for an answer (the count behind `waitingCents`). */
  waitingCount: z.number().int().nonnegative().optional(),
  /** Average total of quotes accepted in the period; `null` when none were. */
  averageWonCents: z.number().int().nullable().optional(),
  /** The previous month cut to the same day; `null` when nothing was decided in that window. */
  previous: z.object({
    winRate: z.number().nullable(),
    averageReplyHours: z.number().nullable(),
    averageWonCents: z.number().int().nullable(),
  }).nullable().optional(),
  /**
   * Quotes accepted this month to date, by decision date like `winRate` (ADR-0042 B5): how many,
   * their total, and the five largest. The job title falls back to the first quote item.
   */
  won: z.object({
    count: z.number().int().nonnegative(),
    totalCents: z.number().int(),
    items: z.array(z.object({
      quoteId: uuid,
      customerName: z.string().nullable(),
      jobTitle: z.string().nullable(),
      totalCents: z.number().int(),
    })).max(5),
  }).optional(),
})

// The Panel API joins this limited internal projection to Business DB enquiry timestamps.
// Never send the individual outcomes to the browser.
export const internalQuotesSummarySchema = quotesSummarySchema.extend({
  replyTimezone: z.string().optional(),
  replyOutcomes: z.array(z.object({ id: uuid, won: z.boolean(), decidedAt: isoDateTime })).max(500).optional(),
})
export type InternalQuotesSummary = z.infer<typeof internalQuotesSummarySchema>

export const panelQuoteLineSchema = z.object({
  description: z.string().trim().min(1).max(250),
  quantity: z.number().positive().max(99999).refine(n => Number(n.toFixed(3)) === n),
  unitPriceCents: z.number().int().min(0).max(999999999),
  kind: z.enum(['labour', 'material', 'call_out']),
}).strict()

const priceBookBase = z.object({
  name: z.string().trim().min(1).max(250),
  gstIncluded: z.boolean(),
})
const kitLine = panelQuoteLineSchema.extend({ kind: z.enum(['labour', 'material']) })
const priceBookValue = z.discriminatedUnion('itemKind', [
  priceBookBase.extend({
    itemKind: z.enum(['LABOUR', 'MATERIAL']),
    unitPriceCents: panelQuoteLineSchema.shape.unitPriceCents,
  }).strict(),
  priceBookBase.extend({
    itemKind: z.literal('KIT'),
    kitLines: z.array(kitLine).min(2).max(50),
  }).strict(),
])
export const priceBookItemSchema = priceBookValue.refine(item => priceBookTotal(item) <= 2147483647, { message: 'Kit total is too large.' })

export type PriceBookItem = z.infer<typeof priceBookValue>
export type KitLine = z.infer<typeof kitLine>

export function priceBookTotal(item: PriceBookItem): number {
  if (item.itemKind !== 'KIT') return item.unitPriceCents
  // Match Core's per-line rounding with quantities in thousandths.
  return item.kitLines.reduce((sum, line) =>
    sum + Math.round(Math.round(line.quantity * 1000) * line.unitPriceCents / 1000), 0)
}

/** Copy values once. Both document editors expect prices before GST. */
export function priceBookLines(item: PriceBookItem, gstRegistered: boolean): KitLine[] {
  const lines: KitLine[] = item.itemKind === 'KIT' ? item.kitLines : [{
    kind: item.itemKind === 'LABOUR' ? 'labour' : 'material',
    description: item.name, quantity: 1, unitPriceCents: item.unitPriceCents,
  }]
  return lines.map(line => ({
    ...line,
    unitPriceCents: calculateFromTotal(line.unitPriceCents, gstRegistered && item.gstIncluded).subtotal,
  }))
}

export const priceBookQuerySchema = cursorQuerySchema.extend({ q: z.string().trim().max(100).optional() }).strict()
export const priceBookRevisionSchema = z.object({ revision: z.string().regex(/^[a-f0-9]{64}$/) }).strict()
export const priceBookUpdateSchema = priceBookRevisionSchema.extend({ item: priceBookItemSchema })
export const priceBookSavedSchema = z.object({ id: uuid })
export const priceBookEntrySchema = priceBookUpdateSchema.extend({ id: uuid })
export const priceBookPageSchema = z.object({
  items: z.array(priceBookEntrySchema), nextCursor: uuid.nullable(), gstRegistered: z.boolean(),
})
export type PriceBookEntry = z.infer<typeof priceBookEntrySchema>
export type PriceBookPage = z.infer<typeof priceBookPageSchema>
export type PriceBookQuery = z.infer<typeof priceBookQuerySchema>
export type PriceBookUpdate = z.infer<typeof priceBookUpdateSchema>

// Choice metadata belongs to the quote only, never to invoice inputs or nested kit lines.
const quoteOfferLineSchema = panelQuoteLineSchema.extend({
  optionGroup: z.enum(quoteGroups).optional(),
  isOptional: z.boolean().optional(),
})

const depositFields = {
  depositCents: z.number().int().min(0).max(2147483647).optional(),
  depositPercentBps: z.number().int().min(1).max(10000).nullish(),
}
export const publicQuoteSchema = z.object({
  ...depositFields,
  depositPaid: z.boolean().optional(),
  balanceCents: z.number().int().nonnegative().optional(),
  businessName: z.string(),
  validUntil: dayString,
  status: z.enum(['sent', 'accepted', 'declined']),
  totalCents: z.number().int(),
  gstCents: z.number().int(),
  gstRegistered: z.boolean().optional(),
  items: z.array(quoteOfferLineSchema.extend({ lineTotalCents: z.number().int() })).min(1).max(50),
}).strict()

export const quoteDecisionSchema = z.object({
  expectedDepositCents: z.number().int().positive().optional(),
  decision: z.enum(['accepted', 'declined']),
  selection: z.object({
    optionGroup: z.enum(quoteGroups).optional(),
    optionalIndexes: z.array(z.number().int().min(0).max(49)).max(50),
    expectedTotalCents: z.number().int().positive().max(2147483647),
  }).strict().optional(),
}).strict()
export type QuoteDecision = z.infer<typeof quoteDecisionSchema>

export const panelQuoteDraftSchema = z.object({
  ...depositFields,
  customerId: uuid,
  jobId: uuid.nullish(),
  items: z.array(quoteOfferLineSchema).min(1).max(50),
}).strict().superRefine(({ items, depositCents, depositPercentBps }, ctx) => {
  if (depositCents && depositPercentBps) {
    ctx.addIssue({ code: 'custom', path: ['depositCents'], message: 'Choose a fixed amount or percentage.' })
  }
  const groups = offeredGroups(items)
  if (groups.length === 1 || items.every(item => item.isOptional) || items.some(item => item.isOptional && item.optionGroup)) {
    ctx.addIssue({ code: 'custom', path: ['items'], message: 'Offer at least two packages or include required work without packages.' })
  }
})

export const panelQuoteShareSchema = z.object({ updatedAt: isoDateTime }).strict()
export const panelQuoteSendSchema = panelQuoteShareSchema.extend({ autoNudgeEnabled: z.boolean().optional() })
export const panelQuoteSentSchema = z.object({ id: uuid, sentAt: isoDateTime })
export const panelQuoteUpdateSchema = panelQuoteShareSchema.extend({ draft: panelQuoteDraftSchema })
export const panelQuoteSavedSchema = z.object({ id: uuid, updatedAt: isoDateTime })
export const panelQuoteDetailSchema = panelQuoteSavedSchema.extend({
  ...depositFields,
  depositPaid: z.boolean().optional(),
  depositsAvailable: z.boolean().optional(),
  autoNudgeEnabled: z.boolean().optional(),
  autoNudgeAvailable: z.boolean().optional(),
  status: z.enum(['draft', 'sent', 'accepted', 'declined', 'expired']),
  customerId: uuid,
  customerName: z.string(),
  jobId: uuid.nullable(),
  jobTitle: z.string().nullish(),
  fromEnquiry: z.boolean().optional(),
  sentAt: isoDateTime.nullish(),
  nudgeCount: z.number().int().min(0).max(2).optional(),
  jobStatus: z.string().nullish(),
  jobScheduledAt: isoDateTime.nullish(),
  validUntil: dayString.nullable(),
  createdAt: isoDateTime.optional(),
  totalCents: z.number().int(),
  gstCents: z.number().int(),
  gstRegistered: z.boolean().optional(),
  items: z.array(quoteOfferLineSchema.extend({ lineTotalCents: z.number().int().optional() }).strip()).min(1).max(50),
})

// Only the explicit share action may return a document link. Keep the
// fragment out of persisted saves, quote details and summary responses.
function documentLink(path: '/quote' | '/invoice') {
  return z.string().url().refine(value => {
    try {
      const url = new URL(value)
      const local = /^(?:localhost\.?|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)$/.test(url.hostname)
      return (url.protocol === 'https:' || (url.protocol === 'http:' && local)) && url.pathname === path
        && !url.search && !url.username && !url.password && url.hash.length > 1
    } catch { return false }
  })
}
export const panelQuoteLinkSchema = z.object({ url: documentLink('/quote'), validUntil: dayString })

export type PanelQuoteDraft = z.infer<typeof panelQuoteDraftSchema>
export type PanelQuoteShare = z.infer<typeof panelQuoteShareSchema>
export type PanelQuoteUpdate = z.infer<typeof panelQuoteUpdateSchema>
export type PanelQuoteSaved = z.infer<typeof panelQuoteSavedSchema>
export type PanelQuoteDetail = z.infer<typeof panelQuoteDetailSchema>
export type PanelQuoteLink = z.infer<typeof panelQuoteLinkSchema>

export const quoteStateSchema = z.enum(['draft', 'notOpened', 'opened', 'accepted', 'declined', 'expired'])
export const quoteListItemSchema = z.object({
  id: uuid,
  customerName: z.string().nullable(),
  state: quoteStateSchema,
  startingPrice: z.boolean().optional(),
  jobId: uuid.nullish(),
  validUntil: dayString.nullish(),
  totalCents: z.number().int(),
  openedCount: z.number().int(),
  sentAt: isoDateTime.nullable(),
  lastOpenedAt: isoDateTime.nullable(),
  /** ADR-0042 B1. Optional: older Core omits them. Job title falls back to the first quote item. */
  customerId: uuid.optional(),
  jobTitle: z.string().nullable().optional(),
  suburb: z.string().nullable().optional(),
})

export const reviewsSummarySchema = z.object({
  averageRating: z.number().nullable(),
  count: z.number().int(),
  needsReplyCount: z.number().int(),
  /** Review counts for 5, 4, 3, 2 and 1 stars, over all reviews (ADR-0042 B1). Optional: older Core omits it. */
  distribution: z.tuple([
    z.number().int().nonnegative(), z.number().int().nonnegative(), z.number().int().nonnegative(),
    z.number().int().nonnegative(), z.number().int().nonnegative(),
  ]).optional(),
  /** Reviews per person on the reviewed job, for the tradie filter (ADR-0042 B1). */
  byProfile: z.array(z.object({ profileId: uuid, name: z.string(), count: z.number().int().nonnegative() })).optional(),
})

export const reviewListItemSchema = z.object({
  id: uuid,
  rating: z.number().int().min(1).max(5),
  body: z.string().nullable(),
  customerName: z.string().nullable(),
  reply: z.string().nullable(),
  createdAt: isoDateTime,
  profileId: uuid.nullable(),
  /** From the reviewed job (ADR-0042 B1). Optional: older Core omits them. */
  profileName: z.string().nullable().optional(),
  suburb: z.string().nullable().optional(),
  jobTitle: z.string().nullable().optional(),
})

/**
 * One row of a customer's history: a job and its invoice (ADR-0042 B1).
 * Core always sends amounts; Business sends `null` amounts to roles that may not see money.
 */
export const customerJobSchema = z.object({
  jobId: uuid,
  title: z.string(),
  status: z.string(),
  scheduledAt: isoDateTime.nullable(),
  completedAt: isoDateTime.nullable(),
  invoice: z.object({
    id: uuid.optional(),
    number: z.string(),
    status: z.string(),
    totalCents: z.number().int().nullable(),
    owedCents: z.number().int().nullable(),
  }).nullable(),
})

export const dayStringSchema = dayString

export const reportPeriodSchema = z.enum(['week', 'month', 'quarter', 'year'])
export type ReportPeriod = z.infer<typeof reportPeriodSchema>

export const invoiceStatusFilterSchema = z.enum(['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID'])

export const invoiceJobsQuerySchema = cursorQuerySchema.extend({
  q: z.string().trim().min(1).max(200).optional(),
})
export const panelInvoiceJobSchema = z.object({
  jobId: uuid, title: z.string(), customerId: uuid, customerName: z.string(), invoiceId: uuid.nullable(),
})
export const panelInvoiceJobDetailSchema = panelInvoiceJobSchema.extend({
  hasAbn: z.boolean(),
  gstRegistered: z.boolean(),
  acceptedQuotes: z.array(z.object({
    id: uuid, totalCents: z.number().int(), gstCents: z.number().int(),
    createdAt: isoDateTime.optional(),
    items: z.array(panelQuoteLineSchema.extend({ lineTotalCents: z.number().int() }).strip()).min(1),
  })),
})
export const panelInvoicePreviewBodySchema = z.object({
  jobId: uuid,
  customerId: uuid,
  quoteId: uuid.optional(),
  expectedGstRegistered: z.boolean(),
  items: z.array(panelQuoteLineSchema.omit({ kind: true })).min(1).max(100),
}).strict()
export const panelInvoicePreviewSchema = z.object({
  subtotalCents: z.number().int(), gstCents: z.number().int(), totalCents: z.number().int(),
})
export const panelInvoiceCreateBodySchema = panelInvoicePreviewBodySchema.extend({
  expectedTotalCents: z.number().int().nonnegative(),
})
export const panelInvoiceSavedSchema = z.object({ id: uuid })
export const panelInvoiceDetailSchema = invoiceListItemSchema.extend({
  status: invoiceStatusFilterSchema,
  jobId: uuid.nullable(),
  jobTitle: z.string().nullable(),
  customerId: uuid.nullable(),
  quoteId: uuid.nullish(),
  approvedLineCount: z.number().int().nonnegative().optional(),
  subtotalCents: z.number().int(),
  paidCents: z.number().int().nonnegative(),
  outstandingCents: z.number().int().nonnegative(),
  issuedAt: isoDateTime,
  sentAt: isoDateTime.nullable(),
  items: z.array(z.object({
    description: z.string(), quantity: z.number().positive(),
    unitPriceCents: z.number().int(), lineTotalCents: z.number().int(),
  })),
})
// Issued receipts can be shared with a zero balance, never reminded.
export const panelInvoiceActionSchema = z.object({ expectedOutstandingCents: z.number().int().nonnegative() }).strict()
export const remindInvoiceBodySchema = panelInvoiceActionSchema.extend({ expectedOutstandingCents: z.number().int().positive() })
export const panelInvoiceLinkSchema = z.object({ url: documentLink('/invoice'), expiresAt: isoDateTime })
export type InvoiceJobsQuery = z.infer<typeof invoiceJobsQuerySchema>
export type PanelInvoiceJob = z.infer<typeof panelInvoiceJobSchema>
export type PanelInvoiceJobDetail = z.infer<typeof panelInvoiceJobDetailSchema>
export type PanelInvoicePreviewBody = z.infer<typeof panelInvoicePreviewBodySchema>
export type PanelInvoicePreview = z.infer<typeof panelInvoicePreviewSchema>
export type PanelInvoiceCreateBody = z.infer<typeof panelInvoiceCreateBodySchema>
export type PanelInvoiceSaved = z.infer<typeof panelInvoiceSavedSchema>
export type PanelInvoiceDetail = z.infer<typeof panelInvoiceDetailSchema>
export type PanelInvoiceAction = z.infer<typeof panelInvoiceActionSchema>
export type PanelInvoiceLink = z.infer<typeof panelInvoiceLinkSchema>
export type RemindInvoiceBody = z.infer<typeof remindInvoiceBodySchema>

/** `owing=true` keeps customers with an unpaid balance; filtered by Core so paging stays correct (ADR-0042 B2). */
export const listCustomersQuerySchema = cursorQuerySchema.extend({
  q: z.string().trim().min(1).max(200).optional(),
  owing: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
})

export const listInvoicesQuerySchema = cursorQuerySchema.extend({
  status: invoiceStatusFilterSchema.optional(),
})

export const reportsQuerySchema = z.object({
  period: reportPeriodSchema.default('month'),
  from: dayStringSchema.optional(),
})

export const scheduleQuerySchema = z.object({
  from: dayStringSchema,
  to: dayStringSchema,
})

export const listQuotesQuerySchema = cursorQuerySchema.extend({
  state: quoteStateSchema.optional(),
})

export const listReviewsQuerySchema = cursorQuerySchema.extend({
  needsReply: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  profileId: uuid.optional(),
})

export const updateCustomerNotesBodySchema = z.object({
  notes: z.string().max(5000),
})

export const overlapSchema = z.object({
  revision: z.string().length(64), count: z.number().int().positive(),
  title: z.string(), scheduledAt: isoDateTime, durationMinutes: z.number().int().positive(),
})
export const assignmentResultSchema = z.object({
  ok: z.literal(true),
  review: z.object({
    overlap: overlapSchema.optional(),
    sms: z.object({
      revision: z.string(), text: z.string(), suffix: z.string(), segments: z.number().int().positive(),
    }).optional(),
  }).optional(),
  notification: z.enum(['submitted', 'not_sent', 'unknown']).optional(),
})
export type AssignmentResult = z.infer<typeof assignmentResultSchema>

export const scheduleJobBodySchema = z.object({
  overrideRevision: z.string().length(64).optional(),
  profileId: uuid,
  day: z.string().date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone: z.string().trim().min(1).max(100),
  expectedVersion: z.number().int().min(0).max(2147483647),
}).strict()
export type ScheduleJobBody = z.infer<typeof scheduleJobBodySchema>

export const assignmentPreviewBodySchema = scheduleJobBodySchema.omit({ overrideRevision: true })

// Existing clients move only the day and person, preserving local time.
export const assignJobBodySchema = scheduleJobBodySchema.partial().extend({
  profileId: uuid,
  day: dayStringSchema,
  notifyCustomer: z.boolean().optional(),
  smsRevision: z.string().min(1).max(100).optional(),
}).strict().refine(b => {
  if (!!b.notifyCustomer !== !!b.smsRevision) return false
  if (b.notifyCustomer || b.time || b.timezone || b.overrideRevision || b.expectedVersion !== undefined)
    return !!b.time && !!b.timezone && b.expectedVersion !== undefined
  return !b.smsRevision
}, 'Check the appointment and preview the message before sending.')

export const replyToReviewBodySchema = z.object({
  reply: z.string().trim().min(1).max(2000),
})

export const okResponseSchema = z.object({ ok: z.literal(true) })

export const nudgeQuotesResponseSchema = z.object({
  nudged: z.number().int().min(0).max(20),
})

export const remindInvoiceResponseSchema = z.object({
  messageId: z.string().min(1),
})

export const panelProfileSchema = z.object({
  id: uuid,
  orgId: uuid,
  orgName: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  displayName: z.string(),
})

export const panelContextResponseSchema = z.object({
  profiles: z.array(panelProfileSchema),
  timezone: z.string().nullish(),
  /** Name of the organisation for the `profileId` query param, when it belongs to the account. */
  orgName: z.string().nullable(),
})

export const cursorPageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: uuid.nullable(),
  })

export type CreateJobFromEnquiryBody = z.infer<typeof createJobFromEnquiryBodySchema>
export type CreateJobFromEnquiryResponse = z.infer<typeof createJobFromEnquiryResponseSchema>
export type CustomerCandidate = z.infer<typeof customerCandidateSchema>
export type OrgIntakeLink = z.infer<typeof orgIntakeLinkSchema>
export type ResolveIntakeLinkBody = z.infer<typeof resolveIntakeLinkBodySchema>
export type ResolveIntakeLinkResponse = z.infer<typeof resolveIntakeLinkResponseSchema>
export type SendSmsBody = z.infer<typeof sendSmsBodySchema>
export type SendSmsResponse = z.infer<typeof sendSmsResponseSchema>
export type StartPaymentBody = z.infer<typeof startPaymentBodySchema>
export type StartPaymentResponse = z.infer<typeof startPaymentResponseSchema>
export type CustomerSummary = z.infer<typeof customerSummarySchema>
export type CustomerDetail = z.infer<typeof customerDetailSchema>
export type PaymentsSummary = z.infer<typeof paymentsSummarySchema>
export type InvoiceListItem = z.infer<typeof invoiceListItemSchema>
export type ReportsSummary = z.infer<typeof reportsSummarySchema>
export type Overview = z.infer<typeof overviewSchema>
export type ScheduleResponse = z.infer<typeof scheduleResponseSchema>
export type QuotesSummary = z.infer<typeof quotesSummarySchema>
export type QuoteListItem = z.infer<typeof quoteListItemSchema>
export type ReviewsSummary = z.infer<typeof reviewsSummarySchema>
export type ReviewListItem = z.infer<typeof reviewListItemSchema>
export type CustomerJob = z.infer<typeof customerJobSchema>
export type SchedulePerson = z.infer<typeof schedulePersonSchema>
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>
export type ReportsQuery = z.infer<typeof reportsQuerySchema>
export type ScheduleQuery = z.infer<typeof scheduleQuerySchema>
export type ListQuotesQuery = z.infer<typeof listQuotesQuerySchema>
export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>
export type AssignJobBody = z.infer<typeof assignJobBodySchema>
export type PanelProfile = z.infer<typeof panelProfileSchema>
export type PanelContextResponse = z.infer<typeof panelContextResponseSchema>

// ADR-0173. This allowlist is independent of the owner invoice schema.
export const receivablesQuerySchema = cursorQuerySchema.extend({ overdue: z.literal('true').optional() }).strict()
export const receivablesSchema = cursorPageSchema(z.object({
  id: uuid, number: z.string(), customerName: z.string().nullable(), owedCents: z.number().int().positive(),
  dueAt: isoDateTime.nullable(), overdue: z.boolean(), lastRemindedAt: isoDateTime.nullable(),
  canRemind: z.boolean(),
}))
export type ReceivablesQuery = z.infer<typeof receivablesQuerySchema>
export type Receivables = z.infer<typeof receivablesSchema>

const workView = z.enum(['due', 'quiet', 'history', 'drafts'])
export const repeatQuerySchema = z.object({
  view: workView, q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
}).strict()
const workRow = z.object({
  id: uuid, title: z.string(), customer: z.string(), lastOn: dayString, dueOn: dayString.nullable(),
  service: z.string().nullable(), days: z.number().int().positive().nullable(),
  phoneSuffix: z.string().nullable(), revision: z.string().length(64),
  canDraft: z.boolean(), state: z.enum(['ready', 'stopped', 'no_consent', 'unavailable', 'quiet_hours',
    'not_mobile', 'sent', 'pending', 'recent', 'draft', 'history']),
  sms: z.string().nullable(), segments: z.number().int().nonnegative(),
})
export const repeatBoardSchema = z.object({
  rows: z.array(workRow), hasMore: z.boolean(), today: dayString, timezone: z.string(),
})
const selectedWork = z.array(z.object({ id: uuid, revision: z.string().length(64) }).strict())
  .min(1).max(20).refine(rows => new Set(rows.map(r => r.id)).size === rows.length)
const repeatBatch = { view: z.enum(['due', 'quiet']), rows: selectedWork }
export const repeatActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cycle'), id: uuid, revision: z.string().length(64),
    cycle: z.object({ service: z.string().trim().min(1).max(80).regex(/^[^\x00-\x1f]+$/),
      days: z.number().int().min(1).max(3650) }).strict().nullable() }).strict(),
  z.object({ action: z.literal('schedule'), id: uuid, revision: z.string().length(64) }).strict(),
  z.object({ action: z.literal('draft'), ...repeatBatch }).strict(),
  z.object({ action: z.literal('sms'), ...repeatBatch }).strict(),
])
export const repeatResultSchema = z.object({
  changed: z.number().int().nonnegative(), uncertain: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
})
export type RepeatQuery = z.infer<typeof repeatQuerySchema>
export type RepeatRow = z.infer<typeof workRow>
export type RepeatBoard = z.infer<typeof repeatBoardSchema>
export type RepeatAction = z.infer<typeof repeatActionSchema>
export type RepeatResult = z.infer<typeof repeatResultSchema>

// ADR-0173 Wave 4: Owner-only Insights (Profitability by job type, Suburbs) & Monday Morning Digest.
export const insightsPeriodSchema = z.enum(['month', 'quarter', 'year'])
export const insightsQuerySchema = z.object({
  period: insightsPeriodSchema.default('quarter'),
}).strict()

export const insightsProfitabilityRowSchema = z.object({
  jobTypeId: uuid.nullable(),
  name: z.string(),
  jobsCount: z.number().int().nonnegative(),
  revenueCents: z.number().int(),
  recordedCostCents: z.number().int().nonnegative(),
  grossMarginCents: z.number().int(),
  grossMarginPct: z.number().nullable(),
  avgQuotedMinutes: z.number().int().nonnegative().nullable(),
  avgActualMinutes: z.number().int().nonnegative().nullable(),
  incompleteCostCount: z.number().int().nonnegative(),
  incompleteTimeCount: z.number().int().nonnegative(),
})

export const insightsProfitabilitySchema = z.object({
  period: insightsPeriodSchema,
  from: dayString,
  to: dayString,
  timezone: z.string(),
  summary: z.object({
    revenueCents: z.number().int(),
    recordedCostCents: z.number().int().nonnegative(),
    grossMarginCents: z.number().int(),
    grossMarginPct: z.number().nullable(),
    jobsCount: z.number().int().nonnegative(),
    jobsWithCostCount: z.number().int().nonnegative(),
    jobsWithTimeCount: z.number().int().nonnegative(),
    incompleteCostCount: z.number().int().nonnegative(),
    incompleteTimeCount: z.number().int().nonnegative(),
  }),
  byJobType: z.array(insightsProfitabilityRowSchema),
})

export const insightsSuburbRowSchema = z.object({
  suburb: z.string(),
  jobsCount: z.number().int().nonnegative(),
  revenueCents: z.number().int(),
  avgJobCents: z.number().int().nullable(),
  avgTravelMinutes: z.number().int().nonnegative().nullable(),
  avgActualMinutes: z.number().int().nonnegative().nullable(),
  incompleteTimeCount: z.number().int().nonnegative(),
})

export const insightsSuburbsSchema = z.object({
  period: insightsPeriodSchema,
  from: dayString,
  to: dayString,
  timezone: z.string(),
  suburbs: z.array(insightsSuburbRowSchema),
  unassignedSuburbJobsCount: z.number().int().nonnegative(),
})

export const digestPriorityKindSchema = z.enum([
  'overdue_invoices',
  'stale_quotes',
  'expiring_licences',
  'repeat_due',
])

export const mondayDigestPrioritySchema = z.object({
  id: z.string(),
  kind: digestPriorityKindSchema,
  title: z.string(),
  detail: z.string(),
  actionLabel: z.string(),
  href: z.string(),
})

export const mondayDigestSchema = z.object({
  weekStart: dayString,
  weekEnd: dayString,
  timezone: z.string(),
  generatedAt: isoDateTime,
  summary: z.object({
    paidLastWeekCents: z.number().int(),
    jobsCompletedLastWeek: z.number().int().nonnegative(),
    estimatedBasSetAsideCents: z.number().int().nullable(),
    overdueCents: z.number().int().nonnegative(),
    overdueCount: z.number().int().nonnegative(),
  }),
  basNote: z.string(),
  priorities: z.array(mondayDigestPrioritySchema).max(3),
})

export type InsightsPeriod = z.infer<typeof insightsPeriodSchema>
export type InsightsQuery = z.infer<typeof insightsQuerySchema>
export type InsightsProfitabilityRow = z.infer<typeof insightsProfitabilityRowSchema>
export type InsightsProfitability = z.infer<typeof insightsProfitabilitySchema>
export type InsightsSuburbRow = z.infer<typeof insightsSuburbRowSchema>
export type InsightsSuburbs = z.infer<typeof insightsSuburbsSchema>
export type MondayDigestPriority = z.infer<typeof mondayDigestPrioritySchema>
export type MondayDigest = z.infer<typeof mondayDigestSchema>

// ADR-0176 Stage 2: Owner-only Org Settings (default invoice payment terms) & 12-Month Immutable Activity Log.
export const invoiceDueDaysSchema = z.union([z.literal(7), z.literal(14), z.literal(30)])
export type InvoiceDueDays = z.infer<typeof invoiceDueDaysSchema>

export const orgSettingsSchema = z.object({
  orgId: uuid,
  name: z.string(),
  abn: z.string().nullable(),
  abnVerified: z.boolean(),
  gstRegistered: z.boolean(),
  timezone: z.string(),
  publicPhone: z.string().nullable(),
  publicAddress: z.string().nullable(),
  defaultInvoiceDueDays: invoiceDueDaysSchema,
  settingsRevision: z.number().int().nonnegative(),
})

export const orgSettingsUpdateSchema = z.object({
  defaultInvoiceDueDays: invoiceDueDaysSchema,
  revision: z.number().int().nonnegative(),
}).strict()

export const activityCursorSchema = z.string().trim().min(1).max(200)
export const activityLogQuerySchema = z.object({
  cursor: activityCursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict()

export const activityLogEntrySchema = z.object({
  id: uuid,
  at: isoDateTime,
  actorName: z.string(),
  actorRole: z.enum(['owner', 'manager', 'tradie']).nullable(),
  action: z.string(),
  entity: z.string(),
  entityId: uuid.nullable(),
  summary: z.string(),
  source: z.enum(['app', 'panel', 'website', 'webhook', 'worker']),
  outcome: z.literal('recorded'),
})

export const activityLogPageSchema = z.object({
  items: z.array(activityLogEntrySchema),
  nextCursor: activityCursorSchema.nullable(),
  retentionMonths: z.literal(12),
  windowFrom: isoDateTime,
  timezone: z.string(),
})

export type OrgSettings = z.infer<typeof orgSettingsSchema>
export type OrgSettingsUpdate = z.infer<typeof orgSettingsUpdateSchema>
export type ActivityLogQuery = z.infer<typeof activityLogQuerySchema>
export type ActivityLogEntry = z.infer<typeof activityLogEntrySchema>
export type ActivityLogPage = z.infer<typeof activityLogPageSchema>

// ADR-0175: Team & Licences directory, SMS invites, 24h Join Code, role changes & safe removal.
export const teamAssignableRoleSchema = z.enum(['manager', 'tradie'])
export type TeamAssignableRole = z.infer<typeof teamAssignableRoleSchema>

export const teamMemberSchema = z.object({
  profileId: uuid,
  displayName: z.string(),
  role: z.enum(['owner', 'manager', 'tradie']),
  tradeType: z.string().nullable(),
  licenceStatus: licenceStatusSchema,
  licenceExpiresAt: isoDateTime.nullable(),
  sharedDocCount: z.number().int().nonnegative(),
  expiringSoonCount: z.number().int().nonnegative(),
  expiredCount: z.number().int().nonnegative(),
  jobsThisWeek: z.number().int().nonnegative(),
  openJobsCount: z.number().int().nonnegative(),
  inProgressJobsCount: z.number().int().nonnegative(),
  joinedAt: isoDateTime,
  isSelf: z.boolean(),
})

export const teamInviteItemSchema = z.object({
  id: uuid,
  displayName: z.string().nullable(),
  phoneEnding: z.string().nullable(),
  role: teamAssignableRoleSchema,
  expiresAt: isoDateTime,
  createdAt: isoDateTime,
})

export const teamJoinCodeStatusSchema = z.object({
  active: z.boolean(),
  expiresAt: isoDateTime.nullable(),
  version: z.number().int().nonnegative(),
})

export const teamDirectorySchema = z.object({
  orgId: uuid,
  orgName: z.string(),
  timezone: z.string(),
  seatLimit: z.number().int().positive().nullable(),
  activeCount: z.number().int().nonnegative(),
  members: z.array(teamMemberSchema),
  invites: z.array(teamInviteItemSchema),
  joinCode: teamJoinCodeStatusSchema.nullable(),
})

export const teamCreateInviteBodySchema = z.object({
  phone: z.string().trim().min(8).max(24),
  role: teamAssignableRoleSchema,
  displayName: z.string().trim().max(80).optional(),
}).strict()

export const teamJoinCodeActionBodySchema = z.object({
  action: z.enum(['rotate', 'revoke']),
}).strict()

export const teamJoinCodeResultSchema = z.object({
  active: z.boolean(),
  code: z.string().regex(/^[A-Z2-9]{6}$/).nullable(),
  expiresAt: isoDateTime.nullable(),
  version: z.number().int().nonnegative(),
})

export const teamRoleChangeBodySchema = z.object({
  role: teamAssignableRoleSchema,
}).strict()

export const teamRemoveResultSchema = z.object({
  ok: z.literal(true),
  unassignedCount: z.number().int().nonnegative(),
  handoverInProgressCount: z.number().int().nonnegative(),
  revokedSessionsCount: z.number().int().nonnegative(),
})

export type TeamMember = z.infer<typeof teamMemberSchema>
export type TeamInviteItem = z.infer<typeof teamInviteItemSchema>
export type TeamJoinCodeStatus = z.infer<typeof teamJoinCodeStatusSchema>
export type TeamDirectory = z.infer<typeof teamDirectorySchema>
export type TeamCreateInviteBody = z.infer<typeof teamCreateInviteBodySchema>
export type TeamJoinCodeActionBody = z.infer<typeof teamJoinCodeActionBodySchema>
export type TeamJoinCodeResult = z.infer<typeof teamJoinCodeResultSchema>
export type TeamRoleChangeBody = z.infer<typeof teamRoleChangeBodySchema>
export type TeamRemoveResult = z.infer<typeof teamRemoveResultSchema>
