import { and, eq, inArray } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import {
  panelCustomerCreatedSchema, panelJobCreatedSchema, type PanelCustomerCreateBody, type PanelJobCreateBody,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { idempotencyKeys } from '../db/schema/audit'
import { customers } from '../db/schema/customers'
import { profiles } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { InternalAuditService, InternalIdempotency } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { matchingContacts } from './enquiry-customer'
import { JobService } from './job.service'
import { localInstant } from './match-hours'
import { PartnerWebhookService } from './partner-webhook.service'

type Command =
  | { entity: 'customer'; body: PanelCustomerCreateBody }
  | { entity: 'job'; body: PanelJobCreateBody }
export type PanelWriteContext = { key: string; profileId: string; requestId: string }

const owner = alias(tradies, 'owner')

export async function requirePanelActor(exec: typeof db | DbTransaction, org: ResolvedOrg, profileId: string) {
  const query = exec.select({
    tradeType: owner.tradeType, gstRegistered: organisations.gstRegistered,
    accountId: profiles.accountId, role: profiles.role, onboarded: owner.isOnboarded, timezone: organisations.timezone,
  }).from(organisations)
    .innerJoin(owner, eq(owner.id, organisations.ownerId))
    .innerJoin(profiles, eq(profiles.orgId, organisations.id))
    .innerJoin(tradies, eq(tradies.id, profiles.accountId))
    .where(and(
      eq(organisations.id, org.orgId), eq(organisations.ownerId, org.ownerId), eq(organisations.isActive, true),
      eq(owner.isActive, true), eq(tradies.isActive, true), eq(profiles.id, profileId),
      eq(profiles.status, 'active'), inArray(profiles.role, ['owner', 'manager']),
    ))
  const [actor] = await (exec === db ? query : query.for('share'))
  if (!actor) throw new AppError('Your current profile cannot make this change.', 403, 'FORBIDDEN_ROLE')
  return actor
}

export async function requirePanelOwner(exec: typeof db | DbTransaction, org: ResolvedOrg, profileId: string) {
  const actor = await requirePanelActor(exec, org, profileId)
  if (actor.role !== 'owner' || actor.accountId !== org.ownerId) {
    throw new AppError('Only the business owner can access payments and reports.', 403, 'FORBIDDEN_ROLE')
  }
  return actor
}

async function requireCustomer(exec: typeof db | DbTransaction, orgId: string, id: string) {
  const query = exec.select({ id: customers.id }).from(customers)
    .where(and(eq(customers.orgId, orgId), eq(customers.id, id)))
  const [customer] = await (exec === db ? query : query.for('key share'))
  if (!customer) throw new AppError('Select a customer from this business.', 404, 'CUSTOMER_NOT_FOUND')
}

export function scheduledTime(body: Pick<PanelJobCreateBody, 'day' | 'time' | 'timezone'>, actor: Awaited<ReturnType<typeof requirePanelActor>>) {
  if (!actor.onboarded) {
    throw new AppError('The owner needs to complete onboarding before adding jobs.', 403, 'ONBOARDING_INCOMPLETE')
  }
  const zone = actor.timezone ?? 'Australia/Brisbane'
  if (zone !== body.timezone) {
    throw new AppError('Your business timezone changed. Check the day and time again.', 409, 'TIMEZONE_CHANGED')
  }
  const instant = localInstant(body.day, body.time, zone)
  if (!Number.isFinite(instant)) {
    throw new AppError('This local time is missing or occurs twice. Choose a different time.', 422, 'INVALID_LOCAL_TIME')
  }
  return new Date(instant).toISOString()
}

/** Claims and completes an intent in the same transaction as the business
 * change. Only persist a safe result (IDs or dates), never a private link. */
export function panelWriteIntent(orgId: string, ctx: PanelWriteContext, operation: string, payload: unknown) {
  const { profileId, key } = ctx
  const scope = `panel.${operation}:${orgId}:${profileId}`
  const requestHash = InternalIdempotency.hashRequest(payload)
  const keyWhere = and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))

  async function prior(exec: typeof db | DbTransaction) {
    const [existing] = await exec.select().from(idempotencyKeys).where(keyWhere)
    if (!existing) return
    if (existing.requestHash !== requestHash || existing.status !== 'completed') {
      throw new AppError('This save key is already in use.', 409, 'IDEMPOTENCY_CONFLICT')
    }
    return existing
  }

  async function claim(tx: DbTransaction) {
    const [inserted] = await tx.insert(idempotencyKeys).values({
      orgId, scope, key, requestHash, expiresAt: new Date(Date.now() + 30 * 86_400_000),
    }).onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] })
      .returning({ id: idempotencyKeys.id })
    if (inserted) return
    const saved = await prior(tx)
    if (!saved) throw new AppError('Try this save again.', 409, 'IDEMPOTENCY_CONFLICT')
    return saved
  }

  return { prior, claim, complete: (tx: DbTransaction, result: unknown) => InternalIdempotency.complete(scope, key, result, tx) }
}

/** ADR-0156: the created row, quota, audit and safe replay result commit together. */
export async function createPanelRecord(org: ResolvedOrg, command: Command, ctx: PanelWriteContext) {
  const { orgId, ownerId } = org
  const { profileId, requestId } = ctx
  const { entity, body } = command
  const intent = panelWriteIntent(orgId, ctx, `create.${entity}`, body)
  const schema = entity === 'job' ? panelJobCreatedSchema : panelCustomerCreatedSchema

  // Only send a valid, authorised job address for geocoding. Keep external
  // I/O outside row locks and recheck permission and references when writing.
  let point: Awaited<ReturnType<typeof JobService.coordinates>> = { lat: null, lng: null }
  if (entity === 'job') {
    const actor = await requirePanelActor(db, org, profileId)
    const saved = await intent.prior(db)
    if (saved) return schema.parse(saved.response)
    scheduledTime(body, actor)
    if (body.customerId) await requireCustomer(db, orgId, body.customerId)
    point = await JobService.coordinates(body.address)
  }

  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    const saved = await intent.claim(tx)
    if (saved) return schema.parse(saved.response)

    let result
    if (entity === 'customer') {
      const { confirmDuplicate, ...fields } = body
      const matches = await matchingContacts(tx, orgId, fields.phone)
      if (matches.length && !confirmDuplicate) {
        throw new AppError('Choose a customer or confirm a new record.', 409, 'CUSTOMER_AMBIGUOUS', { candidates: matches })
      }
      const [customer] = await tx.insert(customers).values({
        ...fields, orgId, tradieId: ownerId, source: 'MANUAL',
      }).returning({ id: customers.id })
      result = panelCustomerCreatedSchema.parse(customer)
    } else {
      const scheduledAt = scheduledTime(body, actor)
      if (body.customerId) await requireCustomer(tx, orgId, body.customerId)
      const { job } = await JobService.insertJob(tx, ownerId, {
        title: body.title, address: body.address, customerId: body.customerId, customerName: body.customerName,
        customerPhone: body.customerPhone, scheduledAt, source: 'MANUAL',
      }, orgId, point).catch(error => {
        if (error instanceof AppError && error.statusCode === 409 && error.code === 'VALIDATION_ERROR') {
          throw new AppError('Multiple customers match. Choose an existing customer.', 409, 'CUSTOMER_AMBIGUOUS')
        }
        throw error
      })
      result = panelJobCreatedSchema.parse({ jobId: job.id, customerId: job.customerId, scheduledAt })
      await PartnerWebhookService.enqueue(tx, {
        orgId, type: 'job.created', eventId: job.id, data: { jobId: job.id, status: job.status },
      })
    }

    await InternalAuditService.write({
      orgId, requestId, profileId, accountId: actor.accountId, entity, action: `${entity}.created`,
      entityId: 'jobId' in result ? result.jobId : result.id,
    }, tx)
    await intent.complete(tx, result)
    return result
  })
}
