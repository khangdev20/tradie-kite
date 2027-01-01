import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import {
  repeatBoardSchema, repeatResultSchema, type RepeatAction, type RepeatQuery, type RepeatResult,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobTypes } from '../db/schema/job-types'
import { serviceReminders as reminders } from '../db/schema/job-operations'
import { jobs } from '../db/schema/jobs'
import { smsPreferences } from '../db/schema/sms-preferences'
import { AppError } from '../utils/errors'
import { EntitlementService } from './entitlement.service'
import { InternalAuditService } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'
import { PartnerWebhookService } from './partner-webhook.service'
import { candidates, message, permission, preview } from './repeat-candidates'
import { sendTransactionalSms } from './sms.service'
import { inWindow, mobile } from './sms/config'
import { preference } from './sms/preferences'
import { quoteLine } from './sms/quote-reminder'

const changed = () => new AppError('Review the latest work and contact choices.', 409, 'REPEAT_CHANGED')
type Entry = Awaited<ReturnType<typeof preview>>['entries'][number]
type Delivery = { entry: Entry; reminderId: string; query: RepeatQuery }

export async function repeatBoard(org: ResolvedOrg, actor: string, query: RepeatQuery) {
  return db.transaction(async tx => {
    await requirePanelActor(tx, org, actor)
    const { entries, hasMore } = await preview(tx, org, query)
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: org.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    return repeatBoardSchema.parse({ rows: entries.map(e => e.item), hasMore, today, timezone: org.timezone })
  })
}

async function setCycle(tx: DbTransaction, orgId: string, entry: Entry, cycle: Extract<RepeatAction, {action: 'cycle'}>['cycle']) {
  let jobTypeId: string | null = null
  if (cycle) {
    const [type] = await tx.insert(jobTypes).values({ orgId, name: cycle.service, repeatEveryDays: cycle.days })
      .onConflictDoUpdate({
        target: [jobTypes.orgId, jobTypes.name], set: { repeatEveryDays: cycle.days, updatedAt: new Date() },
        // Changing an interval is safe only when no other job uses the service.
        setWhere: sql`${jobTypes.repeatEveryDays} = ${cycle.days} or not exists (
          select from jobs other where other.org_id = ${orgId} and other.job_type_id = ${jobTypes.id}
            and other.id <> ${entry.row.id})`,
      }).returning({ id: jobTypes.id })
    if (!type) throw new AppError('Choose a distinct service name.', 409, 'CYCLE_CONFLICT')
    jobTypeId = type.id
  }
  const [saved] = await tx.update(jobs).set({ jobTypeId, version: sql`${jobs.version}+1` })
    .where(and(eq(jobs.orgId, orgId), eq(jobs.id, entry.row.id), eq(jobs.version, entry.row.version),
      inArray(jobs.status, ['COMPLETED', 'INVOICED']))).returning({ id: jobs.id })
  if (!saved) throw changed()
}

async function createDraft(tx: DbTransaction, org: ResolvedOrg, entry: Entry) {
  const { row } = entry
  const [contact] = await tx.select({ address: customers.address, suburb: customers.suburb, state: customers.state,
    postcode: customers.postcode }).from(customers)
    .where(and(eq(customers.orgId, org.orgId), eq(customers.id, row.customer_id), eq(customers.phone, row.phone))).for('share')
  if (!contact) throw changed()
  await EntitlementService.consumeJobSlot(org.ownerId, tx)
  const [draft] = await tx.insert(jobs).values({
    ...contact, orgId: org.orgId, tradieId: org.ownerId, customerId: row.customer_id,
    status: 'DRAFT', title: row.service ?? row.title, jobTypeId: row.type_id, jobType: row.service,
    scheduledAt: null, estimatedDurationMin: 60,
  }).returning({ id: jobs.id })
  return draft.id
}

async function scheduleDraft(tx: DbTransaction, orgId: string, { row }: Entry) {
  const [job] = await tx.update(jobs).set({ status: 'UPCOMING', version: sql`${jobs.version}+1`, scheduledAt: null })
    .where(and(eq(jobs.id, row.id), eq(jobs.orgId, orgId), eq(jobs.status, 'DRAFT'), eq(jobs.version, row.version)))
    .returning({ id: jobs.id })
  if (!job) throw changed()
  await tx.update(customers).set({ totalJobs: sql`${customers.totalJobs}+1`, lastJobAt: new Date() })
    .where(and(eq(customers.orgId, orgId), eq(customers.id, row.customer_id)))
  await PartnerWebhookService.enqueue(tx, { orgId, type: 'job.created', eventId: job.id, data: { jobId: job.id, status: 'UPCOMING' } })
}

async function reserve(tx: DbTransaction, org: ResolvedOrg, entry: Entry, draft: boolean) {
  const { row, item, phone } = entry
  if (!row.due_on || (draft ? !item.canDraft : item.state !== 'ready')) throw changed()
  if (phone) {
    const pref = await preference(tx, org.orgId, phone)
    const current = permission(pref)
    if (current === 'stopped' || (!draft && current !== 'ready')) throw changed()
  }
  const bookedJobId = draft ? await createDraft(tx, org, entry) : null
  const values = { jobTypeId: row.type_id, dueOn: row.due_on, bookedJobId, pendingAt: draft ? null : new Date() }
  const [record] = row.reminder_id
    ? await tx.update(reminders).set(values).where(and(eq(reminders.orgId, org.orgId), eq(reminders.id, row.reminder_id),
        isNull(reminders.bookedJobId), isNull(reminders.pendingAt), draft ? undefined : isNull(reminders.sentAt)))
        .returning({ id: reminders.id })
    : await tx.insert(reminders).values({
        ...values, orgId: org.orgId, customerId: row.customer_id, quiet: !row.type_id,
        sourceJobId: row.type_id ? row.id : null,
      }).onConflictDoNothing().returning({ id: reminders.id })
  if (!record) throw changed()
  return { id: record.id, bookedJobId }
}

// Re-authorise the individual message after checking legacy STOP and rate limits.
// Never keep a database transaction open across the SMS provider request.
async function deliver(org: ResolvedOrg, ctx: PanelWriteContext, { entry, reminderId, query }: Delivery) {
  const { orgId } = org
  const { phone, row, item } = entry
  if (!phone) throw changed()
  const target = and(eq(reminders.orgId, orgId), eq(reminders.id, reminderId))
  let outcome: keyof RepeatResult = 'uncertain'
  try {
    await sendTransactionalSms({
      orgId, to: phone, purpose: 'service_reminder', timezone: org.timezone,
      beforeServiceSend: () => db.transaction(async tx => {
        const actor = await requirePanelActor(tx, org, ctx.profileId)
        const from = quoteLine(orgId)
        const [current] = await candidates(tx, org, query, [item.id])
        const pref = await preference(tx, orgId, phone)
        if (!current?.pending || current.sent || current.reminder_id !== reminderId || current.version !== row.version ||
            current.customer_id !== row.customer_id || mobile(current.phone) !== phone || current.customer !== row.customer ||
            !pref || permission(pref) !== 'ready' || !from || from !== entry.from ||
            !inWindow(actor.timezone, new Date()) || message(org, current) !== item.sms) throw changed()
        await tx.update(smsPreferences).set({ lastServiceSmsAt: new Date() })
          .where(and(eq(smsPreferences.orgId, orgId), eq(smsPreferences.id, pref.id)))
        return { from, body: item.sms }
      }),
    })
    outcome = 'changed'
  } catch (error) {
    if (error instanceof AppError && error.code !== 'SMS_UNKNOWN') outcome = 'skipped'
  }
  await db.transaction(async tx => {
    if (outcome !== 'uncertain') {
      await tx.update(reminders).set({ pendingAt: null, sentAt: outcome === 'changed' ? new Date() : null }).where(target)
    }
    await InternalAuditService.write({ orgId, profileId: ctx.profileId, requestId: ctx.requestId,
      entity: 'service_reminder', entityId: reminderId, action: 'service.' + (outcome === 'changed' ? 'submitted' : outcome) }, tx)
  })
  return outcome
}

export async function changeRepeat(org: ResolvedOrg, ctx: PanelWriteContext, body: RepeatAction) {
  const { orgId } = org
  const intent = panelWriteIntent(orgId, ctx, 'repeat.' + body.action, body)
  const deliveries: Delivery[] = []
  const result = await db.transaction(async (tx): Promise<RepeatResult> => {
    const actor = await requirePanelActor(tx, org, ctx.profileId)
    const saved = await intent.claim(tx)
    if (saved) return repeatResultSchema.parse(saved.response)
    // Serialise bookings and service changes for this tenant. Concurrent panels
    // must re-read the source job and existing reservation before writing.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'repeat:' + orgId}, 0))`)
    const query: RepeatQuery = { view: body.action === 'cycle' ? 'history' : body.action === 'schedule' ? 'drafts' : body.view, page: 1 }
    const selected = 'rows' in body ? body.rows : [body]
    const { entries } = await preview(tx, org, query, selected.map(row => row.id))
    if (entries.length !== selected.length || entries.some(({ item }) =>
      !selected.some(row => row.id === item.id && row.revision === item.revision))) throw changed()
    if (body.action === 'sms' && new Set(entries.map(e => e.phone)).size !== entries.length)
      throw new AppError('Choose one reminder per mobile number.', 409, 'REPEAT_DUPLICATE')
    const summary = { changed: 0, uncertain: 0, skipped: 0 }
    for (const entry of entries) {
      let entityId = entry.item.id
      if (body.action === 'cycle') await setCycle(tx, orgId, entry, body.cycle)
      else if (body.action === 'schedule') await scheduleDraft(tx, orgId, entry)
      else {
        const record = await reserve(tx, org, entry, body.action === 'draft')
        entityId = record.bookedJobId ?? record.id
        if (body.action === 'sms') deliveries.push({ entry, query, reminderId: record.id })
      }
      await InternalAuditService.write({ orgId, requestId: ctx.requestId, profileId: ctx.profileId, accountId: actor.accountId,
        action: 'repeat.' + body.action, entity: body.action === 'sms' ? 'service_reminder' : 'job', entityId }, tx)
      summary.changed++
    }
    if (!deliveries.length) await intent.complete(tx, summary)
    return summary
  })
  if (!deliveries.length) return result
  result.changed = 0
  for (const delivery of deliveries) result[await deliver(org, ctx, delivery)]++
  await db.transaction(tx => intent.complete(tx, result))
  return result
}
