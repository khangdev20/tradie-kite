import { EntitlementService } from './entitlement.service'
import { createHash, randomUUID } from 'node:crypto'
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { z } from 'zod'
import { db } from '../config/db'
import { idempotencyKeys } from '../db/schema/audit'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { notifications } from '../db/schema/notifications'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { NotificationService, type TradieNotification } from './notification.service'

export const publicProfile = and(
  eq(tradies.publicProfileEnabled, true),
  eq(tradies.isActive, true),
  isNull(tradies.deletedAt),
  isNotNull(tradies.publicProfileSlug),
  sql`length(trim(${tradies.publicProfileSlug})) > 0`,
)

// A current renewal supersedes older expired documents of the same kind.
export const acceptsRequests = sql<boolean>`${tradies.isOnboarded} and exists (
  select 1 from organisations o where o.owner_id = "tradies"."id" and o.kind = 'personal' and o.is_active
) and not exists (
  select 1 from trade_documents d where d.tradie_id = "tradies"."id"
    and d.doc_type in ('TRADE_LICENCE','PUBLIC_LIABILITY_INSURANCE','WHITE_CARD')
    and (d.status = 'EXPIRED' or (d.status in ('VERIFIED','EXPIRING_SOON') and d.expires_at <= now()))
    and not exists (
      select 1 from trade_documents renewed where renewed.tradie_id = d.tradie_id
        and renewed.doc_type = d.doc_type and renewed.status in ('VERIFIED','EXPIRING_SOON')
        and (renewed.expires_at is null or renewed.expires_at > now())
    )
)`

const requestBody = z
  .object({
    profileId: z.string().uuid(),
    name: z.string().trim().min(1).max(100),
    phone: z
      .string()
      .trim()
      .max(24)
      .transform((value) => value.replace(/[ ()-]/g, '').replace(/^04/, '+614'))
      .pipe(z.string().regex(/^\+614\d{8}$/)),
    suburb: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(1500),
    preferredTime: z.string().trim().max(100).optional(),
    consent: z.literal(true),
  })
  .strict()

const missing = () => new AppError('This profile is no longer available.', 404, 'NOT_FOUND')

export async function submitPublicRequest(slug: string, keyHeader: unknown, body: unknown) {
  const key = z.string().uuid().safeParse(keyHeader)
  const parsed = requestBody.safeParse(body)
  if (!key.success || !parsed.success) {
    throw new AppError('Check your details and consent before sending.', 422, 'VALIDATION')
  }
  const input = parsed.data
  const [recipient] = await db
    .select({ tradieId: tradies.id, orgId: organisations.id })
    .from(tradies)
    .innerJoin(organisations, eq(organisations.ownerId, tradies.id))
    .where(
      and(
        publicProfile,
        eq(tradies.publicProfileSlug, slug),
        eq(tradies.id, input.profileId),
        eq(organisations.kind, 'personal'),
        eq(organisations.isActive, true),
      ),
    )
  if (!recipient) throw missing()
  const { tradieId, orgId } = recipient
  const scope = `public.request:${orgId}`
  const requestHash = createHash('sha256').update(JSON.stringify({ slug, input })).digest('hex')

  const result = await withTenant(orgId, () =>
    db.transaction(async (tx) => {
      const [claim] = await tx
        .insert(idempotencyKeys)
        .values({
          scope,
          orgId,
          key: key.data,
          requestHash,
          expiresAt: new Date(Date.now() + 7 * 86_400_000),
        })
        .onConflictDoNothing()
        .returning({ id: idempotencyKeys.id })
      if (!claim) {
        const [previous] = await tx
          .select()
          .from(idempotencyKeys)
          .where(and(eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key.data)))
        if (previous?.requestHash !== requestHash || previous.status !== 'completed') {
          throw new AppError('This request key was already used.', 409, 'IDEMPOTENCY_CONFLICT')
        }
        return { receipt: previous.response }
      }

      // Serialize with unpublish, slug changes and workspace deactivation.
      const [profile] = await tx
        .select({ allowed: acceptsRequests })
        .from(tradies)
        .innerJoin(organisations, eq(organisations.ownerId, tradies.id))
        .where(
          and(
            publicProfile,
            eq(tradies.id, tradieId),
            eq(tradies.publicProfileSlug, slug),
            eq(organisations.id, orgId),
            eq(organisations.isActive, true),
          ),
        )
        .for('share')
      if (!profile) throw missing()
      if (!profile.allowed) throw new AppError('This tradie has paused new requests.', 409, 'REQUESTS_PAUSED')

      // Never change an existing customer from information supplied by a public visitor.
      const [existing] = await tx
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.orgId, orgId),
            eq(customers.tradieId, tradieId),
            eq(customers.phone, input.phone),
            eq(customers.name, input.name),
          ),
        )
        .limit(1)
      const customer =
        existing ??
        (
          await tx
            .insert(customers)
            .values({
              orgId,
              tradieId,
              name: input.name,
              phone: input.phone,
              suburb: input.suburb,
              source: 'CUSTOMER_BOOKING',
            })
            .returning({ id: customers.id })
        )[0]
      const reference = randomUUID()
      const [job] = await tx
        .insert(jobs)
        .values({
          orgId,
          tradieId,
          customerId: customer.id,
          source: 'CUSTOMER_BOOKING',
          status: 'DRAFT',
          enquiryId: reference,
          title: input.description.split('\n')[0].slice(0, 100),
          suburb: input.suburb,
          address: input.suburb,
          description: input.preferredTime
            ? `${input.description}\n\nPreferred time: ${input.preferredTime}`
            : input.description,
        })
        .returning({ id: jobs.id })
      const notification: TradieNotification = {
        type: 'JOB_ASSIGNED',
        title: 'New job request',
        body: 'Open the request to review the work and respond.',
        data: { kind: 'PUBLIC_REQUEST', jobId: job.id, orgId, decision: 'PENDING' },
      }
      await tx.insert(notifications).values({
        ...notification,
        id: reference,
        orgId,
        tradieId,
        body: `${input.suburb} · ${input.description.slice(0, 100)}`,
      })
      const receipt = { reference }
      await tx
        .update(idempotencyKeys)
        .set({ status: 'completed', response: receipt })
        .where(eq(idempotencyKeys.id, claim.id))
      return { receipt, notification, reference }
    }),
  )
  if (result.notification) {
    void NotificationService.pushStored(tradieId, result.reference, result.notification)
  }
  return result.receipt
}

export async function decidePublicRequest(orgId: string, tradieId: string, jobId: string, body: unknown) {
  const parsed = z
    .object({ decision: z.enum(['ACCEPTED', 'DECLINED']) })
    .strict()
    .safeParse(body)
  if (!parsed.success || !z.string().uuid().safeParse(jobId).success)
    throw new AppError('Invalid decision.', 422, 'VALIDATION')
  const { decision } = parsed.data
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.id, jobId),
          eq(jobs.orgId, orgId),
          eq(jobs.tradieId, tradieId),
          eq(jobs.source, 'CUSTOMER_BOOKING'),
        ),
      )
      .for('update')
    if (!job?.enquiryId) throw new AppError('Request not found.', 404, 'NOT_FOUND')
    const [notice] = await tx
      .select()
      .from(notifications)
      .where(
        and(eq(notifications.id, job.enquiryId), eq(notifications.orgId, orgId), eq(notifications.tradieId, tradieId)),
      )
    const data = notice?.data as Record<string, unknown> | undefined
    if (data?.kind !== 'PUBLIC_REQUEST' || data.jobId !== jobId)
      throw new AppError('Request not found.', 404, 'NOT_FOUND')
    if (data.decision === decision) return { decision }
    if (data.decision !== 'PENDING' || job.status !== 'DRAFT') {
      throw new AppError('This request has already been answered.', 409, 'REQUEST_DECIDED')
    }
    const now = new Date()
    const accepted = decision === 'ACCEPTED'
    if (accepted) await EntitlementService.consumeJobSlot(tradieId, tx)
    await tx
      .update(jobs)
      .set({ status: accepted ? 'UPCOMING' : 'CANCELLED', version: job.version + 1, updatedAt: now })
      .where(eq(jobs.id, jobId))
    await tx
      .update(notifications)
      .set({
        data: { ...data, decision },
        isRead: true,
        readAt: notice.readAt ?? now,
      })
      .where(eq(notifications.id, notice.id))
    if (accepted && job.customerId) {
      await tx
        .update(customers)
        .set({ totalJobs: sql`${customers.totalJobs} + 1`, lastJobAt: now, updatedAt: now })
        .where(and(eq(customers.orgId, orgId), eq(customers.id, job.customerId)))
    }
    return { decision }
  })
}
