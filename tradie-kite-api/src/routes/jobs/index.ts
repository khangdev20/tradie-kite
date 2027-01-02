import { decidePublicRequest } from '../../services/public-request.service'
import { z } from 'zod'
import { FastifyInstance, FastifyRequest } from 'fastify'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { jobs } from '../../db/schema/jobs'
import { invoices } from '../../db/schema/invoices'
import { customers } from '../../db/schema/customers'
import { trackingSessions } from '../../db/schema/location'
import { eq, and, asc, desc, isNotNull, lt, or, sql } from 'drizzle-orm'
import { readTripReceipt, lockJob, commandVersion, checkVersion, claimCommand, recordCommand, changeStatus } from '../../services/job-command'
import { checkAppointment, JobService, JobStatus, CreateJobInput } from '../../services/job.service'
import { EntitlementService } from '../../services/entitlement.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
import { invoiceDates } from '../../services/invoice-dates'
import { optionalCreateKey } from '../../utils/create-key'
import { firestore } from '../../config/firebase'
import { env } from '../../config/env'
import twilio from 'twilio'
import { issueLink, requireReviewable } from '../../services/customer-link.service'
import { listCursorQuerySchema, jobCreateBodySchema, jobScheduleBodySchema, jobRescheduleBodySchema, jobTransitionBodySchema } from '@tradiemate/contracts'
import { decodeCreatedCursor, nextCreatedCursor } from '../../utils/cursor'
import { customerUrl } from '../../utils/tracking-link'
import { customerWebOrigin } from '../../config/integrations'
import { registerJobPhotos } from './photos'
import { registerJobCompletionProof } from './completion-proof'

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)

export async function jobRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)
  registerJobPhotos(fastify)
  registerJobCompletionProof(fastify)

  // 1. List jobs — cursor pagination (ADR-0044); legacy offset still accepted.
  fastify.get<{ Querystring: { status?: string; limit?: number; offset?: number; cursor?: string } }>('/', async (request) => {
    const cursorQuery = listCursorQuerySchema.safeParse(request.query)
    if (!cursorQuery.success) {
      throw new AppError('Invalid pagination.', 422, 'VALIDATION_ERROR', cursorQuery.error.issues)
    }
    const { status, offset = 0 } = request.query as { status?: string; offset?: number }
    const { orgId } = requireTenant(request)
    const limit = cursorQuery.data.limit
    const cursor = decodeCreatedCursor(cursorQuery.data.cursor)

    const scope = and(
      eq(jobs.orgId, orgId),
      status ? eq(jobs.status, JobService.normalizeStatus(status)) : undefined,
    )
    let beforeCursor
    if (cursor) {
      if (!z.string().datetime().safeParse(cursor.createdAt).success || !z.string().uuid().safeParse(cursor.id).success) {
        throw new AppError('Invalid cursor.', 422, 'VALIDATION_ERROR')
      }
      // Keep PostgreSQL microseconds intact. A JS Date loses rows on timestamp ties.
      const createdAt = sql`${cursor.createdAt}::timestamptz`
      beforeCursor = or(
        lt(jobs.createdAt, createdAt),
        and(eq(jobs.createdAt, createdAt), lt(jobs.id, cursor.id)),
      )
    }

    // An uncorrelated scalar count covers the full filter, independent of the cursor.
    const matchingJobs = db.$count(jobs, scope)
    const jobRows = await db
      .select({
        job: jobs,
        customer: { name: customers.name, phone: customers.phone },
        cursorTime: sql<string>`to_char(${jobs.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        total: matchingJobs,
      })
      .from(jobs)
      .leftJoin(customers, and(eq(jobs.customerId, customers.id), eq(customers.orgId, orgId)))
      .where(and(scope, beforeCursor))
      .orderBy(desc(jobs.createdAt), desc(jobs.id))
      .limit(limit + 1)
      .offset(cursor ? 0 : offset)

    // An exhausted page has no row to carry the count. An empty first page already implies zero.
    const total = jobRows[0]?.total ?? (cursor || Number(offset) > 0 ? await matchingJobs : 0)
    const page = jobRows.slice(0, limit)
    const jobList = page.map(row => JobService.formatJobResponse(row.job, row.customer))
    const nextCursor = jobRows.length > limit
      ? nextCreatedCursor(page.map(row => ({ id: row.job.id, createdAt: row.cursorTime })), limit)
      : null

    return {
      success: true,
      data: {
        jobs: jobList,
        meta: {
          total,
          limit,
          offset: cursor ? undefined : offset,
          nextCursor,
        },
      },
    }
  })

  // 2. Get job by ID
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { orgId } = requireTenant(request)
    const tripReceipt = request.headers['x-trip-command-key'] ? await readTripReceipt(request, request.params.id) : undefined
    if (tripReceipt !== undefined) reply.header('Cache-Control', 'no-store')
    const job = await JobService.getJobInOrg(request.params.id, orgId)
    const [invoice] = job.status === 'COMPLETED' || job.status === 'INVOICED'
      ? await db.select({
        id: invoices.id, invoiceNumber: invoices.invoiceNumber, ...invoiceDates(orgId),
        subtotalCents: invoices.subtotalCents, gstCents: invoices.gstCents, totalCents: invoices.totalCents,
        paidCents: invoices.paidCents,
        gstRegisteredAtIssue: invoices.gstRegisteredAtIssue, jobId: invoices.jobId, customerId: invoices.customerId,
        createdAt: invoices.createdAt, paidAt: invoices.paidAt,
        sentAt: invoices.sentAt, signedAt: invoices.signedAt,
      }).from(invoices).where(and(
        eq(invoices.orgId, orgId), eq(invoices.jobId, job.id), sql`${invoices.status} <> 'VOID'`,
      )).limit(1)
      : []
    const plan = job.status === 'UPCOMING' || job.status === 'COMMUTING'
      ? await EntitlementService.getEffectiveEntitlements(request.tradie.id) : null
    const canTrack = !!plan && plan.planCode !== 'FREE' && plan.entitlements.customerTrackingEnabled
    return {
      success: true,
      data: { ...job, invoice: invoice ?? null, canTrack },
      ...(tripReceipt !== undefined && { tripReceipt }),
    }
  })

  // 3. Create job
  fastify.post<{ Body: CreateJobInput }>('/', async (request, reply) => {
    const tradieId = request.tradie.id
    const parsed = jobCreateBodySchema.safeParse(request.body)
    if (!parsed.success) {
      throw new AppError('Job title and address are required.', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const { orgId, profileId } = requireTenant(request)
    const key = optionalCreateKey(request.headers['idempotency-key'])
    // Share the normalised body and receipt with CREATE_JOB after a lost response.
    const newJob = await JobService.createJob(tradieId, parsed.data, orgId, key ? { profileId, key } : undefined)

    return reply.status(201).send({
      success: true,
      data: newJob,
    })
  })

  // Both notes routes share the sync precondition but keep their original response shapes.
  fastify.patch<{ Params: { id: string } }>('/:id', async request => {
    const data = await JobService.updateNotes(request.params.id, requireTenant(request).orgId, request.body)
    return { success: true, data }
  })
  fastify.patch<{ Params: { id: string } }>('/:id/notes', async request => {
    const { id, notes } = await JobService.updateNotes(request.params.id, requireTenant(request).orgId, request.body)
    return { success: true, data: { id, notes } }
  })

  fastify.patch<{ Params: { id: string } }>('/:id/request-decision', async (request) => {
    const data = await decidePublicRequest(requireTenant(request).orgId, request.tradie.id, request.params.id, request.body)
    return { success: true, data }
  })

  // Accepting a public request only confirms interest. The tradie supplies
  // the agreed address and time after speaking with the customer.
  fastify.patch<{ Params: { id: string } }>('/:id/schedule', async request => {
    const body = jobScheduleBodySchema.safeParse(request.body)
    if (!body.success || !z.string().uuid().safeParse(request.params.id).success) {
      throw new AppError('Check the job, time and address.', 422, 'VALIDATION_ERROR')
    }
    const data = await JobService.scheduleRequest(request.params.id, requireTenant(request).orgId,
      request.tradie.id, body.data, tx => lockJob(tx, request, request.params.id,
        body.data.appointmentTimeZone ? 'direct' : 'legacySchedule'))
    return { success: true, data }
  })

  // 5. Update status
  fastify.patch<{
    Params: { id: string }
    Body: { status: JobStatus; expectedVersion?: number }
  }>('/:id/status', async (request) => {
    const expectedVersion = commandVersion(request.body?.expectedVersion)
    const parsed = jobTransitionBodySchema.safeParse({ ...request.body, expectedVersion: expectedVersion ?? 1 })
    if (!parsed.success) {
      throw new AppError('Status is required', 422, 'VALIDATION_ERROR', parsed.error.issues)
    }
    const { status } = parsed.data

    if (status === 'COMMUTING') {
      await EntitlementService.requireEntitlement(request.tradie.id, 'customerTrackingEnabled')
    }

    const { current, receipt, replay } = await changeStatus(request, request.params.id, status, expectedVersion)
    return { success: true, data: current, appliedVersion: receipt.version, replay }
  })

  fastify.post<{ Params: { id: string }; Body: { purpose: 'track' | 'review' } }>('/:id/customer-link', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const purpose = request.body?.purpose
    if (purpose !== 'track' && purpose !== 'review') throw new AppError('Invalid link type.', 400, 'INVALID_PURPOSE')
    const orgId = requireTenant(request).orgId
    const jobId = request.params.id
    if (!z.string().uuid().safeParse(jobId).success) throw new AppError('Invalid job.', 400, 'INVALID_JOB')
    const tradieId = request.tradie.id
    if (purpose === 'track') await EntitlementService.requireEntitlement(tradieId, 'customerTrackingEnabled')
    customerWebOrigin() // Check before revoking a previous link.
    const link = await db.transaction(async tx => {
      const [job] = await tx.select().from(jobs).where(and(eq(jobs.orgId, orgId), eq(jobs.id, jobId),
        eq(jobs.tradieId, tradieId))).for('update')
      if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
      if (purpose === 'track') {
        const [session] = await tx.select().from(trackingSessions).where(and(eq(trackingSessions.jobId, jobId),
          eq(trackingSessions.tradieId, tradieId), eq(trackingSessions.isActive, true))).for('update')
        if (!session || job.status !== 'COMMUTING') throw new AppError('Trip has ended.', 409, 'NOT_COMMUTING')
      } else {
        await requireReviewable(tx, orgId, jobId)
      }
      return issueLink(tx, orgId, jobId, purpose)
    })
    const url = purpose === 'track' ? customerUrl('/track/live', link.token) : customerUrl('/review', jobId + '/' + link.token)
    return reply.header('Cache-Control', 'no-store').send({ success: true, data: { url, expiresAt: link.expiresAt } })
  })

  // 6. Start commute — creates tracking session + Firestore doc + Twilio SMS
  fastify.post<{ Params: { id: string } }>('/:id/start-commute', async (request, reply) => {
    const { id: jobId } = request.params
    const tradieId = request.tradie.id
    const tradie = request.tradie

    // Entitlement check (belt-and-suspenders alongside status transition guard)
    await EntitlementService.requireEntitlement(tradieId, 'customerTrackingEnabled')

    const expectedVersion = commandVersion((request.body as { expectedVersion?: number })?.expectedVersion)
    const orgId = requireTenant(request).orgId
    customerWebOrigin() // A missing host must not leave the job marked as commuting.
    const outcome = await db.transaction(async tx => {
      // Serialize competing starts, including two jobs for the same tradie.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tradieId}, 0))`)
      const current = await lockJob(tx, request, jobId)
      const claim = await claimCommand(tx, request, jobId, 'trip', 'COMMUTING', expectedVersion,
        request.headers['idempotency-key'])
      if (claim.previous) {
        const [active] = await tx.select({ active: trackingSessions.isActive }).from(trackingSessions)
          .where(and(eq(trackingSessions.jobId, jobId), eq(trackingSessions.tradieId, tradieId),
            eq(trackingSessions.id, claim.previous.sessionId!)))
        return { replay: true as const, data: {
          version: current.version, status: current.status, appliedVersion: claim.previous.version,
          active: !!active?.active, smsSent: claim.previous.smsSent,
        } }
      }
      checkVersion(current.version, expectedVersion)
      if (current.tradieId !== tradieId || (current.status !== 'UPCOMING' &&
          (current.status !== 'COMMUTING' || current.source === 'CUSTOMER_BOOKING'))) {
        throw new AppError('Job is not available for this trip.', 409, 'INVALID_TRIP')
      }
      JobService.requireScheduledRequest(current)
      const previous = await tx.delete(trackingSessions)
        .where(or(eq(trackingSessions.tradieId, tradieId), eq(trackingSessions.jobId, jobId)))
        .returning({ jobId: trackingSessions.jobId })
      for (const id of new Set([jobId, ...previous.map(row => row.jobId)])) {
        await tx.execute(sql`update customer_link_tokens set revoked_at = now()
          where org_id = ${orgId} and target_id = ${id} and purpose = 'track' and revoked_at is null`)
      }
      const [trip] = await tx.insert(trackingSessions).values({ tradieId, jobId, isActive: true, startedAt: new Date() })
        .returning({ id: trackingSessions.id })
      await tx.update(jobs).set({ commutingStartedAt: new Date(), status: 'COMMUTING', version: current.version + 1, updatedAt: new Date() })
        .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      const receipt = { jobId, version: current.version + 1, sessionId: trip.id }
      await recordCommand(tx, claim, orgId, receipt)
      return { replay: false as const, ...await issueLink(tx, orgId, jobId, 'track'), job: current, claim, receipt }
    })
    if (outcome.replay) {
      return reply.header('Cache-Control', 'no-store').send({ success: true, replay: true, data: outcome.data })
    }
    const { token, expiresAt, job, receipt, claim } = outcome

    // Create initial Firestore tracking document
    const tradieName = `${tradie.firstName} ${tradie.lastName}`.trim()
    const plateParts = [tradie.vehicleColor, tradie.vehicleMake, tradie.vehiclePlate].filter(Boolean)
    const plateDisplay = plateParts.join(' · ') || 'TradieKite Vehicle'

    // Best-effort: the public track page falls back to tracking_sessions in Postgres.
    try {
      await firestore.collection('tracking').doc(jobId).set({
        jobId,
        tradieId,
        tradieFirstName: tradie.firstName,
        plateDisplay,
        latitude: null,
        longitude: null,
        heading: 0,
        speedMetersPerSecond: 0,
        etaSeconds: null,
        distanceRemainingMeters: null,
        routePolyline: null,
        status: 'COMMUTING',
        updatedAt: new Date().toISOString(),
        staleAfterSeconds: 20,
      })
    } catch (fsErr) {
      fastify.log.warn({ fsErr, jobId }, 'Failed to create Firestore tracking doc')
    }

    // Send Twilio SMS to customer with tracking link (best-effort)
    const trackingUrl = customerUrl('/track/live', token)
    let smsSent: boolean | undefined = false
    if (job.customerId) {
      try {
        const [customer] = await db
          .select({ phone: customers.phone })
          .from(customers)
          .where(and(eq(customers.id, job.customerId), eq(customers.orgId, requireTenant(request).orgId)))
          .limit(1)

        if (customer?.phone) {
          smsSent = undefined
          await twilioClient.messages.create({
            from: env.TWILIO_FROM_NUMBER,
            to: customer.phone,
            body: `${tradieName} is en route. Track arrival: ${trackingUrl}`,
          })
          smsSent = true
          await db
            .update(jobs)
            .set({ trackingLinkSentAt: new Date() })
            .where(and(eq(jobs.id, jobId), eq(jobs.orgId, requireTenant(request).orgId)))
        }
      } catch {
        fastify.log.warn({ jobId }, 'Failed to send tracking SMS')
      }
    }

    // External delivery is deliberately outside the commit. A crash leaves SMS unknown.
    await recordCommand(db, claim, orgId, { ...receipt, smsSent })
    return reply.header('Cache-Control', 'no-store').status(201).send({
      success: true,
      data: {
        active: true,
        status: 'COMMUTING',
        version: job.version + 1,
        trackingUrl,
        expiresAt: expiresAt.toISOString(),
        smsSent,
      },
    })
  })

  // 7. End commute — closes tracking session + deletes Firestore doc
  fastify.post<{ Params: { id: string } }>('/:id/end-commute', async (request) => {
    const { id: jobId } = request.params
    await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    await db
      .update(trackingSessions)
      .set({ isActive: false, endedAt: new Date() })
      .where(eq(trackingSessions.jobId, jobId))

    try {
      await firestore.collection('tracking').doc(jobId).delete()
    } catch (fsErr) {
      fastify.log.warn({ fsErr, jobId }, 'Failed to delete Firestore tracking doc')
    }

    return {
      success: true,
      data: { message: 'Commute tracking completed.' },
    }
  })

  // 8. Reschedule job
  fastify.patch<{ Params: { id: string } }>('/:id/reschedule', async request => {
    const { id: jobId } = request.params
    const { orgId } = requireTenant(request)
    const parsed = jobRescheduleBodySchema.safeParse(request.body)
    if (!parsed.success || !z.string().uuid().safeParse(jobId).success) {
      throw new AppError('Check the job, time and version.', 422, 'VALIDATION_ERROR')
    }
    checkAppointment(parsed.data)
    const { scheduledAt, appointmentTimeZone, estimatedDurationMin, expectedVersion } = parsed.data
    const newDate = new Date(scheduledAt)
    if (!Number.isFinite(newDate.getTime())) {
      throw new AppError('Invalid scheduledAt date format.', 422, 'INVALID_DATE')
    }
    return db.transaction(async tx => {
      const job = await lockJob(tx, request, jobId, appointmentTimeZone ? 'direct' : 'legacySchedule')
      if (job.status !== 'UPCOMING' || !job.scheduledAt) {
        throw new AppError('Only scheduled upcoming jobs can be moved.', 409, 'INVALID_JOB_TRANSITION')
      }
      JobService.requireScheduledRequest(job)

      const [updated] = await tx.update(jobs).set({
        scheduledAt: newDate, appointmentTimeZone, estimatedDurationMin,
        reminderSentAt: sql`case when ${jobs.scheduledAt} = ${newDate.toISOString()}::timestamptz then ${jobs.reminderSentAt} end`,
        updatedAt: new Date(), version: sql`${jobs.version} + 1`,
      }).where(and(
        eq(jobs.id, jobId), eq(jobs.orgId, orgId), eq(jobs.status, 'UPCOMING'),
        isNotNull(jobs.scheduledAt), eq(jobs.version, expectedVersion),
      )).returning({
        id: jobs.id, scheduledAt: jobs.scheduledAt, appointmentTimeZone: jobs.appointmentTimeZone, estimatedDurationMin: jobs.estimatedDurationMin,
        updatedAt: jobs.updatedAt, version: jobs.version,
      })
      if (!updated) throw new AppError('This booking changed. Check the latest details.', 409, 'VERSION_CONFLICT')
      return { success: true, data: updated }
    })
  })

  // 9. Approve job completion
  fastify.post<{ Params: { id: string } }>('/:id/approve-completion', async (request) => {
    const { id: jobId } = request.params
    const job = await JobService.getJobInOrg(jobId, requireTenant(request).orgId)

    if (job.status !== 'COMPLETED') {
      throw new AppError('Job must be COMPLETED before approval.', 400, 'INVALID_JOB_STATE')
    }

    return {
      success: true,
      data: { message: 'Job completion approved.' },
    }
  })
}
