import { withTenant } from '@tradiemate/contracts/tenant-db'
import { redis } from '../utils/redis'
import { InternalOrgService } from './internal-org.service'
import { createHmac, randomUUID } from 'node:crypto'
import { and, asc, eq, isNull, lt, sql } from 'drizzle-orm'
import { quoteReference, type QuotesSummary } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { env } from '../config/env'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { quotes } from '../db/schema/quotes'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { requirePanelActor } from './panel-create.service'
import { legacyStop, sendTransactionalSms } from './sms.service'
import { inWindow, mobile, keys, lines } from './sms/config'
import { lockReminderPermission, quoteLine, reminderPermissions, smsSegments } from './sms/quote-reminder'

const changed = () => new AppError('The reminder list changed. Review the recipients again.', 409, 'NUDGE_GROUP_CHANGED')
const limit = 20
const cutoff = sql`now() - interval '72 hours'`

export function validQuote(org: ResolvedOrg) {
  return sql`(${quotes.validUntil} is null or ${quotes.validUntil} >= (now() at time zone ${org.timezone}::text)::date)`
}

function waiting(org: ResolvedOrg) {
  return and(eq(quotes.orgId, org.orgId), eq(quotes.status, 'sent'), validQuote(org),
    sql`${quotes.sentAt} < ${cutoff}`, lt(quotes.nudgeCount, 2), isNull(quotes.nudgePending),
    sql`(${quotes.lastNudgedAt} is null or ${quotes.lastNudgedAt} <= ${cutoff})`)
}

// A follow-up task is useful even when the business cannot send SMS.
export function staleQuotesForOverview(org: ResolvedOrg) {
  return db.select({ id: quotes.id, customerName: customers.name, sentAt: quotes.sentAt }).from(quotes)
    .innerJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
    .where(waiting(org)).orderBy(asc(quotes.sentAt), asc(quotes.id)).limit(5)
}

// sent_at is the original confirmed send. A manual reminder consumes the same
// allowance. A first delivery after day seven must not generate a catch-up pair.
function automaticDue() {
  return and(eq(quotes.autoNudgeEnabled, true), sql`(
    ${quotes.nudgeCount} = 0 or
    (${quotes.sentAt} <= now() - interval '168 hours' and
     ${quotes.lastNudgedAt} < ${quotes.sentAt} + interval '168 hours')
  )`)
}

function candidates(exec: typeof db | DbTransaction, org: ResolvedOrg, id?: string, automatic = false, after?: string) {
  return exec.select({
    profileId: quotes.autoNudgeProfileId, id: quotes.id, customerId: customers.id, customerName: customers.name, phone: customers.phone,
    optionGstRegistered: quotes.optionGstRegistered,
    totalCents: quotes.totalCents, gstCents: quotes.gstCents, sentAt: quotes.sentAt, validUntil: quotes.validUntil,
    count: quotes.nudgeCount, business: organisations.name, zone: organisations.timezone,
    title: sql<string>`coalesce(nullif(trim(${jobs.title}), ''), (
      select qi.description from quote_items qi where qi.org_id = ${quotes.orgId} and qi.quote_id = ${quotes.id}
      order by qi.sort_order, qi.created_at, qi.id limit 1), 'Quoted work')`,
  }).from(quotes)
    .innerJoin(customers, and(eq(customers.orgId, quotes.orgId), eq(customers.id, quotes.customerId)))
    .innerJoin(organisations, eq(organisations.id, quotes.orgId))
    .leftJoin(jobs, and(eq(jobs.orgId, quotes.orgId), eq(jobs.id, quotes.jobId), eq(jobs.customerId, quotes.customerId)))
    .where(and(waiting(org), after ? sql`${quotes.id} > ${after}` : undefined, automatic ? automaticDue() : undefined, eq(organisations.timezone, org.timezone),
      sql`${quotes.validUntil} is not null and btrim(${customers.phone}) <> ''`, id ? eq(quotes.id, id) : undefined))
    .orderBy(...(automatic ? [asc(quotes.id)] : [asc(quotes.sentAt), asc(quotes.id)]))
}

type Row = Awaited<ReturnType<typeof candidates>>[number]
function prepare(row: Row, phone: string, consent: string, from: string) {
  const reference = quoteReference(row.id)
  const jobTitle = row.title.replace(/\s+/g, ' ').trim() || 'Quoted work'
  const startingPrice = row.optionGstRegistered != null
  const includesGst = row.optionGstRegistered ?? (row.gstCents > 0)
  const total = (startingPrice ? 'from AUD $' : 'AUD $') + (row.totalCents / 100).toFixed(2)
  const message = `${row.business}: Any questions about quote ${reference} for ${jobTitle} (${total}${includesGst ? ' incl. GST' : ', no GST'})? Reply STOP to opt out.`
  const preview = {
    quoteId: row.id, customerName: row.customerName, phoneEnding: phone.slice(-4), reference, jobTitle,
    ...(startingPrice && { startingPrice }),
    totalCents: row.totalCents, gstCents: row.gstCents, message, segments: smsSegments(message),
  }
  return { preview, phone, from, consent, customerId: row.customerId, sentAt: row.sentAt, zone: row.zone,
    count: row.count, expiry: row.validUntil }
}
type Prepared = ReturnType<typeof prepare>
function revision(rows: Prepared[]) {
  return createHmac('sha256', env.JWT_SECRET).update(JSON.stringify(rows)).digest('hex')
}

async function review(org: ResolvedOrg): Promise<{ rows: Prepared[]; reason?: QuotesSummary['nudgeUnavailable'] }> {
  const from = quoteLine(org.orgId)
  if (!from || !org.name.trim() || org.name.length > 100 || /[\r\n]/.test(org.name)) return { rows: [], reason: 'setup' }
  if (!inWindow(org.timezone, new Date())) return { rows: [], reason: 'hours' }
  const rows: Prepared[] = []
  // Apply consent and STOP before the batch limit so excluded customers cannot hide eligible ones.
  for (let offset = 0; rows.length < limit; offset += 64) {
    const batch = await candidates(db, org).limit(64).offset(offset)
    if (!batch.length) break
    const numbers = batch.flatMap(r => mobile(r.phone) ?? [])
    const permissions = await reminderPermissions(org.orgId, numbers)
    const permitted = await Promise.all(batch.map(async row => {
      const phone = mobile(row.phone)
      const consent = phone && permissions.get(phone)
      if (!phone || !consent || await legacyStop(org.orgId, row.phone)) return null
      return prepare(row, phone, consent, from)
    }))
    for (const item of permitted) if (item && rows.length < limit) rows.push(item)
    if (batch.length < 64) break
  }
  return { rows }
}

export async function reminderPreview(org: ResolvedOrg) {
  // A preference/Redis outage must not take quote reads down, or enable blind sends.
  const { rows, reason } = await review(org).catch(() => ({ rows: [], reason: 'preferences' as const }))
  return { nudgeEligibleCount: rows.length, nudgeRevision: revision(rows),
    nudgeRecipients: rows.map(row => row.preview), nudgeUnavailable: reason }
}

// Run after rate/STOP checks immediately before the provider call. A committed pending ID
// keeps retries out even if the process dies after dispatch or the provider times out.
async function reserve(org: ResolvedOrg, profileId: string, item: Prepared, claim: string, automatic: boolean) {
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    const [row] = await candidates(tx, org, item.preview.quoteId, automatic).for('update', { of: quotes })
    if (automatic && (!actor.onboarded || row?.profileId !== profileId || !await automationOnline(org.orgId))) throw changed()
    const phone = row && mobile(row.phone)
    const from = quoteLine(org.orgId)
    if (!phone || !from || !inWindow(row.zone, new Date())) throw changed()
    const permission = await lockReminderPermission(tx, org.orgId, phone)
    if (!permission || revision([prepare(row, phone, permission, from)]) !== revision([item])) throw changed()
    await tx.update(quotes).set({ nudgePending: claim })
      .where(and(eq(quotes.orgId, org.orgId), eq(quotes.id, row.id)))
    return from
  })
}

export async function nudgeQuotes(org: ResolvedOrg, requestId: string, profileId: string,
  nudgeRevision: string, quoteIds: string[]) {
  await requirePanelActor(db, org, profileId)
  const { rows } = await review(org)
  const batch = rows.filter(row => quoteIds.includes(row.preview.quoteId))
  if (!batch.length || batch.length !== quoteIds.length || revision(rows) !== nudgeRevision) throw changed()
  let nudged = 0
  for (const item of batch) {
    try {
      await deliver(org, profileId, item, requestId, false)
      nudged++
    } catch (error) {
      if (error instanceof AppError && ['SMS_OPTED_OUT', 'SMS_RATE_LIMITED'].includes(error.code)) continue
      throw error
    }
  }
  return { nudged }
}

async function deliver(org: ResolvedOrg, profileId: string, item: Prepared, requestId: string, automatic: boolean) {
  const claim = randomUUID()
  const id = item.preview.quoteId
  const sent = await sendTransactionalSms({
    orgId: org.orgId, to: item.phone, body: item.preview.message, purpose: 'quote_nudge',
    timezone: org.timezone, beforeQuoteSend: () => reserve(org, profileId, item, claim, automatic),
  })
  await db.transaction(async tx => {
    const [recorded] = await tx.update(quotes).set({
      nudgeCount: sql`${quotes.nudgeCount} + 1`, lastNudgedAt: new Date(), nudgePending: null,
    }).where(and(eq(quotes.orgId, org.orgId), eq(quotes.id, id), eq(quotes.nudgePending, claim)))
      .returning({ id: quotes.id })
    if (!recorded) throw changed()
    await InternalAuditService.write({ orgId: org.orgId, action: 'quote.nudged', entity: 'quote', entityId: id,
      requestId, profileId, source: automatic ? 'worker' : 'panel', changes: { automatic, messageId: sent.messageId, segments: item.preview.segments } }, tx)
  })
}

const heartbeat = 'worker:quote-reminders:v1'

export async function automationOnline(orgId: string) {
  if (env.SMS_QUOTE_AUTOMATION_ENABLED !== 'true' || redis.status !== 'ready' || !quoteLine(orgId)) return false
  try {
    return keys().length > 0 && await redis.exists(heartbeat) === 1
  } catch {
    return false
  }
}

// Scan only configured two-way lines. PostgreSQL owns the durable schedule and
// claim. A worker crash after reservation leaves a pending ID for reconciliation.
export async function dispatchQuoteReminders() {
  if (env.SMS_QUOTE_AUTOMATION_ENABLED !== 'true' || redis.status !== 'ready') return 0
  await redis.set(heartbeat, '1', 'EX', 180)
  let delivered = 0
  for (const { orgId } of lines()) {
    if (!await automationOnline(orgId)) continue
    await withTenant(orgId, async () => {
      const org = await InternalOrgService.requireActiveOrg(orgId)
      const from = quoteLine(orgId)
      if (!from || !inWindow(org.timezone, new Date()) || !org.name.trim() || org.name.length > 100 || /[\r\n]/.test(org.name)) return
      let after: string | undefined
      let sent = 0
      while (sent < limit) {
        const batch = await candidates(db, org, undefined, true, after).limit(64)
        if (!batch.length) break
        const permissions = await reminderPermissions(orgId, batch.flatMap(row => mobile(row.phone) ?? []))
        for (const row of batch) {
          after = row.id
          const phone = mobile(row.phone)
          const consent = phone && permissions.get(phone)
          if (!phone || !consent || !row.profileId || await legacyStop(orgId, row.phone)) continue
          try {
            await deliver(org, row.profileId, prepare(row, phone, consent, from), randomUUID(), true)
            delivered++
            if (++sent === limit) break
          } catch (error) {
            if (!(error instanceof AppError && ['SMS_OPTED_OUT', 'SMS_RATE_LIMITED', 'NUDGE_GROUP_CHANGED'].includes(error.code))) {
              console.warn('[Quotes] Automatic reminder unavailable or pending review')
            }
          }
        }
        if (batch.length < 64) break
      }
    }).catch(() => console.warn('[Quotes] Skipped unavailable reminder configuration'))
  }
  return delivered
}
