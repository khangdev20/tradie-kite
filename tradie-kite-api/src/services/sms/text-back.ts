import { and, eq, lte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { db, type DB, type DbTransaction } from '../../config/db'
import { outbox } from '../../db/schema/outbox'
import { smsPreferences as prefs } from '../../db/schema/sms-preferences'
import { InternalAuditService } from '../internal-audit.service'
import { OutboxService } from '../outbox.service'
import { legacyStop } from '../sms.service'
import { DAY, EVENT, inWindow } from './config'
import { claimEvent, consented, preference, unsubscribeToken } from './preferences'
import { deliverText, lookupCall } from './provider'
import { configuration } from './settings'

const ttl = 5 * 60_000
const payloadSchema = z.object({
  call: z.string().regex(/^CA[a-f0-9]{32}$/i), preference: z.string().uuid(),
  consent: z.string(), revision: z.number().int(), linkVersion: z.number().int(),
}).strict()
type Call = NonNullable<Awaited<ReturnType<typeof lookupCall>>>
type Event = typeof outbox.$inferSelect

async function eligible(tx: DbTransaction, orgId: string, call: Call, reservation?: string) {
  const config = await configuration(tx, orgId, true)
  const now = new Date()
  const age = now.getTime() - call.at.getTime()
  if (!config.settings.active || !config.enabledAt || !config.panel || !config.link || !config.line ||
    config.line.number !== call.line || !Number.isFinite(age) || age < 0 || age > ttl ||
    call.at < config.enabledAt || !inWindow(config.timezone, now)) return
  const row = await preference(tx, orgId, call.phone)
  if (!row || !row.consentAt || row.consentAt > call.at || !consented(row, now)) return
  if (reservation) {
    if (row.uncertainId !== reservation) return
  } else if (row.uncertainId || (row.reservedAt && now.getTime() - row.reservedAt.getTime() < DAY)) return
  return { row, config, consent: row.consentAt.toISOString() }
}

export async function queueMissedCall(orgId: string, sid: string, from: string, to: string) {
  return withTenant(orgId, async () => {
    // Consume ineligible events too. They must never be sent on a later enable.
    const settings = await db.transaction(tx => configuration(tx, orgId))
    if (!settings.settings.active || settings.line?.number !== to || !inWindow(settings.timezone, new Date())) {
      await db.transaction(tx => claimEvent(tx, orgId, sid))
      return
    }
    const call = await lookupCall(sid)
    if (!call || call.phone !== from || call.line !== to) return
    const stopped = await legacyStop(orgId, from)
    await db.transaction(async tx => {
      if (!await claimEvent(tx, orgId, sid) || stopped) return
      const ok = await eligible(tx, orgId, call)
      if (!ok || ok.config.revision !== settings.revision) return
      const { row, consent, config } = ok
      const payload = payloadSchema.parse({ call: sid, preference: row.id, consent,
        revision: config.revision, linkVersion: config.version })
      const queuedAt = new Date()
      await tx.insert(outbox).values({
        orgId, type: EVENT, version: await OutboxService.bumpVersion(orgId, tx), payload,
        createdAt: queuedAt, nextAttemptAt: queuedAt,
      })
    })
  })
}

async function check(tx: DbTransaction, event: Event, call: Call, final = false) {
  const body = payloadSchema.parse(event.payload)
  if (Date.now() - event.createdAt.getTime() > ttl) return
  const current = await eligible(tx, event.orgId, call, final ? event.id : undefined)
  if (current && current.row.id === body.preference && current.consent === body.consent &&
      current.config.revision === body.revision && current.config.version === body.linkVersion) return current
}

function eventWhere(event: Event) {
  return and(eq(outbox.id, event.id), eq(outbox.type, EVENT), eq(outbox.orgId, event.orgId))
}

async function reserve(worker: DB, event: Event, call: Call | null) {
  return worker.transaction(async tx => {
    const where = and(eventWhere(event), eq(outbox.status, 'pending'))
    const [locked] = await tx.select({ id: outbox.id }).from(outbox).where(where).for('update', { skipLocked: true })
    if (!locked) return false
    const ok = call && await check(tx, event, call)
    // Commit a conservative terminal state BEFORE contacting the provider. A crash cannot re-send.
    await tx.update(outbox).set({ status: 'failed', attempts: 1, lastError: ok ? 'delivery_unknown' : 'suppressed' }).where(where)
    if (!ok) return false
    await tx.update(prefs).set({ reservedAt: new Date(), uncertainId: event.id })
      .where(and(eq(prefs.id, ok.row.id), eq(prefs.orgId, event.orgId)))
    return true
  })
}

async function deliver(worker: DB, event: Event, call: Call) {
  const orgId = event.orgId
  const stopped = await legacyStop(orgId, call.phone)
  return worker.transaction(async tx => {
    // Serialise STOP and settings/link changes with the last eligibility check and bounded provider handoff.
    const ok = stopped ? undefined : await check(tx, event, call, true)
    const body = payloadSchema.parse(event.payload)
    const lock = and(eq(prefs.orgId, orgId), eq(prefs.id, body.preference), eq(prefs.uncertainId, event.id))
    if (!ok || !ok.config.line) {
      await tx.update(prefs).set({ uncertainId: null }).where(lock)
      await tx.update(outbox).set({ lastError: 'suppressed' }).where(eventWhere(event))
      return false
    }
    const { line, link, panel, name } = ok.config
    const stop = line.senderId
      ? `Replies not supported. Opt out any time: ${panel}/sms/unsubscribe#${unsubscribeToken(orgId, ok.row.id)}`
      : 'Reply STOP to opt out.'
    const text = `${name.trim()}: Sorry we missed your call. Tell us what you need: ${panel}/request/${link}\n${stop}`
    const messageId = await deliverText(line.senderId ?? line.number, call.phone, text)
    const sentAt = new Date()
    await tx.update(prefs).set({ uncertainId: null, reservedAt: sentAt }).where(lock)
    await tx.update(outbox).set({ status: 'sent', sentAt, lastError: null }).where(eventWhere(event))
    await InternalAuditService.write({ orgId, requestId: event.id, source: 'worker', entity: 'sms',
      entityId: ok.row.id, action: 'sms.missed_call_sent', changes: { messageId } }, tx)
    return true
  })
}

// Only tm_core_dispatch (inherited by the worker) can scan and mark the outbox across tenants.
export async function dispatchTextBack(worker: DB = db) {
  const events = await worker.select().from(outbox).where(and(eq(outbox.type, EVENT),
    eq(outbox.status, 'pending'), lte(outbox.nextAttemptAt, new Date()))).orderBy(outbox.createdAt).limit(20)
  let sent = 0
  for (const event of events) {
    await withTenant(event.orgId, async () => {
      try {
        const parsed = payloadSchema.safeParse(event.payload)
        const current = await worker.transaction(tx => configuration(tx, event.orgId))
        const call = parsed.success && current.settings.active && Date.now() - event.createdAt.getTime() <= ttl
          ? await lookupCall(parsed.data.call) : null
        const recipient = call && !await legacyStop(event.orgId, call.phone) ? call : null
        if (await reserve(worker, event, recipient) && recipient && await deliver(worker, event, recipient)) sent++
      } catch {
        // Keep ambiguous handoffs locked until reconciliation. Never log provider errors or retry automatically.
        await worker.update(outbox).set({ status: 'failed', lastError: 'preflight_failed' })
          .where(and(eventWhere(event), eq(outbox.status, 'pending')))
      }
    })
  }
  return { sent, checked: events.length }
}
