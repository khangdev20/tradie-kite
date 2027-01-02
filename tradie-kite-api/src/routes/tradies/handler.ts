import { requireTenant } from '../../utils/tenant'
// src/routes/tradies/handler.ts
import { FastifyReply, FastifyRequest } from 'fastify'
import { db } from '../../config/db'
import { jobs, invoices, tradies } from '../../db/schema'
import { customers } from '../../db/schema/customers'
import { eq, and, or, inArray, count, sql } from 'drizzle-orm'
import { addDays, startOfDay } from 'date-fns'
import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { validateLegalConsent } from '../../domain/legal'
import { ABNService } from '../../services/abn.service'
import { JobService } from '../../services/job.service'
import { AppError } from '../../utils/errors'

const AEST = 'Australia/Sydney'

export async function getDashboardStats(orgId: string, now: Date = new Date()) {
  const localStart = startOfDay(toZonedTime(now, AEST))
  const todayStart = fromZonedTime(localStart, AEST)
  const nextStart = fromZonedTime(addDays(localStart, 1), AEST)

  // Older bookings keep the existing reporting fallback. Money stays on the Sydney day.
  const zone = sql`coalesce(${jobs.appointmentTimeZone}, ${AEST})`
  const visitDate = sql`(${jobs.scheduledAt} at time zone ${zone})::date`
  const localToday = sql`(${now.toISOString()}::timestamptz at time zone ${zone})::date`
  const jobStats = db.select({
    total: count().as('jobs_today'),
    completed: sql<number>`count(*) filter (where status in ('COMPLETED', 'INVOICED'))`.as('completed_today'),
  }).from(jobs).where(and(
    eq(jobs.orgId, orgId),
    inArray(jobs.status, ['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'INVOICED']),
    sql`${visitDate} = ${localToday}`,
  )).as('job_stats')

  const invoiceStats = db.select({
    pendingCount: sql<number>`count(*) filter (where status in ('DRAFT', 'SENT', 'OVERDUE'))`.as('pending_count'),
    outstanding: sql<number>`coalesce(sum(greatest(total_cents - paid_cents, 0)) filter (where status in ('SENT', 'OVERDUE')), 0)`.as('outstanding'),
    todayRevenue: sql<number>`coalesce(sum(total_cents) filter (where status = 'PAID' and paid_at >= ${todayStart.toISOString()} and paid_at < ${nextStart.toISOString()}), 0)`.as('today_revenue'),
  }).from(invoices).where(eq(invoices.orgId, orgId)).as('invoice_stats')

  const nextJobId = db.select({ id: jobs.id }).from(jobs).where(and(
    eq(jobs.orgId, orgId),
    inArray(jobs.status, ['IN_PROGRESS', 'ARRIVED', 'COMMUTING', 'UPCOMING']),
    or(inArray(jobs.status, ['IN_PROGRESS', 'ARRIVED', 'COMMUTING']), sql`${visitDate} >= ${localToday}`),
  )).orderBy(
    sql`case when ${jobs.status} = 'IN_PROGRESS' then 0 when ${jobs.status} = 'ARRIVED' then 1 when ${jobs.status} = 'COMMUTING' then 2 else 3 end`,
    jobs.scheduledAt,
  ).limit(1)

  // Each aggregate produces exactly one row, even on an empty day. Joining those
  // rows keeps counts independent and uses one tenant-scoped transaction.
  const [stats] = await db.select({
    total: jobStats.total,
    completed: jobStats.completed,
    pendingCount: invoiceStats.pendingCount,
    outstanding: invoiceStats.outstanding,
    todayRevenue: invoiceStats.todayRevenue,
    job: jobs,
    customer: { name: customers.name, phone: customers.phone },
  }).from(jobStats)
    .crossJoin(invoiceStats)
    .leftJoin(jobs, and(eq(jobs.orgId, orgId), eq(jobs.id, nextJobId)))
    .leftJoin(customers, and(eq(customers.orgId, orgId), eq(customers.id, jobs.customerId)))

  return {
    jobs_today: Number(stats?.total ?? 0),
    completed_today: Number(stats?.completed ?? 0),
    pending_invoices: Number(stats?.pendingCount ?? 0),
    outstanding_cents: Number(stats?.outstanding ?? 0),
    estimated_revenue_today_cents: Number(stats?.todayRevenue ?? 0),
    next_job: stats?.job ? JobService.formatJobResponse(stats.job, stats.customer) : null,
  }
}

export const registerTradieHandler = async (
  request: FastifyRequest<any>,
  reply: FastifyReply
) => {
  const { first_name, last_name, trade_type, abn, legal_consent } = request.body as any
  const user = request.user as any
  const cleanAbn = abn ? String(abn).replace(/\s/g, '') : null

  if (!cleanAbn) {
    return reply.status(400).send({ error: 'ABN is required', code: 'ABN_REQUIRED' })
  }

  const consentError = validateLegalConsent(legal_consent)
  if (consentError) {
    return reply.status(400).send({
      error: 'Legal consent required or outdated',
      code: consentError,
    })
  }

  const consentAt = legal_consent.accepted_at
    ? new Date(legal_consent.accepted_at)
    : new Date()

  const [existingTradie] = await db
    .select()
    .from(tradies)
    .where(eq(tradies.authUserId, user.id))
    .limit(1)

  if (existingTradie) {
    return reply.status(409).send({
      success: false,
      error: {
        statusCode: 409,
        code: 'TRADIE_EXISTS',
        message: 'Tradie profile already exists',
      },
    })
  }

  if (!ABNService.validateLuhn(cleanAbn)) {
    throw new AppError('Invalid ABN format. Please check the number and try again.', 400, 'ABN_INVALID')
  }

  const abnDetails = await ABNService.lookup(cleanAbn)
  if (!abnDetails || !abnDetails.active) {
    throw new AppError(
      'ABN could not be verified with the ATO. Please check the number or contact support.',
      400,
      'ABN_VERIFICATION_FAILED'
    )
  }

  const [newTradie] = await db
    .insert(tradies)
    .values({
      authUserId: user.id,
      firstName: first_name,
      lastName: last_name,
      phone: user.phone ?? '',
      tradeType: trade_type,
      abn: cleanAbn,
      abnEntityName: abnDetails.entityName,
      abnGstRegistered: abnDetails.gstRegistered,
      abnVerifiedAt: new Date(),
      abnVerificationStatus: 'VERIFIED',
      onboardingStatus: 'PROFILE_SUBMITTED',
      isActive: true,
      isOnboarded: false,
      termsAcceptedAt: consentAt,
      termsVersion: legal_consent.terms_version,
      privacyAcceptedAt: consentAt,
      privacyVersion: legal_consent.privacy_version,
      disclaimerAcceptedAt: consentAt,
      disclaimerVersion: legal_consent.disclaimer_version,
    })
    .returning()

  // Accounts without a paid subscription receive the standard Free entitlements.
  return {
    success: true,
    data: {
      tradie_id: newTradie.id,
      is_new_user: true,
      abn_entity_name: abnDetails.entityName,
    },
  }
}

export const getDashboardStatsHandler = async (request: FastifyRequest<any>) => {
  const { orgId } = requireTenant(request)
  const stats = await getDashboardStats(orgId)
  return {
    success: true,
    data: stats,
  }
}
