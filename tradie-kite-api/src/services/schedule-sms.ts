import { and, eq } from 'drizzle-orm'
import type { AssignmentResult } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customers } from '../db/schema/customers'
import { jobs } from '../db/schema/jobs'
import { organisations } from '../db/schema/teams'
import type { ResolvedOrg } from './internal-org.service'
import { requirePanelActor } from './panel-create.service'
import { AppError } from '../utils/errors'
import { legacyStop, sendTransactionalSms } from './sms.service'
import { keys, mac, mobile, inWindow, SCHEDULE_VERSION, unavailable } from './sms/config'
import { preference } from './sms/preferences'
import { quoteLine, smsSegments } from './sms/quote-reminder'

export const reviewChanged = () => new AppError('Review the updated appointment SMS.', 409, 'SCHEDULE_SMS_CHANGED')

// Only Core knows the number and signing key. Bind the preview to a single recipient,
// business, appointment, assignee and consent event. Never store the text in audit or replay data.
export async function scheduleMessage(tx: DbTransaction, org: ResolvedOrg, customerId: string | null,
  jobId: string, profileId: string, at: Date) {
  if (!customerId || at <= new Date() || !inWindow(org.timezone, new Date())) return
  const from = quoteLine(org.orgId)
  if (!from || !org.name.trim() || org.name.length > 100 || /[\r\n]/.test(org.name)) return
  const [customer] = await tx.select({ raw: customers.phone }).from(customers)
    .where(and(eq(customers.orgId, org.orgId), eq(customers.id, customerId))).for('share')
  const phone = mobile(customer?.raw ?? '')
  if (!phone || await legacyStop(org.orgId, customer.raw)) return
  const row = await preference(tx, org.orgId, phone)
  const atOptIn = row?.scheduleConsentAt
  if (!atOptIn || atOptIn > new Date() || row.scheduleConsentSource !== 'inbound_keyword' ||
      row.scheduleConsentVersion !== SCHEDULE_VERSION || (row.stoppedAt && row.stoppedAt >= atOptIn)) return
  const when = new Intl.DateTimeFormat('en-AU', { timeZone: org.timezone, weekday: 'short', day: 'numeric',
    month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(at)
  const text = `${org.name.trim()}: Your booking has been updated. Appointment: ${when}. Reply STOP to opt out.`
  const revision = mac(keys()[0].secret, JSON.stringify([org.orgId, jobId, customerId, profileId, at, phone, from, atOptIn, text]))
  return { phone, from, preview: { text, revision, suffix: phone.slice(-4), segments: smsSegments(text) } }
}

export async function notifySchedule(org: ResolvedOrg, actorId: string, jobId: string, version: number,
  message: NonNullable<Awaited<ReturnType<typeof scheduleMessage>>>): Promise<AssignmentResult['notification']> {
  try {
    await sendTransactionalSms({
      purpose: 'schedule_change', orgId: org.orgId, to: message.phone, body: message.preview.text, timezone: org.timezone,
      beforeScheduleSend: () => db.transaction(async tx => {
        const actor = await requirePanelActor(tx, org, actorId)
        const [business] = await tx.select({ name: organisations.name }).from(organisations).where(eq(organisations.id, org.orgId))
        const [saved] = await tx.select().from(jobs).where(and(eq(jobs.orgId, org.orgId), eq(jobs.id, jobId),
          eq(jobs.version, version), eq(jobs.status, 'UPCOMING'))).for('share')
        if (!saved?.scheduledAt || !saved.assignedProfileId || actor.timezone !== org.timezone || business.name !== org.name)
          throw unavailable()
        const current = await scheduleMessage(tx, org, saved.customerId, jobId, saved.assignedProfileId, saved.scheduledAt)
        if (current?.preview.revision !== message.preview.revision) throw reviewChanged()
        return current.from
      }),
    })
    return 'submitted'
  } catch (error) {
    return error instanceof AppError && error.code === 'SMS_UNKNOWN' ? 'unknown' : 'not_sent'
  }
}
