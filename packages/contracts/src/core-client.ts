import type { StorefrontSnapshot } from './events'
import type { EntitlementKey } from '@tradiemate/domain'
import type {
  RepeatAction, RepeatBoard, RepeatQuery, RepeatResult, ReceivablesQuery, Receivables,
  InsightsQuery, InsightsProfitability, InsightsSuburbs, MondayDigest,
  OrgSettings, OrgSettingsUpdate, ActivityLogQuery, ActivityLogPage,
  TeamDirectory, TeamCreateInviteBody, TeamInviteItem, TeamJoinCodeActionBody,
  TeamJoinCodeResult, TeamRoleChangeBody, TeamRemoveResult,
  ComplianceList, ComplianceWrite, ComplianceResult, ReviewSettings, ReviewSettingsWrite,
  SmsSettings, SmsSettingsWrite, QuoteFromEnquiry, MissedCalls, ImportPreview, ImportCommit, ImportResult,
  CreateJobFromEnquiryBody,
  CreateJobFromEnquiryResponse,
  OrgIntakeLink,
  ResolveIntakeLinkResponse,
  SendSmsBody,
  SendSmsResponse,
  StartPaymentBody,
  StartPaymentResponse,
  CustomerSummary,
  CustomerDetail,
  CustomerJob,
  PaymentsSummary,
  InvoiceListItem,
  ReportsSummary,
  Overview,
  ScheduleResponse, ScheduleJobBody, AssignJobBody, AssignmentResult, EnquiryJobs,
  InternalQuotesSummary,
  QuoteListItem,
  ReviewsSummary,
  ReviewListItem,
  PanelContextResponse,
  PanelCustomerCreateBody,
  PanelCustomerCreated,
  PanelJobCreateBody,
  PanelJobCreated,
  PriceBookQuery, PriceBookItem, PriceBookUpdate, PriceBookPage,
  PanelQuoteDraft,
  PanelQuoteUpdate,
  PanelQuoteShare,
  PanelQuoteSaved,
  PanelQuoteDetail,
  PanelQuoteLink,
  NudgeQuotesBody,
  PanelInvoiceJob,
  PanelInvoiceJobDetail,
  PanelInvoicePreviewBody,
  PanelInvoicePreview,
  PanelInvoiceCreateBody,
  PanelInvoiceSaved,
  PanelInvoiceDetail,
  PanelInvoiceAction,
  PanelInvoiceLink,
  RemindInvoiceBody,
} from './core-internal'

/**
 * Client for calling the core internal API from the business service (ADR-0006 / ADR-0036).
 * Business never reads core tables; every call is org-scoped via `/internal/orgs/:orgId/...`.
 */

export type OrgEntitlements = {
  orgId: string
  version: number
  flags: Partial<Record<EntitlementKey, boolean | number>> & Record<string, boolean | number>
}

export type SendSmsInput = SendSmsBody & { orgId: string; idempotencyKey: string }
export type CreateJobFromEnquiryInput = CreateJobFromEnquiryBody & { orgId: string; idempotencyKey: string; actorProfileId?: string }
export type StartPaymentInput = StartPaymentBody & { orgId: string; idempotencyKey: string }

/** Optional audit context forwarded as X-Actor-Profile-Id / X-Request-Id. */
export type CoreCallContext = { actorProfileId?: string; requestId?: string }

export type SwitchProfileInput = {
  kind: 'cookie' | 'bearer'
  credential: string
  profileId: string
}

export type CustomerSummaryDto = CustomerSummary
export type CustomerDetailDto = CustomerDetail
export type CustomerJobDto = CustomerJob
export type PaymentsSummaryDto = PaymentsSummary
export type InvoiceListItemDto = InvoiceListItem
export type ReportsSummaryDto = ReportsSummary
export type OverviewDto = Overview
export type ScheduleResponseDto = ScheduleResponse
export type QuotesSummaryDto = InternalQuotesSummary
export type QuoteListItemDto = QuoteListItem
export type ReviewsSummaryDto = ReviewsSummary
export type ReviewListItemDto = ReviewListItem
export type CursorPage<T> = { items: T[]; nextCursor: string | null }

export interface CoreApiClient {
  /** GET /internal/orgs/:id/entitlements — source of truth for plan entitlements. */
  getOrgEntitlements(orgId: string): Promise<OrgEntitlements>
  getStorefrontStatus?(orgId: string): Promise<{ active: boolean; publicationEpoch: number }>
  getStorefrontSnapshot?(orgId: string): Promise<StorefrontSnapshot>
  listActiveOrgs?(cursor?: string): Promise<CursorPage<{ id: string; version: number }>>

  /** POST /internal/orgs/:orgId/jobs/from-enquiry */
  quoteFromEnquiry?(orgId: string, input: QuoteFromEnquiry, key: string, ctx: CoreCallContext): Promise<{ quoteId: string; customerId: string }>
  archiveCall?(orgId: string, id: string, ctx: CoreCallContext): Promise<{ id: string }>
  listReceivables(orgId: string, query: ReceivablesQuery, ctx: CoreCallContext): Promise<Receivables>
  repeatBoard(orgId: string, query: RepeatQuery, ctx: CoreCallContext): Promise<RepeatBoard>
  changeRepeat(orgId: string, body: RepeatAction, key: string, ctx: CoreCallContext): Promise<RepeatResult>
  listCompliance(orgId: string, ctx: CoreCallContext): Promise<ComplianceList>
  changeCompliance(orgId: string, profileId: string, body: ComplianceWrite, key: string, ctx: CoreCallContext): Promise<ComplianceResult>
  reviewSettings(orgId: string, ctx: CoreCallContext): Promise<ReviewSettings>
  changeReviewSettings(orgId: string, body: ReviewSettingsWrite, key: string, ctx: CoreCallContext): Promise<ReviewSettings>
  smsSettings?(orgId: string, ctx: CoreCallContext): Promise<SmsSettings>
  changeSmsSettings?(orgId: string, body: SmsSettingsWrite, key: string, ctx: CoreCallContext): Promise<SmsSettings>
  unsubscribeSms?(token: string): Promise<{ stopped: true }>
  missedCalls?(orgId: string, ctx: CoreCallContext, id?: string): Promise<MissedCalls>
  previewCustomers?(orgId: string, input: { csv: string }, ctx: CoreCallContext): Promise<ImportPreview>
  importCustomers?(orgId: string, input: ImportCommit, key: string, ctx: CoreCallContext): Promise<ImportResult>
  createJobFromEnquiry(input: CreateJobFromEnquiryInput): Promise<CreateJobFromEnquiryResponse>

  /** Panel-independent org intake link management & resolution (ADR-0173). */
  getIntakeLink?(orgId: string, ctx?: CoreCallContext): Promise<OrgIntakeLink>
  rotateIntakeLink?(orgId: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<OrgIntakeLink>
  revokeIntakeLink?(orgId: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<OrgIntakeLink>
  resolveIntakeLink?(key: string): Promise<ResolveIntakeLinkResponse>

  /** POST /internal/orgs/:orgId/payments/start */
  startPayment(input: StartPaymentInput): Promise<StartPaymentResponse>

  /** POST /internal/orgs/:orgId/sms — required once Internal API v2 ships (ADR-0036). */
  sendSms(input: SendSmsInput): Promise<SendSmsResponse>

  /** Facade reads (ADR-0036 phases 2–3). */
  listCustomers(orgId: string, query?: { cursor?: string; limit?: number; owing?: boolean; q?: string }): Promise<CursorPage<CustomerSummaryDto>>
  getCustomer(orgId: string, customerId: string): Promise<CustomerDetailDto>
  /** GET /internal/orgs/:orgId/customers/:id/jobs: the customer's jobs and invoices (ADR-0042 B1). */
  listCustomerJobs(orgId: string, customerId: string, query?: { cursor?: string; limit?: number }): Promise<CursorPage<CustomerJobDto>>
  getPaymentsSummary(orgId: string, ctx: CoreCallContext): Promise<PaymentsSummaryDto>
  listInvoices(orgId: string, query: { status?: string; cursor?: string; limit?: number }, ctx: CoreCallContext): Promise<CursorPage<InvoiceListItemDto>>
  listInvoiceJobs(orgId: string, query: { q?: string; cursor?: string; limit?: number }, ctx: CoreCallContext): Promise<CursorPage<PanelInvoiceJob>>
  getInvoiceJob(orgId: string, id: string, ctx: CoreCallContext): Promise<PanelInvoiceJobDetail>
  previewInvoice(orgId: string, body: PanelInvoicePreviewBody, ctx: CoreCallContext): Promise<PanelInvoicePreview>
  getInvoice(orgId: string, id: string, ctx: CoreCallContext): Promise<PanelInvoiceDetail>
  getReports(orgId: string, query: { period: string; from?: string }, ctx: CoreCallContext): Promise<ReportsSummaryDto>
  getInsightsProfitability(orgId: string, query: InsightsQuery, ctx: CoreCallContext): Promise<InsightsProfitability>
  getInsightsSuburbs(orgId: string, query: InsightsQuery, ctx: CoreCallContext): Promise<InsightsSuburbs>
  getLatestDigest(orgId: string, ctx: CoreCallContext): Promise<MondayDigest>
  getOrgSettings(orgId: string, ctx: CoreCallContext): Promise<OrgSettings>
  updateOrgSettings(orgId: string, body: OrgSettingsUpdate, idempotencyKey: string, ctx: CoreCallContext): Promise<OrgSettings>
  listOrgActivity(orgId: string, query: ActivityLogQuery, ctx: CoreCallContext): Promise<ActivityLogPage>
  getTeamDirectory(orgId: string, ctx: CoreCallContext): Promise<TeamDirectory>
  createTeamInvite(orgId: string, body: TeamCreateInviteBody, idempotencyKey: string, ctx: CoreCallContext): Promise<TeamInviteItem>
  revokeTeamInvite(orgId: string, inviteId: string, idempotencyKey: string, ctx: CoreCallContext): Promise<{ ok: true }>
  changeTeamJoinCode(orgId: string, body: TeamJoinCodeActionBody, idempotencyKey: string, ctx: CoreCallContext): Promise<TeamJoinCodeResult>
  changeTeamMemberRole(orgId: string, profileId: string, body: TeamRoleChangeBody, idempotencyKey: string, ctx: CoreCallContext): Promise<{ ok: true }>
  removeTeamMember(orgId: string, profileId: string, idempotencyKey: string, ctx: CoreCallContext): Promise<TeamRemoveResult>
  getOverview(orgId: string): Promise<OverviewDto>
  getSchedule(orgId: string, query: { from: string; to: string }): Promise<ScheduleResponseDto>
  getQuotesSummary(orgId: string): Promise<QuotesSummaryDto>
  listQuotes(orgId: string, query?: { state?: string; cursor?: string; limit?: number }): Promise<CursorPage<QuoteListItemDto>>
  getQuote(orgId: string, id: string, ctx: CoreCallContext): Promise<PanelQuoteDetail>
  getReviewsSummary(orgId: string): Promise<ReviewsSummaryDto>
  listReviews(
    orgId: string,
    query?: { needsReply?: boolean; profileId?: string; cursor?: string; limit?: number },
  ): Promise<CursorPage<ReviewListItemDto>>
  /** GET /internal/accounts/:accountId/panel-context */
  getPanelContext(accountId: string, query?: { profileId?: string }): Promise<PanelContextResponse>

  /** Facade writes (phase 3b). Every write carries an Idempotency-Key. */
  createCustomer(orgId: string, body: PanelCustomerCreateBody, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelCustomerCreated>
  createJob(orgId: string, body: PanelJobCreateBody, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelJobCreated>
  updateCustomerNotes(orgId: string, customerId: string, notes: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ ok: true }>
  scheduleJob(orgId: string, jobId: string, body: ScheduleJobBody, key: string, ctx: CoreCallContext): Promise<{ ok: true }>
  enquiryJobs?(orgId: string, ids: string[], ctx: CoreCallContext): Promise<EnquiryJobs>
  assignJob(orgId: string, jobId: string, body: AssignJobBody, idempotencyKey: string, ctx?: CoreCallContext, preview?: boolean): Promise<AssignmentResult>
  listPriceBook(orgId: string, query: PriceBookQuery, ctx: CoreCallContext): Promise<PriceBookPage>
  createPriceBookItem(orgId: string, item: PriceBookItem, key: string, ctx: CoreCallContext): Promise<{ id: string }>
  updatePriceBookItem(orgId: string, id: string, body: PriceBookUpdate, key: string, ctx: CoreCallContext): Promise<{ id: string }>
  archivePriceBookItem(orgId: string, id: string, revision: string, key: string, ctx: CoreCallContext): Promise<{ id: string }>
  createQuote(orgId: string, body: PanelQuoteDraft, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelQuoteSaved>
  updateQuote(orgId: string, id: string, body: PanelQuoteUpdate, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelQuoteSaved>
  shareQuote(orgId: string, id: string, body: PanelQuoteShare, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelQuoteLink>
  markQuoteSent(orgId: string, id: string, body: PanelQuoteShare & { autoNudgeEnabled?: boolean }, idempotencyKey: string, ctx: CoreCallContext): Promise<{ id: string; sentAt: string }>
  nudgeQuotes(orgId: string, body: NudgeQuotesBody, idempotencyKey: string, ctx: CoreCallContext): Promise<{ nudged: number }>
  replyToReview(orgId: string, reviewId: string, reply: string, idempotencyKey: string, ctx?: CoreCallContext): Promise<{ ok: true }>
  createInvoice(orgId: string, body: PanelInvoiceCreateBody, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelInvoiceSaved>
  issueInvoice(orgId: string, id: string, body: PanelInvoiceAction, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelInvoiceSaved>
  shareInvoice(orgId: string, id: string, body: PanelInvoiceAction, idempotencyKey: string, ctx: CoreCallContext): Promise<PanelInvoiceLink>
  remindInvoice(orgId: string, id: string, body: RemindInvoiceBody, idempotencyKey: string, ctx: CoreCallContext): Promise<{ messageId: string }>

  /**
   * POST /auth/profile on core (public session API) with the caller's own credential.
   * Core owns profile switching; the Panel only forwards the user's cookie/bearer.
   */
  switchProfile(input: SwitchProfileInput): Promise<{ activeProfile: { id: string; orgId: string; orgName: string; role: string } }>
}

const notWired = (name: string) => async (): Promise<never> => {
  throw new Error(`CoreApiClient.${name} is not wired in this client`)
}

/** Stub for clients that only need entitlements (worker, tests). Every call rejects. */
export function unsupportedCoreFacade(): Pick<
  CoreApiClient,
  | 'listCustomers' | 'getCustomer' | 'listCustomerJobs' | 'getPaymentsSummary' | 'listInvoices' | 'getReports'
  | 'getInsightsProfitability' | 'getInsightsSuburbs' | 'getLatestDigest'
  | 'getOrgSettings' | 'updateOrgSettings' | 'listOrgActivity'
  | 'getTeamDirectory' | 'createTeamInvite' | 'revokeTeamInvite' | 'changeTeamJoinCode'
  | 'changeTeamMemberRole' | 'removeTeamMember'
  | 'getOverview' | 'getSchedule' | 'getQuotesSummary' | 'listQuotes' | 'getReviewsSummary'
  | 'listReceivables' | 'repeatBoard' | 'changeRepeat'
  | 'listCompliance' | 'changeCompliance' | 'reviewSettings' | 'changeReviewSettings'
  | 'listReviews' | 'getPanelContext' | 'updateCustomerNotes' | 'scheduleJob' | 'assignJob' | 'nudgeQuotes'
  | 'replyToReview' | 'remindInvoice' | 'switchProfile'
  | 'createCustomer' | 'createJob'
  | 'listPriceBook' | 'createPriceBookItem' | 'updatePriceBookItem' | 'archivePriceBookItem'
  | 'getQuote' | 'createQuote' | 'updateQuote' | 'shareQuote' | 'markQuoteSent'
  | 'listInvoiceJobs' | 'getInvoiceJob' | 'getInvoice' | 'previewInvoice' | 'createInvoice' | 'issueInvoice' | 'shareInvoice'
> {
  return {
    listCustomers: notWired('listCustomers'),
    getCustomer: notWired('getCustomer'),
    listCustomerJobs: notWired('listCustomerJobs'),
    getPaymentsSummary: notWired('getPaymentsSummary'),
    listInvoices: notWired('listInvoices'),
    listInvoiceJobs: notWired('listInvoiceJobs'),
    getInvoiceJob: notWired('getInvoiceJob'),
    previewInvoice: notWired('previewInvoice'),
    getInvoice: notWired('getInvoice'),
    createInvoice: notWired('createInvoice'),
    issueInvoice: notWired('issueInvoice'),
    shareInvoice: notWired('shareInvoice'),
    getReports: notWired('getReports'),
    getInsightsProfitability: notWired('getInsightsProfitability'),
    getInsightsSuburbs: notWired('getInsightsSuburbs'),
    getLatestDigest: notWired('getLatestDigest'),
    getOrgSettings: notWired('getOrgSettings'),
    updateOrgSettings: notWired('updateOrgSettings'),
    listOrgActivity: notWired('listOrgActivity'),
    getTeamDirectory: notWired('getTeamDirectory'),
    createTeamInvite: notWired('createTeamInvite'),
    revokeTeamInvite: notWired('revokeTeamInvite'),
    changeTeamJoinCode: notWired('changeTeamJoinCode'),
    changeTeamMemberRole: notWired('changeTeamMemberRole'),
    removeTeamMember: notWired('removeTeamMember'),
    getOverview: notWired('getOverview'),
    getSchedule: notWired('getSchedule'),
    getQuotesSummary: notWired('getQuotesSummary'),
    listQuotes: notWired('listQuotes'),
    getQuote: notWired('getQuote'),
    listPriceBook: notWired('listPriceBook'),
    createPriceBookItem: notWired('createPriceBookItem'),
    updatePriceBookItem: notWired('updatePriceBookItem'),
    archivePriceBookItem: notWired('archivePriceBookItem'),
    createQuote: notWired('createQuote'),
    updateQuote: notWired('updateQuote'),
    shareQuote: notWired('shareQuote'),
    markQuoteSent: notWired('markQuoteSent'),
    getReviewsSummary: notWired('getReviewsSummary'),
    listReviews: notWired('listReviews'),
    getPanelContext: notWired('getPanelContext'),
    createCustomer: notWired('createCustomer'),
    createJob: notWired('createJob'),
    updateCustomerNotes: notWired('updateCustomerNotes'),
    listReceivables: notWired('listReceivables'),
    repeatBoard: notWired('repeatBoard'),
    changeRepeat: notWired('changeRepeat'),
    listCompliance: notWired('listCompliance'),
    changeCompliance: notWired('changeCompliance'),
    reviewSettings: notWired('reviewSettings'),
    changeReviewSettings: notWired('changeReviewSettings'),
    scheduleJob: notWired('scheduleJob'),
    assignJob: notWired('assignJob'),
    nudgeQuotes: notWired('nudgeQuotes'),
    replyToReview: notWired('replyToReview'),
    remindInvoice: notWired('remindInvoice'),
    switchProfile: notWired('switchProfile'),
  }
}
