import { formatInTimeZone } from 'date-fns-tz'
import { createHash } from 'node:crypto'
import { jobNotesBodySchema } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { idempotencyKeys } from '../db/schema/audit'
import { EntitlementService } from './entitlement.service'
import { jobs } from '../db/schema/jobs'
import { customers } from '../db/schema/customers'
import { eq, and, inArray, sql } from 'drizzle-orm'
import { AppError } from '../utils/errors'
import { MapboxService } from './mapbox.service'
import { PartnerWebhookService } from './partner-webhook.service'

export type JobStatus =
  | 'DRAFT'
  | 'UPCOMING'
  | 'COMMUTING'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'INVOICED'
  | 'CANCELLED'

const VALID_TRANSITIONS: Record<JobStatus, JobStatus[]> = {
  DRAFT: ['UPCOMING', 'CANCELLED'],
  UPCOMING: ['COMMUTING', 'IN_PROGRESS', 'CANCELLED'],
  COMMUTING: ['ARRIVED', 'IN_PROGRESS', 'CANCELLED'],
  ARRIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['INVOICED', 'CANCELLED'],
  INVOICED: [],
  CANCELLED: [],
}

export interface CreateJobInput {
  title: string
  customerName?: string
  customerPhone?: string
  customerId?: string
  description?: string
  jobType?: string
  address: string
  scheduledAt?: string
  appointmentTimeZone?: string
  estimatedDurationMin?: number
  urgency?: 'EMERGENCY' | 'TODAY' | 'THIS_WEEK' | 'FLEXIBLE'
  source?: 'MANUAL' | 'PHONE_CALL' | 'CUSTOMER_BOOKING' | 'REFERRAL' | 'WEBSITE'
  notes?: string
}

// A wall time and an explicit offset identify exactly one instant, even during a fold.
// Round-trip in the claimed zone to reject both gaps and invented offsets.
export function checkAppointment({ scheduledAt, appointmentTimeZone }: {
  scheduledAt?: string; appointmentTimeZone?: string
}) {
  if (!appointmentTimeZone) return
  if (scheduledAt && /[+-]\d{2}:\d{2}$/.test(scheduledAt) && Number.isFinite(Date.parse(scheduledAt))) {
    const rendered = formatInTimeZone(new Date(scheduledAt), appointmentTimeZone, "yyyy-MM-dd'T'HH:mm:ssxxx")
    if (rendered === scheduledAt.replace(/\.\d+(?=[+-])/, '')) return
  }
  throw new AppError('Choose a valid time and offset for this appointment.', 422, 'INVALID_APPOINTMENT_TIME')
}

export class JobService {
  /** Maps legacy/client status aliases to canonical API statuses. */
  static normalizeStatus(status: string): JobStatus {
    if (status === 'PENDING') return 'UPCOMING'
    return status as JobStatus
  }

  static validateTransition(currentStatus: JobStatus, targetStatus: JobStatus): boolean {
    if (currentStatus === targetStatus) return true
    const allowed = VALID_TRANSITIONS[currentStatus] || []
    return allowed.includes(targetStatus)
  }

  static formatJobResponse(
    job: typeof jobs.$inferSelect,
    customer?: Pick<typeof customers.$inferSelect, 'name' | 'phone'> | null
  ) {
    return {
      ...job,
      customerName: customer?.name ?? null,
      customerPhone: customer?.phone ?? null,
    }
  }

  static async findOrCreateCustomer(
    orgId: string,
    tradieId: string,
    name: string,
    phone: string,
    exec: DbTransaction | typeof db = db,
  ) {
    // A household can share a phone. Only reuse an unambiguous name and number pair.
    const digits = phone.replace(/\D/g, '').replace(/^61(?=\d{9}$)/, '0')
    const numbers = /^0\d{9}$/.test(digits) ? [digits, '61' + digits.slice(1)] : [digits]
    const matches = await exec
      .select()
      .from(customers)
      .where(and(
        eq(customers.orgId, orgId),
        sql`lower(trim(${customers.name})) = lower(${name})`,
        inArray(sql`regexp_replace(${customers.phone}, '[^0-9]', '', 'g')`, numbers),
      ))
      .limit(2)

    if (matches.length > 1) {
      throw new AppError('More than one customer matches. Start this job from Customers.', 409, 'VALIDATION_ERROR')
    }
    if (matches.length === 1) return matches[0]

    const [created] = await exec
      .insert(customers)
      .values({
        tradieId,
        orgId,
        name,
        phone: phone.replace(/\s/g, ''),
        source: 'MANUAL',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    return created
  }

  static async createJob(tradieId: string, input: CreateJobInput, orgId: string, save?: { profileId: string; key: string }) {
    checkAppointment(input)
    const customerId = input.customerId ?? null
    let customerRecord: Pick<typeof customers.$inferSelect, 'name' | 'phone'> | null = null

    if (customerId) {
      const [customer] = await db
        .select()
        .from(customers)
        .where(and(eq(customers.id, customerId), eq(customers.orgId, orgId)))
        .limit(1)
      if (!customer) {
        throw new AppError(
          'Customer not found or does not belong to you.',
          400,
          'CUSTOMER_NOT_FOUND'
        )
      }
      customerRecord = customer ?? null
    }

    const point = await this.coordinates(input.address)

    const { newJob, replay } = await db.transaction(async tx => {
      // Direct and queued retries share the original job.sync scope. The claim,
      // job, quota use and returned ID must commit in the same transaction.
      let claimId: string | undefined
      if (save) {
        const scope = `job.sync:${orgId}:${save.profileId}`
        const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex')
        const [claim] = await tx.insert(idempotencyKeys).values({
          orgId, scope, key: save.key, requestHash, expiresAt: new Date(Date.now() + 30 * 86_400_000),
        }).onConflictDoNothing().returning({ id: idempotencyKeys.id })
        if (!claim) {
          const [previous] = await tx.select().from(idempotencyKeys).where(and(
            eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, save.key),
          ))
          if (previous?.requestHash !== requestHash || typeof previous.response !== 'string') {
            throw new AppError('This operation was used for another job.', 409, 'IDEMPOTENCY_CONFLICT')
          }
          const [existing] = await tx.select({
            job: jobs, customer: { name: customers.name, phone: customers.phone },
          }).from(jobs)
            .leftJoin(customers, and(eq(customers.id, jobs.customerId), eq(customers.orgId, orgId)))
            .where(and(eq(jobs.id, previous.response), eq(jobs.orgId, orgId), eq(jobs.tradieId, tradieId)))
          if (!existing) throw new AppError('Job unavailable.', 409, 'JOB_NOT_FOUND')
          customerRecord = existing.customer
          return { newJob: existing.job, replay: true }
        }
        claimId = claim.id
      }
      const { job, inlineCustomer } = await this.insertJob(tx, tradieId, input, orgId, point)
      if (inlineCustomer) customerRecord = inlineCustomer

      if (claimId) {
        await tx.update(idempotencyKeys).set({ status: 'completed', response: job.id })
          .where(and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.id, claimId)))
      }
      return { newJob: job, replay: false }
    })

    if (replay) return this.formatJobResponse(newJob, customerRecord)
    await PartnerWebhookService.enqueue(db, {
      orgId,
      type: 'job.created',
      data: { jobId: newJob.id, status: newJob.status },
      eventId: newJob.id,
    }).catch(() => undefined)

    return this.formatJobResponse(newJob, customerRecord)
  }

  /** Shared by mobile sync and the Panel. The caller verifies any selected
   * customer in this org and owns the transaction and replay record. */
  static async insertJob(
    tx: DbTransaction,
    tradieId: string,
    input: CreateJobInput,
    orgId: string,
    { lat, lng }: { lat: string | null; lng: string | null },
  ) {
    let customerId = input.customerId ?? null
    let inlineCustomer: typeof customers.$inferSelect | undefined
    await EntitlementService.consumeJobSlot(tradieId, tx)
    if (!customerId && input.customerName && input.customerPhone) {
      inlineCustomer = await this.findOrCreateCustomer(
        orgId, tradieId, input.customerName, input.customerPhone, tx,
      )
      customerId = inlineCustomer.id
    }

    const [job] = await tx
      .insert(jobs)
      .values({
        tradieId,
        orgId,
        customerId,
        title: input.title,
        description: input.description ?? null,
        jobType: input.jobType ?? 'Repair',
        status: 'UPCOMING',
        urgency: input.urgency ?? 'FLEXIBLE',
        source: input.source ?? 'MANUAL',
        appointmentTimeZone: input.appointmentTimeZone,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : new Date(),
        estimatedDurationMin: input.estimatedDurationMin ?? 60,
        address: input.address,
        notes: input.notes ?? null,
        lat,
        lng,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning()

    if (customerId) {
      await tx
        .update(customers)
        .set({
          totalJobs: sql`total_jobs + 1`,
          lastJobAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(customers.id, customerId), eq(customers.orgId, orgId)))
    }
    return { job, inlineCustomer }
  }

  static async getJobInOrg(jobId: string, orgId: string) {
    const [row] = await db
      .select({ job: jobs, customer: customers })
      .from(jobs)
      .leftJoin(customers, and(eq(jobs.customerId, customers.id), eq(customers.orgId, orgId)))
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)

    if (!row) {
      throw new AppError('Job not found or you do not have permission to view it.', 404, 'JOB_NOT_FOUND')
    }

    return this.formatJobResponse(row.job, row.customer)
  }

  static async updateNotes(jobId: string, orgId: string, input: unknown) {
    const parsed = jobNotesBodySchema.safeParse(input)
    if (!parsed.success) throw new AppError('Invalid job notes.', 422, 'INVALID_JOB_NOTES')
    const { notes, baseNotes } = parsed.data
    const scope = and(eq(jobs.id, jobId), eq(jobs.orgId, orgId))

    // Compare only the field the user edited. Queued status changes keep their job version.
    if (baseNotes !== undefined && baseNotes !== notes) {
      const [updated] = await db.update(jobs)
        .set({ notes, updatedAt: new Date() })
        .where(and(scope, sql`coalesce(${jobs.notes}, '') = ${baseNotes}`))
        .returning()
      if (updated) return updated
    }

    // An identical save (including a lost response) needs no new write.
    const [current] = await db.select().from(jobs).where(scope).limit(1)
    if (!current) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
    if ((current.notes ?? '') === notes) return current
    throw new AppError('Check the latest job notes before saving your changes.', 409, 'NOTES_CONFLICT')
  }

  static async coordinates(address: string) {
    // Unresolved addresses remain editable and never get a fabricated map pin.
    const match = await MapboxService.geocodeAddress(address).catch(() => null)
    return match
      ? { lat: match.latitude.toString(), lng: match.longitude.toString() }
      : { lat: null, lng: null }
  }

  private static requiresAppointment(job: typeof jobs.$inferSelect) {
    // A quote accepted online creates a job directly, without an enquiry.
    return (job.source === 'CUSTOMER_BOOKING' && !!job.enquiryId) ||
      (job.source === 'WEBSITE' && !job.enquiryId)
  }

  static requireScheduledRequest(job: typeof jobs.$inferSelect) {
    if (this.requiresAppointment(job) &&
        (!job.scheduledAt || !job.address?.trim() || job.address.trim().toLowerCase() === job.suburb?.trim().toLowerCase())) {
      throw new AppError('Confirm the job time and street address first.', 409, 'SCHEDULE_REQUIRED')
    }
  }

  static async scheduleRequest(jobId: string, orgId: string, tradieId: string,
    input: { scheduledAt: string; appointmentTimeZone?: string; address: string; estimatedDurationMin: number; expectedVersion: number },
    lock: (tx: DbTransaction) => Promise<typeof jobs.$inferSelect>) {
    const job = await this.getJobInOrg(jobId, orgId)
    if (!this.requiresAppointment(job) || job.tradieId !== tradieId) {
      throw new AppError('Request not found.', 404, 'NOT_FOUND')
    }
    if (job.status !== 'UPCOMING') {
      throw new AppError('Only accepted, upcoming requests can be scheduled.', 409, 'INVALID_JOB_TRANSITION')
    }
    const address = input.address.trim()
    if (address.toLowerCase() === job.suburb?.trim().toLowerCase() || !/\S+\s+\S+/.test(address)) {
      throw new AppError('Enter the street address, including the suburb.', 422, 'ADDRESS_REQUIRED')
    }
    checkAppointment(input)
    const scheduledAt = new Date(input.scheduledAt)
    const coords = await this.coordinates(address)
    return db.transaction(async tx => {
      const job = await lock(tx)
      if (job.tradieId !== tradieId || !this.requiresAppointment(job) || job.status !== 'UPCOMING') {
        throw new AppError('Check the latest request.', 409, 'INVALID_JOB_TRANSITION')
      }
      // Retrying after a lost response is safe if the exact booking is already present.
      if (job.scheduledAt?.getTime() === scheduledAt.getTime() && job.address === address &&
          job.estimatedDurationMin === input.estimatedDurationMin &&
          (!input.appointmentTimeZone || job.appointmentTimeZone === input.appointmentTimeZone)) return job

      const [updated] = await tx.update(jobs).set({
        address, scheduledAt, appointmentTimeZone: input.appointmentTimeZone, ...coords, estimatedDurationMin: input.estimatedDurationMin,
        reminderSentAt: sql`case when ${jobs.scheduledAt} = ${scheduledAt.toISOString()}::timestamptz then ${jobs.reminderSentAt} end`,
        version: sql`${jobs.version} + 1`, updatedAt: new Date(),
      }).where(and(eq(jobs.orgId, orgId), eq(jobs.id, jobId), eq(jobs.tradieId, tradieId),
        eq(jobs.status, 'UPCOMING'), eq(jobs.version, input.expectedVersion))).returning()
      if (!updated) throw new AppError('This booking changed. Check the latest details.', 409, 'VERSION_CONFLICT')
      return updated
    })
  }

  static async transitionStatus(
    jobId: string,
    orgId: string,
    targetStatus: JobStatus,
    expectedVersion?: number,
    write?: { tx: DbTransaction; job: typeof jobs.$inferSelect },
  ) {
    const normalizedTarget = this.normalizeStatus(targetStatus)
    const job = write?.job ?? await this.getJobInOrg(jobId, orgId)
    const currentStatus = this.normalizeStatus(job.status as string)
    const currentVersion = Number(job.version ?? 1)

    if (job.source === 'CUSTOMER_BOOKING' && job.enquiryId && currentStatus === 'DRAFT') {
      throw new AppError('Respond to this request in Notifications.', 409, 'REQUEST_DECISION_REQUIRED')
    }
    if (currentStatus === 'UPCOMING' && ['COMMUTING', 'IN_PROGRESS'].includes(normalizedTarget)) {
      this.requireScheduledRequest(job)
    }
    if (!this.validateTransition(currentStatus, normalizedTarget)) {
      throw new AppError(
        `Cannot transition status directly from ${currentStatus} to ${normalizedTarget}.`,
        400,
        'INVALID_JOB_TRANSITION',
      )
    }

    if (currentStatus === normalizedTarget) {
      // Idempotent retry of the same status is OK only when the caller's version still matches.
      if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
        throw new AppError(
          'This job was updated by another request. Refresh and try again.',
          409,
          'JOB_VERSION_CONFLICT',
          { jobId, expectedStatus: currentStatus, expectedVersion },
        )
      }
      return job
    }

    const updateFields: Record<string, unknown> = {
      status: normalizedTarget,
      version: sql`${jobs.version} + 1`,
      updatedAt: new Date(),
    }

    if (normalizedTarget === 'COMMUTING') {
      updateFields.commutingStartedAt = new Date()
    } else if (normalizedTarget === 'ARRIVED') {
      updateFields.arrivedAt = new Date()
    } else if (normalizedTarget === 'IN_PROGRESS') {
      updateFields.startedAt = new Date()
    } else if (normalizedTarget === 'COMPLETED') {
      updateFields.completedAt = new Date()
    }

    const predicates = [
      eq(jobs.id, jobId),
      eq(jobs.orgId, orgId),
      eq(jobs.status, currentStatus as any),
      eq(jobs.version, expectedVersion ?? currentVersion),
    ]

    const [updatedJob] = await (write?.tx ?? db)
      .update(jobs)
      .set(updateFields)
      .where(and(...predicates))
      .returning()

    if (!updatedJob) {
      throw new AppError(
        'This job was updated by another request. Refresh and try again.',
        409,
        'JOB_VERSION_CONFLICT',
        { jobId, expectedStatus: currentStatus, expectedVersion: expectedVersion ?? currentVersion },
      )
    }

    if (normalizedTarget === 'COMPLETED') {
      await PartnerWebhookService.enqueue(write?.tx ?? db, {
        orgId,
        type: 'job.completed',
        data: { jobId: updatedJob.id, status: updatedJob.status, version: updatedJob.version },
        eventId: updatedJob.id,
      }).catch(() => undefined)
    }

    return updatedJob
  }
}
