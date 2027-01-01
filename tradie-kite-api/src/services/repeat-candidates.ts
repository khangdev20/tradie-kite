import { sql } from 'drizzle-orm'
import type { RepeatQuery, RepeatRow } from '@tradiemate/contracts'
import { type DbTransaction } from '../config/db'
import type { smsPreferences } from '../db/schema/sms-preferences'
import { createHmac } from 'node:crypto'
import { env } from '../config/env'
import type { ResolvedOrg } from './internal-org.service'
import { legacyStop } from './sms.service'
import { DAY, inWindow, mobile, SERVICE_VERSION } from './sms/config'
import { preferenceRows } from './sms/preferences'
import { quoteLine, smsSegments } from './sms/quote-reminder'

type Candidate = {
  id: string; customer_id: string; customer: string; phone: string; title: string; service: string | null
  type_id: string | null; days: number | null; last_on: string; due_on: string | null; version: number
  reminder_id: string | null; sent: boolean; pending: boolean
}
export const pageSize = 20

// Due work uses the latest completed job per customer and service. Quiet customers
// can predate imported job records. Rank their actual spend inside Core only.
export async function candidates(tx: DbTransaction, org: ResolvedOrg, query: RepeatQuery, ids?: string[]) {
  const { orgId, timezone } = org
  const { view, q, page } = query
  const today = sql`(now() at time zone ${timezone})::date`
  const completed = sql`(coalesce(j.completed_at,j.scheduled_at,j.created_at) at time zone ${timezone})::date`
  const due = sql`${completed} + t.repeat_every_days`
  const quietDue = sql`((c.last_job_at at time zone ${timezone})::date + interval '12 months')::date`
  const search = q ? sql`and position(lower(${q}) in lower(customer || ' ' || title || ' ' || coalesce(service,''))) > 0` : sql``
  const selected = ids ? sql`and id in (${sql.join(ids.map(id => sql`${id}::uuid`), sql`, `)})` : sql``
  const order = view === 'quiet' ? sql`spend desc, id` : view === 'due' ? sql`due_on, id` : sql`last_on desc, id`

  let source
  if (view === 'quiet') {
    source = sql`select c.id, c.id customer_id, c.name customer, c.phone, 'Customer follow-up' title,
      null::text service, null::uuid type_id, null::int days, 0 version,
      (c.last_job_at at time zone ${timezone})::date last_on, ${quietDue} due_on,
      r.id reminder_id, r.sent_at is not null sent, r.pending_at is not null pending,
      coalesce((select sum(case when i.status='PAID' then i.total_cents else i.paid_cents end)
        from invoices i where i.org_id=c.org_id and i.customer_id=c.id and i.status in ('PAID','SENT','OVERDUE')),
        c.total_spent_cents) spend
      from customers c left join service_reminders r on r.org_id=c.org_id and r.customer_id=c.id
        and r.quiet and r.due_on=${quietDue}
      where c.org_id=${orgId} and c.last_job_at <= now() - interval '12 months' and r.booked_job_id is null
        and not exists (select from jobs j where j.org_id=c.org_id and j.customer_id=c.id and
          (j.status not in ('COMPLETED','INVOICED','CANCELLED') or
            (j.status in ('COMPLETED','INVOICED') and coalesce(j.completed_at,j.scheduled_at,j.created_at) > now() - interval '12 months')))`
  } else if (view === 'drafts') {
    source = sql`select j.id, j.customer_id, c.name customer, c.phone, j.title, t.name service,
      t.id type_id, t.repeat_every_days days, j.version, (j.created_at at time zone ${timezone})::date last_on,
      r.due_on, r.id reminder_id, r.sent_at is not null sent, r.pending_at is not null pending
      from service_reminders r join jobs j on j.org_id=r.org_id and j.id=r.booked_job_id and j.status='DRAFT'
      join customers c on c.org_id=j.org_id and c.id=j.customer_id
      left join job_types t on t.org_id=j.org_id and t.id=j.job_type_id where r.org_id=${orgId}`
  } else {
    const filter = view === 'history' ? sql`` : sql`and t.repeat_every_days is not null and ${due} <= ${today} + 60
      and r.booked_job_id is null and not exists (
        select from jobs newer where newer.org_id=j.org_id and newer.customer_id=j.customer_id
          and newer.job_type_id=j.job_type_id and newer.status <> 'CANCELLED' and
          (newer.status not in ('COMPLETED','INVOICED') or
            (coalesce(newer.completed_at,newer.scheduled_at,newer.created_at),newer.id)
              > (coalesce(j.completed_at,j.scheduled_at,j.created_at),j.id)))`
    source = sql`select j.id, j.customer_id, c.name customer, c.phone, j.title, t.name service, t.id type_id,
      t.repeat_every_days days, j.version, ${completed} last_on, ${due} due_on,
      r.id reminder_id, r.sent_at is not null sent, r.pending_at is not null pending
      from jobs j join customers c on c.org_id=j.org_id and c.id=j.customer_id
      left join job_types t on t.org_id=j.org_id and t.id=j.job_type_id
      left join service_reminders r on r.org_id=j.org_id and r.source_job_id=j.id
      where j.org_id=${orgId} and j.status in ('COMPLETED','INVOICED') ${filter}`
  }
  const ranking = view === 'quiet' ? sql`where spend > 0 order by spend desc, id limit 20` : sql``
  return tx.execute<Candidate>(sql`with work as (${source}), ranked as (select * from work ${ranking})
    select id, customer_id, customer, phone, title, service, type_id, days, version,
      to_char(last_on,'YYYY-MM-DD') last_on, to_char(due_on,'YYYY-MM-DD') due_on, reminder_id, sent, pending
    from ranked where true ${selected} ${search} order by ${order}
    limit ${pageSize + 1} offset ${(page - 1) * pageSize}`)
}

type Preference = typeof smsPreferences.$inferSelect

export function permission(pref?: Preference): RepeatRow['state'] {
  const optedIn = pref?.serviceConsentAt && pref.serviceConsentAt <= new Date() &&
    pref.serviceConsentVersion === SERVICE_VERSION && pref.serviceConsentSource === 'inbound_keyword'
  if (pref?.stoppedAt && (!optedIn || pref.stoppedAt >= pref.serviceConsentAt!)) return 'stopped'
  if (!optedIn) return 'no_consent'
  if (pref.lastServiceSmsAt && pref.lastServiceSmsAt.getTime() > Date.now() - DAY) return 'recent'
  return 'ready'
}

export function message(org: ResolvedOrg, row: Candidate) {
  return org.name + (row.service
    ? ': Your ' + row.service + ' service is due on ' + row.due_on + '. Reply to arrange a visit.'
    : ': Need another visit? Reply to arrange a service.') + '\nReply STOP to opt out.'
}

export async function preview(tx: DbTransaction, org: ResolvedOrg, query: RepeatQuery, ids?: string[]) {
  const records = await candidates(tx, org, query, ids)
  const rows = records.slice(0, pageSize)
  const view = query.view
  const batch = view === 'due' || view === 'quiet'
  const phones = rows.flatMap(row => mobile(row.phone) ?? [])
  const prefs = batch ? await preferenceRows(tx, org.orgId, phones).catch(() => null) : null
  const from = quoteLine(org.orgId)
  const ready = from && org.name.trim() && !/[\r\n]/.test(org.name) && org.name.length <= 100
  const entries = await Promise.all(rows.map(async row => {
    const phone = mobile(row.phone)
    const pref = phone && prefs?.get(phone)
    const stop = batch && phone ? await legacyStop(org.orgId, row.phone).catch(() => null) : false
    const consent = permission(pref || undefined)
    const blocked = stop || consent === 'stopped'
    const unavailable = !prefs || stop === null
    const state: RepeatRow['state'] = view === 'history' ? 'history' : view === 'drafts' ? 'draft'
      : blocked ? 'stopped' : unavailable ? 'unavailable' : row.sent ? 'sent' : row.pending ? 'pending'
      : !phone ? 'not_mobile' : consent !== 'ready' ? consent : !ready ? 'unavailable'
      : !inWindow(org.timezone, new Date()) ? 'quiet_hours' : 'ready'
    const sms = state === 'ready' ? message(org, row) : null
    const item: RepeatRow = {
      id: row.id, customer: row.customer, title: row.title, lastOn: row.last_on, dueOn: row.due_on,
      service: row.service, days: row.days, state, phoneSuffix: phone?.slice(-4) ?? null,
      canDraft: batch && !unavailable && !blocked && !row.pending, sms, segments: sms ? smsSegments(sms) : 0,
      revision: createHmac('sha256', env.JWT_SECRET)
        .update(JSON.stringify(['repeat', org.orgId, view, row, state, sms, batch && from, pref && pref.serviceConsentAt]))
        .digest('hex'),
    }
    return { item, row, phone, from }
  }))
  return { entries, hasMore: records.length > pageSize }
}
