import { randomUUID } from 'node:crypto'
import { and, asc, count, eq, isNotNull, lte } from 'drizzle-orm'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { isGoogleReviewUrl, reviewSettingsSchema, type ReviewSettingsWrite } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { env } from '../config/env'
import { customerWebOrigin } from '../config/integrations'
import { customers } from '../db/schema/customers'
import { invoices } from '../db/schema/invoices'
import { jobs } from '../db/schema/jobs'
import { organisations as orgs } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { redis } from '../utils/redis'
import { customerUrl } from '../utils/tracking-link'
import { issueLink, requireReviewable } from './customer-link.service'
import { InternalAuditService } from './internal-audit.service'
import { InternalOrgService, type ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelOwner, type PanelWriteContext } from './panel-create.service'
import { sendTransactionalSms } from './sms.service'
import { DAY, inWindow, keys, lines, mac, mobile, REVIEW_VERSION, unavailable } from './sms/config'
import { preference, readable } from './sms/preferences'
import { quoteLine } from './sms/quote-reminder'

const heartbeat = 'worker:review-requests:v1'
type Invoice = typeof invoices.$inferSelect

async function ready(tx: DbTransaction, org: ResolvedOrg, google: string | null) {
  if (env.SMS_REVIEW_AUTOMATION_ENABLED !== 'true' || redis.status !== 'ready' || !quoteLine(org.orgId) ||
      !org.name.trim() || /[\r\n]/.test(org.name) || org.name.length > 100) return false
  try {
    if (!google) customerWebOrigin()
    new Intl.DateTimeFormat('en-AU', { timeZone: org.timezone })
    if (!keys().length || !await redis.exists(heartbeat).catch(() => 0)) return false
    return await readable(tx, org.orgId)
  } catch (error) {
    if (error instanceof AppError || error instanceof RangeError) return false
    throw error
  }
}

async function settings(tx: DbTransaction, org: ResolvedOrg) {
  const [row] = await tx.select({ since: orgs.autoReviewEnabledAt, googleReviewUrl: orgs.googleReviewUrl,
    revision: orgs.reviewSettingsRevision }).from(orgs).where(eq(orgs.id, org.orgId))
  const totals = await tx.select({ state: invoices.reviewState, total: count() }).from(invoices)
    .where(and(eq(invoices.orgId, org.orgId), isNotNull(invoices.reviewState))).groupBy(invoices.reviewState)
  const states = new Map(totals.map(item => [item.state, item.total]))
  return reviewSettingsSchema.parse({
    enabled: !!row.since, revision: row.revision, googleReviewUrl: row.googleReviewUrl,
    ready: await ready(tx, org, row.googleReviewUrl), timezone: org.timezone,
    pending: states.get('scheduled') ?? 0, submitted: states.get('submitted') ?? 0, uncertain: states.get('claimed') ?? 0,
  })
}

export function readReviewSettings(org: ResolvedOrg, profileId: string) {
  return db.transaction(async tx => {
    await requirePanelOwner(tx, org, profileId)
    return settings(tx, org)
  })
}

export function changeReviewSettings(org: ResolvedOrg, ctx: PanelWriteContext, body: ReviewSettingsWrite) {
  const { orgId } = org
  const intent = panelWriteIntent(orgId, ctx, 'review.settings', body)
  return db.transaction(async tx => {
    // Acquire the write lock before requirePanelOwner takes shared locks.
    await tx.select({ id: orgs.id }).from(orgs).where(eq(orgs.id, orgId)).for('update')
    const actor = await requirePanelOwner(tx, org, ctx.profileId)
    const previous = await intent.claim(tx)
    if (previous) return reviewSettingsSchema.parse(previous.response)
    if (body.enabled && !await ready(tx, org, body.googleReviewUrl))
      throw new AppError('Review invitations are unavailable.', 409, 'SMS_NOT_READY')
    const [updated] = await tx.update(orgs).set({
      autoReviewEnabledAt: body.enabled ? new Date() : null, googleReviewUrl: body.googleReviewUrl,
      reviewSettingsRevision: body.revision + 1, updatedAt: new Date(),
    }).where(and(eq(orgs.id, orgId), eq(orgs.reviewSettingsRevision, body.revision))).returning({ id: orgs.id })
    if (!updated) throw new AppError('Review settings changed.', 409, 'VERSION_CONFLICT')
    // Never redirect a previously scheduled invitation to a different destination.
    await tx.update(invoices).set({ reviewState: 'suppressed' })
      .where(and(eq(invoices.orgId, orgId), eq(invoices.reviewState, 'scheduled')))
    const result = await settings(tx, org)
    await InternalAuditService.write({ orgId, profileId: ctx.profileId, accountId: actor.accountId, requestId: ctx.requestId,
      entity: 'organisation', entityId: orgId, action: 'review.settings_changed',
      changes: { revision: result.revision, enabled: result.enabled, google: !!result.googleReviewUrl } }, tx)
    await intent.complete(tx, result)
    return result
  })
}

function recipient(secret: string, invoice: Invoice, phone: string, revision: number) {
  return mac(secret, JSON.stringify([invoice.orgId, invoice.id, invoice.customerId, invoice.jobId, phone, revision]))
}

// Part of settlement. No queue or provider calls in the payment transaction.
// Use the PAID transition time, even for a backdated cash receipt.
export async function planReview(tx: DbTransaction, invoice: Invoice, now: Date) {
  if (env.SMS_REVIEW_AUTOMATION_ENABLED !== 'true' || !invoice.customerId || !invoice.jobId || invoice.reviewState) return {}
  let key
  try { key = keys()[0] } catch { return {} }
  if (!key) return {}
  const [row] = await tx.select({ phone: customers.phone, revision: orgs.reviewSettingsRevision }).from(orgs)
    .innerJoin(customers, and(eq(customers.orgId, orgs.id), eq(customers.id, invoice.customerId)))
    .where(and(eq(orgs.id, invoice.orgId), eq(orgs.isActive, true), isNotNull(orgs.autoReviewEnabledAt)))
  const phone = row && mobile(row.phone)
  if (!phone) return {}
  return { reviewState: 'scheduled' as const, reviewDueAt: new Date(now.getTime() + 2 * DAY),
    reviewRecipientHash: recipient(key.secret, invoice, phone, row.revision) }
}

async function eligible(tx: DbTransaction, invoice: Invoice) {
  const { orgId, jobId, customerId } = invoice
  if (!jobId || !customerId || invoice.status !== 'PAID' || invoice.totalCents !== invoice.paidCents) return
  const [row] = await tx.select({ phone: customers.phone, name: orgs.name, timezone: orgs.timezone,
    google: orgs.googleReviewUrl, revision: orgs.reviewSettingsRevision }).from(orgs)
    .innerJoin(tradies, and(eq(tradies.id, orgs.ownerId), eq(tradies.isActive, true)))
    .innerJoin(customers, and(eq(customers.orgId, orgs.id), eq(customers.id, customerId)))
    .innerJoin(jobs, and(eq(jobs.orgId, orgs.id), eq(jobs.customerId, customerId), eq(jobs.id, jobId)))
    .where(and(eq(orgs.id, orgId), eq(orgs.isActive, true), isNotNull(orgs.autoReviewEnabledAt)))
  const phone = row && mobile(row.phone)
  if (!phone || !row.name.trim() || row.name.length > 100 || /[\r\n]/.test(row.name) ||
      (row.google !== null && !isGoogleReviewUrl(row.google)) ||
      !keys().some(key => recipient(key.secret, invoice, phone, row.revision) === invoice.reviewRecipientHash)) return
  const consent = await preference(tx, orgId, phone)
  if (!consent?.reviewConsentAt || consent.reviewConsentAt > new Date() ||
      consent.reviewConsentVersion !== REVIEW_VERSION || consent.reviewConsentSource !== 'inbound_keyword' ||
      (consent.stoppedAt && consent.reviewConsentAt <= consent.stoppedAt)) return
  try { await requireReviewable(tx, orgId, jobId) } catch (error) {
    if (error instanceof AppError && error.code === 'REVIEW_UNAVAILABLE') return
    throw error
  }
  return { ...row, phone, jobId }
}

function due(orgId: string) {
  return and(eq(invoices.orgId, orgId), eq(invoices.reviewState, 'scheduled'), lte(invoices.reviewDueAt, new Date()))
}

async function dispatchOne(orgId: string, id: string) {
  const target = and(eq(invoices.orgId, orgId), eq(invoices.id, id))
  const requestId = randomUUID()
  const message = await db.transaction(async tx => {
    const [invoice] = await tx.select().from(invoices).where(and(due(orgId), eq(invoices.id, id)))
      .for('update', { skipLocked: true })
    if (!invoice) return
    const row = await eligible(tx, invoice)
    if (!row) {
      await tx.update(invoices).set({ reviewState: 'suppressed' }).where(target)
      return
    }
    if (!inWindow(row.timezone, new Date())) return
    await tx.update(invoices).set({ reviewState: 'claimed' }).where(target)
    return row
  })
  if (!message) return false
  // A committed claim is never replayed on timeout or a worker crash.
  let state: 'submitted' | 'suppressed' | 'scheduled' | 'claimed' = 'claimed'
  try {
    await sendTransactionalSms({ orgId, to: message.phone, purpose: 'review_request', timezone: message.timezone ?? undefined,
      // Generate the internal token only after legacy STOP and rate limits pass.
      beforeReviewSend: () => db.transaction(async tx => {
        const [current] = await tx.select().from(invoices).where(and(target, eq(invoices.reviewState, 'claimed'))).for('update')
        const row = current && await eligible(tx, current)
        const from = quoteLine(orgId)
        if (env.SMS_REVIEW_AUTOMATION_ENABLED !== 'true' || !row || row.phone !== message.phone ||
            row.name !== message.name || row.google !== message.google || row.jobId !== message.jobId ||
            !from || !inWindow(row.timezone, new Date())) throw unavailable()
        const url = row.google ?? customerUrl('/review', row.jobId + '/' + (await issueLink(tx, orgId, row.jobId, 'review')).token)
        const body = row.name + ': How did we do? Leave a review on ' + (row.google ? 'Google' : 'TradieKite') +
          ' ' + url + '\nReply STOP to opt out.'
        return { from, body }
      }) })
    state = 'submitted'
  } catch (error) {
    if (error instanceof AppError && error.code !== 'SMS_UNKNOWN') {
      state = ['SMS_RATE_LIMITED', 'SMS_QUIET_HOURS'].includes(error.code) ? 'scheduled' : 'suppressed'
    }
  }
  await db.transaction(async tx => {
    await tx.update(invoices).set({ reviewState: state }).where(and(target, eq(invoices.reviewState, 'claimed')))
    await InternalAuditService.write({ orgId, entity: 'invoice', entityId: id, action: 'review.' + state,
      source: 'worker', requestId, changes: { google: !!message.google } }, tx)
  })
  return state === 'submitted'
}

export async function dispatchReviews() {
  if (env.SMS_REVIEW_AUTOMATION_ENABLED !== 'true' || redis.status !== 'ready') return 0
  await redis.set(heartbeat, '1', 'EX', 180)
  let submitted = 0
  for (const { orgId } of lines()) {
    if (!quoteLine(orgId)) continue
    await withTenant(orgId, async () => {
      const org = await InternalOrgService.requireActiveOrg(orgId)
      if (!inWindow(org.timezone, new Date()) || !keys().length) return
      const batch = await db.select({ id: invoices.id }).from(invoices).where(due(orgId))
        .orderBy(asc(invoices.reviewDueAt), asc(invoices.id)).limit(20)
      for (const { id } of batch) {
        if (await dispatchOne(orgId, id)) submitted++
      }
    }).catch(() => console.warn('[Reviews] Dispatch skipped for an unavailable business'))
  }
  return submitted
}
