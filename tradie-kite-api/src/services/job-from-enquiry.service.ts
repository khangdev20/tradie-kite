import { requirePanelActor } from './panel-create.service'
import { EntitlementService } from './entitlement.service'
import { enquiryCustomer, enquiryJobContext, findEnquiryJob } from './enquiry-customer'
import { quotes } from '../db/schema/quotes'
import { and, eq, sql } from 'drizzle-orm'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { CreateJobFromEnquiryBody } from '@tradiemate/contracts'
import { db } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { idempotencyKeys } from '../db/schema/audit'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { MapboxService } from './mapbox.service'
import { AppError } from '../utils/errors'

export class JobFromEnquiryService {
  static async create(org: ResolvedOrg, input: CreateJobFromEnquiryBody, audit?: {
    key: string
    requestId: string
    profileId?: string | null
  }) {
    const { orgId, ownerId } = org
    const scope = `internal.jobs.from-enquiry:${orgId}`
    const keyWhere = audit && and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, audit.key))
    const sourceWhere = and(eq(jobs.orgId, orgId), eq(jobs.enquiryId, input.enquiryId))
    const address = input.address?.trim() || input.suburb?.trim() || 'Address TBC'
    const isWebsite = input.intakeChannel === 'website'
    const fromCall = input.intakeChannel === 'missed_call'
    const { source: jobSource } = enquiryJobContext(input)
    const requestHash = [input.enquiryId, input.customerId ?? '', input.createNewCustomer ? 'new' : ''].join(':')

    return withTenant(orgId, async () => {
      const [known] = await db.select({ id: jobs.id }).from(jobs).where(sourceWhere).limit(1)
      const geocodeTarget = input.address?.trim() || input.suburb?.trim()
      const point = known || !geocodeTarget ? null : await MapboxService.geocodeAddress(geocodeTarget).catch(() => null)

      return db.transaction(async (tx) => {
        if (audit?.profileId) await requirePanelActor(tx, org, audit.profileId)
        if (audit) {
          const [claim] = await tx.insert(idempotencyKeys).values({
            orgId, scope, key: audit.key, requestHash,
            expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          }).onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] }).returning({ id: idempotencyKeys.id })
          if (!claim) {
            const [previous] = await tx.select({ hash: idempotencyKeys.requestHash }).from(idempotencyKeys).where(keyWhere)
            if (previous?.hash !== requestHash) {
              throw new AppError('This key belongs to a different enquiry.', 409, 'IDEMPOTENCY_CONFLICT')
            }
          }
        }

        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`panel-enquiry:${orgId}:${input.enquiryId}`}, 0))`)
        const [linked] = await tx.select({ id: quotes.id, customerId: quotes.customerId, jobId: quotes.jobId })
          .from(quotes).where(and(eq(quotes.orgId, orgId), eq(quotes.enquiryId, input.enquiryId))).for('update')
        const existing = await findEnquiryJob(tx, orgId, input.enquiryId, linked)
        async function linkQuote(jobId: string) {
          if (linked && !linked.jobId) await tx.update(quotes).set({ jobId, enquiryJob: null })
            .where(and(eq(quotes.orgId, orgId), eq(quotes.id, linked.id)))
        }
        if (existing?.customerId) {
          await linkQuote(existing.id)
          const result = { jobId: existing.id, customerId: existing.customerId }
          if (keyWhere) await tx.update(idempotencyKeys).set({ response: result, status: 'completed' }).where(keyWhere)
          return result
        }

        if (audit?.profileId && !isWebsite) await EntitlementService.consumeJobSlot(ownerId, tx)
        const customer = linked ? { id: linked.customerId } : await enquiryCustomer(tx, org, input)

        // F05 (ADR-0173): do not invent an appointment time at button-click. Leave scheduledAt null until confirmed.
        const [job] = await tx.insert(jobs).values({
          orgId, tradieId: ownerId, customerId: customer.id, enquiryId: input.enquiryId,
          callLogId: fromCall ? input.enquiryId : undefined,
          title: input.message.slice(0, 100) || `Enquiry from ${input.customerName}`,
          description: input.message, address, suburb: input.suburb?.trim() || null, photos: input.photoKeys,
          source: jobSource, urgency: 'FLEXIBLE', jobType: isWebsite ? 'Website' : 'Panel enquiry', status: 'UPCOMING',
          scheduledAt: null, estimatedDurationMin: 60,
          lat: point ? String(point.latitude) : null, lng: point ? String(point.longitude) : null,
        }).returning({ id: jobs.id })
        await linkQuote(job.id)
        await tx.update(customers).set({
          totalJobs: sql`${customers.totalJobs} + 1`, lastJobAt: new Date(), updatedAt: new Date(),
        }).where(and(eq(customers.id, customer.id), eq(customers.orgId, orgId)))

        const result = { jobId: job.id, customerId: customer.id }
        if (audit && keyWhere) {
          await InternalAuditService.write({
            orgId, requestId: audit.requestId, profileId: audit.profileId, action: 'job.from_enquiry',
            entity: 'job', entityId: job.id, changes: {
              customerId: customer.id,
              enquiryId: input.enquiryId,
              sourceChannel: input.sourceChannel,
              intakeChannel: input.intakeChannel ?? (isWebsite ? 'website' : 'panel_manual'),
            },
          }, tx)
          await tx.update(idempotencyKeys).set({ response: result, status: 'completed' }).where(keyWhere)
        }
        return result
      })
    })
  }
}
