import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { taxReportQuerySchema } from '@tradiemate/contracts'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { invoices } from '../../db/schema/invoices'
import { payouts } from '../../db/schema/financials'
import { env } from '../../config/env'
import { requireTenant } from '../../utils/tenant'
import { requireStripeAccount } from '../../services/payment.service'
import {
  connectOrganisationStripe,
  createOrganisationStripeAccountSession,
  getOrganisationStripeStatus,
  updateOrganisationPayoutSchedule,
} from '../../services/stripe-account.service'
import { canScanReceipt, suggestReceipt } from '../../services/receipt-scan.service'
import { scanLimit } from '../../services/openai-ocr.service'
import { ExpenseService } from '../../services/expense.service'
import { attachReceipt, readReceipt } from '../../services/expense-receipt.service'
import { EntitlementService } from '../../services/entitlement.service'
import { InternalOrgService } from '../../services/internal-org.service'
import { buildAppTaxReport } from '../../services/tax-report.service'
import { exportTaxReport } from '../../services/tax-report-pdf.service'
import { requireInvoiceKey } from '../../services/invoice-write.service'
import { eq, and, gte, inArray, lt, sql } from 'drizzle-orm'
import { AppError } from '../../utils/errors'
import { stripe } from '../../config/stripe'
import { addMonths, addWeeks, addYears, endOfMonth, format, getDaysInMonth, startOfMonth, startOfWeek, startOfYear } from 'date-fns'
import { fromZonedTime, toZonedTime } from 'date-fns-tz'

function requireBookkeeper(role: string) {
  if (role !== 'owner' && role !== 'manager') {
    throw new AppError('Only the owner or manager can manage expenses.', 403, 'FORBIDDEN')
  }
}

function requireOwner(role: string) {
  if (role !== 'owner') {
    throw new AppError('Only the owner can view the tax report.', 403, 'FORBIDDEN')
  }
}

async function requireBookkeepingPlan(orgId: string) {
  const org = await InternalOrgService.requireActiveOrg(orgId)
  await EntitlementService.requireActiveSubscription(org.ownerId)
  return org
}

const connectSessionBodySchema = z
  .object({
    component: z.enum(['onboarding', 'payouts']).optional(),
  })
  .optional()

const payoutScheduleBodySchema = z
  .object({
    interval: z.enum(['daily', 'weekly', 'monthly', 'manual']),
    weeklyAnchor: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']).optional(),
    monthlyAnchor: z.number().int().min(1).max(28).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.interval === 'weekly' && !val.weeklyAnchor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weeklyAnchor'],
        message: 'weeklyAnchor is required when interval is weekly.',
      })
    }
    if (val.interval === 'monthly' && val.monthlyAnchor === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['monthlyAnchor'],
        message: 'monthlyAnchor is required when interval is monthly.',
      })
    }
  })

const SYDNEY_TZ = 'Australia/Sydney'

export async function earningsRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)

  /**
   * GET /api/v1/earnings/stats?period=week|month|year
   * Module 3.1 — Returns earnings statistics and chart data for the given period.
   */
  fastify.get<{
    Querystring: { period?: 'week' | 'month' | 'year' }
  }>('/stats', async (request) => {
    const { period = 'month' } = request.query
    const { orgId } = requireTenant(request)

    // Use [start, next start) in Sydney so DST changes and sub-millisecond payments are covered.
    const nowUtc = new Date()
    const nowSydney = toZonedTime(nowUtc, SYDNEY_TZ)

    let localStart: Date
    let nextLocalStart: Date
    let chartLabels: string[] = []

    switch (period) {
      case 'week':
        localStart = startOfWeek(nowSydney, { weekStartsOn: 1 }) // Monday start
        nextLocalStart = addWeeks(localStart, 1)
        chartLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
        break
      case 'year':
        localStart = startOfYear(nowSydney)
        nextLocalStart = addYears(localStart, 1)
        chartLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        break
      case 'month':
      default:
        localStart = startOfMonth(nowSydney)
        nextLocalStart = addMonths(localStart, 1)
        // Build day-by-day labels for current month
        const daysInMonth = getDaysInMonth(localStart)
        chartLabels = Array.from({ length: daysInMonth }, (_, i) => String(i + 1))
        break
    }

    const periodStart = fromZonedTime(localStart, SYDNEY_TZ)
    const periodEnd = fromZonedTime(nextLocalStart, SYDNEY_TZ)

    // Fetch all PAID invoices for the period (including subtotal & GST for honest breakdown).
    const paidInvoices = await db
      .select({
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
        totalCents: invoices.totalCents,
        paidAt: invoices.paidAt,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.orgId, orgId),
          eq(invoices.status, 'PAID'),
          gte(invoices.paidAt as any, periodStart),
          lt(invoices.paidAt as any, periodEnd),
        )
      )

    const totalEarned = paidInvoices.reduce((acc, inv) => acc + (inv.totalCents ?? 0), 0)
    const netEarned = paidInvoices.reduce((acc, inv) => acc + (inv.subtotalCents ?? 0), 0)
    const gstCollected = paidInvoices.reduce((acc, inv) => acc + (inv.gstCents ?? 0), 0)
    const jobsCount = paidInvoices.length
    const avgJobValue = jobsCount > 0 ? Math.round(totalEarned / jobsCount) : 0

    // Aggregate chart data
    const chartMap: Record<string, number> = {}
    for (const inv of paidInvoices) {
      if (!inv.paidAt) continue
      const sydneyDate = toZonedTime(new Date(inv.paidAt), SYDNEY_TZ)
      let key: string

      if (period === 'week') {
        key = format(sydneyDate, 'EEE').slice(0, 3) // Mon, Tue...
      } else if (period === 'year') {
        key = format(sydneyDate, 'MMM') // Jan, Feb...
      } else {
        key = String(sydneyDate.getDate()) // 1, 2, 3...
      }

      chartMap[key] = (chartMap[key] ?? 0) + (inv.totalCents ?? 0)
    }

    const chartData = chartLabels.map((label) => ({
      label,
      amount: chartMap[label] ?? 0,
    }))

    // Pending payout — sum of all unpaid issued invoices (SENT + OVERDUE) to match Invoices "To collect".
    const [unpaidResult] = await db
      .select({ total: sql<number>`COALESCE(SUM(GREATEST(${invoices.totalCents} - ${invoices.paidCents}, 0)), 0)` })
      .from(invoices)
      .where(and(eq(invoices.orgId, orgId), inArray(invoices.status, ['SENT', 'OVERDUE'])))

    const pendingPayout = Number(unpaidResult?.total ?? 0)

    return {
      success: true,
      data: {
        period,
        totalEarned,
        netEarned,
        gstCollected,
        jobsCount,
        avgJobValue,
        pendingPayout,
        chartData,
      },
    }
  })

  /**
   * POST /api/v1/earnings/payouts
   * Module 3.1 — Request an instant payout via Stripe Connect.
   */
  fastify.post('/payouts', async (request, reply) => {
    const { orgId, accountId: tradieId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can request a payout.', 403, 'FORBIDDEN')
    const { externalAccountId: stripeAccountId } = await requireStripeAccount(orgId, 'transfers')

    // Retrieve available balance from Stripe Connect
    let availableBalance = 0
    try {
      const balance = await stripe.balance.retrieve({ stripeAccount: stripeAccountId })
      const audBalance = balance.available.find((b) => b.currency === 'aud')
      availableBalance = audBalance?.amount ?? 0
    } catch (stripeErr: any) {
      throw new AppError(stripeErr.message || 'Failed to retrieve Stripe balance.', 502, 'STRIPE_ERROR')
    }

    if (availableBalance <= 0) {
      throw new AppError('No available balance for payout.', 400, 'INSUFFICIENT_BALANCE')
    }

    // Create Stripe payout
    let stripePayout: any
    try {
      stripePayout = await stripe.payouts.create(
        {
          amount: availableBalance,
          currency: 'aud',
          method: 'instant',
        },
        { stripeAccount: stripeAccountId }
      )
    } catch (stripeErr: any) {
      throw new AppError(stripeErr.message || 'Payout request failed.', 502, 'STRIPE_PAYOUT_FAILED')
    }

    // Record payout in DB
    const now = new Date()
    const startOfCurrentMonth = startOfMonth(toZonedTime(now, SYDNEY_TZ))
    const endOfCurrentMonth = endOfMonth(toZonedTime(now, SYDNEY_TZ))

    const [payout] = await db
      .insert(payouts)
      .values({
        tradieId,
        orgId,
        amountCents: availableBalance,
        currency: 'AUD',
        status: 'pending',
        stripePayoutId: stripePayout.id,
        stripeAccountId,
        periodStartAt: startOfCurrentMonth,
        periodEndAt: endOfCurrentMonth,
        expectedArrivalAt: stripePayout.arrival_date
          ? new Date(stripePayout.arrival_date * 1000)
          : null,
        createdAt: now,
      })
      .returning()

    return reply.status(200).send({
      success: true,
      data: {
        payoutId: payout.id,
        stripePayoutId: stripePayout.id,
        amount: payout.amountCents,
        status: payout.status,
        expectedArrivalAt: payout.expectedArrivalAt,
      },
    })
  })

  /**
   * GET /api/v1/earnings/payouts
   * List payout history for the authenticated tradie.
   */
  fastify.get('/payouts', async (request) => {
    const { orgId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can view payouts.', 403, 'FORBIDDEN')

    const payoutHistory = await db
      .select()
      .from(payouts)
      .where(eq(payouts.orgId, orgId))
      .orderBy(sql`${payouts.createdAt} DESC`)
      .limit(50)

    return {
      success: true,
      data: { payouts: payoutHistory },
    }
  })

  /**
   * GET /api/v1/earnings/connect-status
   * Live Stripe Connect verification & payout readiness for PayoutSetupScreen (ADR-0072).
   */
  fastify.get('/connect-status', async (request) => {
    const { orgId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can view Stripe status.', 403, 'FORBIDDEN')

    const status = await getOrganisationStripeStatus(orgId)
    return { success: true, data: status }
  })

  /**
   * POST /api/v1/earnings/connect-session
   * Short-lived Stripe AccountSession client secret for in-app embedded Connect components (ADR-0072 / ADR-0073).
   */
  fastify.post('/connect-session', async (request) => {
    const { orgId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can connect Stripe.', 403, 'FORBIDDEN')

    const parsed = connectSessionBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid Connect session request.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }

    const session = await createOrganisationStripeAccountSession(
      orgId,
      request.tradie.email ?? null,
      parsed.data?.component ?? 'onboarding',
    )
    return { success: true, data: session }
  })

  /**
   * PATCH /api/v1/earnings/payout-schedule
   * Update Stripe Express payout cadence directly from the app (ADR-0073).
   */
  fastify.patch('/payout-schedule', async (request) => {
    const { orgId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can update payout schedule.', 403, 'FORBIDDEN')

    const parsed = payoutScheduleBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Invalid payout schedule.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }

    const status = await updateOrganisationPayoutSchedule(orgId, parsed.data)
    return { success: true, data: status }
  })

  fastify.post('/connect-onboarding', async (request) => {
    const { orgId, role } = requireTenant(request)
    if (role !== 'owner') throw new AppError('Only the owner can connect Stripe.', 403, 'FORBIDDEN')

    const account = await connectOrganisationStripe(orgId, request.tradie.email ?? null)
    if (account.details_submitted && account.charges_enabled && account.payouts_enabled) {
      const link = await stripe.accounts.createLoginLink(account.id)
      return { success: true, data: { url: link.url, accountId: account.id } }
    }

    const returnUrl = new URL('/enterprise', env.WEB_APP_URL || 'https://tradiemate.com.au').href
    const link = await stripe.accountLinks.create({
      account: account.id,
      refresh_url: returnUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    })
    return { success: true, data: { url: link.url, accountId: account.id } }
  })

  /**
   * GET /earnings/expenses — owner/manager list (ADR-0047). Soft-deleted rows excluded.
   */
  fastify.get<{ Querystring: { cursor?: string; limit?: string } }>('/expenses', async (request) => {
    const { orgId, role } = requireTenant(request)
    requireBookkeeper(role)
    const limitRaw = Number(request.query.limit ?? 25)
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 25
    // Previous records and receipts remain readable if the organisation downgrades.
    const org = await InternalOrgService.requireActiveOrg(orgId)
    const [data, plan] = await Promise.all([
      ExpenseService.list(orgId, { cursor: request.query.cursor, limit }),
      EntitlementService.getEffectiveEntitlements(org.ownerId),
    ])
    return { success: true, data: { ...data, canWrite: plan.planCode !== 'FREE' } }
  })

  /**
   * POST /earnings/expenses — owner/manager create with Idempotency-Key (ADR-0047).
   */
  fastify.post('/expenses', async (request, reply) => {
    const { orgId, accountId, profileId, role } = requireTenant(request)
    requireBookkeeper(role)
    await requireBookkeepingPlan(orgId)
    const result = await ExpenseService.create({
      orgId,
      accountId,
      profileId,
      body: request.body,
      key: requireInvoiceKey(request.headers['idempotency-key']),
      requestId: String(request.id),
    })
    if (result.replay) reply.header('Idempotency-Replayed', '1')
    return reply.status(result.statusCode).send(result.body)
  })

  const receiptLimit = scanLimit
  fastify.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: receiptLimit },
    (_request, body, done) => done(null, body))
  fastify.get('/expenses/receipt-scan', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: { canScan: await canScanReceipt(request) } }
  })
  fastify.post<{ Body: Buffer }>('/expenses/receipt-scan', { bodyLimit: scanLimit }, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const controller = new AbortController()
    const cancel = () => controller.abort()
    reply.raw.once('close', cancel)
    const deadline = setTimeout(cancel, 12000)
    try {
      const data = await suggestReceipt(request, controller.signal)
      if (controller.signal.aborted) throw new AppError('Timed out.', 504, 'OCR_TIMEOUT')
      return { success: true, data }
    } catch (error) {
      const failure = controller.signal.aborted ? new AppError('Timed out.', 504, 'OCR_TIMEOUT')
        : error instanceof AppError ? error : new AppError('Enter the receipt manually.', 503, 'OCR_UNAVAILABLE')
      return reply.code(failure.statusCode).send({ success: false, error: { code: failure.code, message: failure.message } })
    } finally {
      clearTimeout(deadline)
      reply.raw.off('close', cancel)
    }
  })
  fastify.put<{ Params: { id: string }; Body: Buffer }>('/expenses/:id/receipt', {
    bodyLimit: receiptLimit,
  }, async request => {
    const { orgId, accountId, profileId, role } = requireTenant(request)
    requireBookkeeper(role)
    await requireBookkeepingPlan(orgId)
    await attachReceipt({ orgId, accountId, profileId, requestId: String(request.id), expenseId: request.params.id }, request.body)
    return { success: true, data: { hasReceipt: true } }
  })

  fastify.get<{ Params: { id: string } }>('/expenses/:id/receipt', async (request, reply) => {
    const { orgId, role } = requireTenant(request)
    requireBookkeeper(role)
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: await readReceipt({ orgId, expenseId: request.params.id }) }
  })

  /**
   * DELETE /earnings/expenses/:id — soft delete (sets deleted_at). Owner/manager only.
   */
  fastify.delete<{ Params: { id: string } }>('/expenses/:id', async (request) => {
    const { orgId, accountId, profileId, role } = requireTenant(request)
    requireBookkeeper(role)
    await requireBookkeepingPlan(orgId)
    const data = await ExpenseService.softDelete({
      orgId,
      accountId,
      profileId,
      expenseId: request.params.id,
      requestId: String(request.id),
    })
    return { success: true, data }
  })

  /**
   * GET /earnings/tax-report — OWNER ONLY (ADR-0047). Manager/tradie → 403.
   */
  fastify.get<{ Querystring: { period?: string } }>('/tax-report', async (request, reply) => {
    const { orgId, role } = requireTenant(request)
    requireOwner(role)
    const parsed = taxReportQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      throw new AppError('Invalid tax report period.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const org = await requireBookkeepingPlan(orgId)
    reply.header('Cache-Control', 'private, no-store')
    const data = await buildAppTaxReport(org, parsed.data.period)
    return { success: true, data }
  })

  fastify.post('/tax-report/export', async (request, reply) => {
    const { orgId, role } = requireTenant(request)
    requireOwner(role)
    const org = await requireBookkeepingPlan(orgId)
    const parsed = taxReportQuerySchema.safeParse(request.body)
    if (!parsed.success) throw new AppError('Invalid tax report period.', 422, 'VALIDATION_ERROR')
    const report = await buildAppTaxReport(org, parsed.data.period)
    if (report.empty) throw new AppError('No paid invoices or expenses in this period.', 409, 'REPORT_EMPTY')
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: await exportTaxReport(org, report) }
  })
}
