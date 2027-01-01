import { randomUUID, timingSafeEqual } from 'node:crypto'
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { db, type DbTransaction } from '../../config/db'
import { smsPreferences as prefs } from '../../db/schema/sms-preferences'
import { idempotencyKeys } from '../../db/schema/audit'
import { AppError } from '../../utils/errors'
import { InternalAuditService } from '../internal-audit.service'
import { CONSENT_VERSION, DAY, keys, mac, mobile, PURPOSE, QUOTE_VERSION, REVIEW_VERSION, SERVICE_VERSION, SCHEDULE_VERSION, unavailable } from './config'

type Row = typeof prefs.$inferSelect
export function consented(row: Row, now: Date) {
  return !!row.consentAt && row.consentAt <= now && (!row.stoppedAt || row.consentAt > row.stoppedAt) &&
    row.consentPurpose === PURPOSE && row.consentVersion === CONSENT_VERSION && row.consentSource === 'inbound_keyword'
}

export async function readable(tx: DbTransaction | typeof db, orgId: string) {
  const versions = keys().map(k => k.version)
  const [unknown] = await tx.select({ id: prefs.id }).from(prefs).where(and(eq(prefs.orgId, orgId),
    versions.length ? notInArray(prefs.keyVersion, versions) : undefined)).limit(1)
  return !unknown
}

export async function preference(tx: DbTransaction, orgId: string, phone: string, create = false) {
  const ring = keys()
  if (!await readable(tx, orgId)) throw unavailable()
  if (!ring.length) {
    if (create) throw unavailable()
    return
  }
  const hashes = ring.map(k => mac(k.secret, `number:${orgId}:${phone}`))
  const where = and(eq(prefs.orgId, orgId), inArray(prefs.phoneHash, hashes))
  const identity = { phoneHash: hashes[0], keyVersion: ring[0].version }
  if (create) {
    // Serialise first contact even across a rolling key change.
    for (const hash of [...hashes].sort()) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${hash}, 0))`)
    }
  }
  const rows = await tx.select().from(prefs).where(where).for('update')
  if (rows.length > 1) throw unavailable()
  if (!rows.length) {
    if (!create) return
    const [added] = await tx.insert(prefs).values({ orgId, ...identity }).returning()
    return added
  }
  const row = rows[0]
  if (row.keyVersion !== identity.keyVersion) {
    await tx.update(prefs).set(identity).where(and(eq(prefs.id, row.id), eq(prefs.orgId, orgId)))
  }
  return row
}

export async function assertPanelSmsAllowed(orgId: string, raw: string) {
  const number = mobile(raw)
  if (!number) throw new AppError('Use an Australian mobile number.', 422, 'INVALID_SMS_NUMBER')
  const row = await withTenant(orgId, () => db.transaction(tx => preference(tx, orgId, number)))
  // A later text-back opt-in is specific to missed calls. It does not restore other purposes.
  if (row?.stoppedAt) throw new AppError('Recipient opted out of SMS.', 409, 'SMS_OPTED_OUT')
}

export async function claimEvent(tx: DbTransaction, orgId: string, event: string) {
  const [row] = await tx.insert(idempotencyKeys).values({
    orgId, scope: 'sms.inbound:' + orgId, key: event, status: 'completed',
    requestHash: event, expiresAt: new Date(Date.now() + 32 * DAY),
  }).onConflictDoNothing().returning({ id: idempotencyKeys.id })
  return !!row
}

async function stop(tx: DbTransaction, orgId: string, id: string, source: 'link' | 'inbound_stop') {
  const [row] = await tx.update(prefs).set({ stoppedAt: new Date(), stopSource: source })
    .where(and(eq(prefs.orgId, orgId), eq(prefs.id, id))).returning({ id: prefs.id })
  if (!row) throw invalidLink()
  await InternalAuditService.write({ orgId, entity: 'sms_preference', entityId: id, action: 'sms.stopped',
    requestId: randomUUID(), source: 'webhook', changes: { source } }, tx)
}

// A missed call, a CRM import and a generic START are never evidence of consent.
export function inboundChoice(orgId: string, phone: string, event: string, optedInAt: Date | null, purpose: typeof PURPOSE | 'quote_nudge' | 'schedule_change' | 'review_request' | 'service_reminder' = PURPOSE) {
  return withTenant(orgId, () => db.transaction(async tx => {
    if (!await claimEvent(tx, orgId, event)) return
    const row = await preference(tx, orgId, phone, true)
    if (!row) throw unavailable()
    if (!optedInAt) return stop(tx, orgId, row.id, 'inbound_stop')
    const quote = purpose === 'quote_nudge'
    const schedule = purpose === 'schedule_change'
    const review = purpose === 'review_request'
    const service = purpose === 'service_reminder'
    const previous = service ? row.serviceConsentAt : review ? row.reviewConsentAt : schedule ? row.scheduleConsentAt : quote ? row.quoteConsentAt : row.consentAt
    const version = service ? SERVICE_VERSION : review ? REVIEW_VERSION : schedule ? SCHEDULE_VERSION : quote ? QUOTE_VERSION : CONSENT_VERSION
    const time = optedInAt.getTime()
    if (!Number.isFinite(time) || time > Date.now() || time < Date.now() - 300_000 ||
        (row.stoppedAt && row.stoppedAt >= optedInAt) || (previous && previous >= optedInAt)) return
    await tx.update(prefs).set(service
      ? { serviceConsentAt: optedInAt, serviceConsentSource: 'inbound_keyword', serviceConsentVersion: version }
      : review
      ? { reviewConsentAt: optedInAt, reviewConsentSource: 'inbound_keyword', reviewConsentVersion: version }
      : schedule
      ? { scheduleConsentAt: optedInAt, scheduleConsentSource: 'inbound_keyword', scheduleConsentVersion: version }
      : quote
      ? { quoteConsentAt: optedInAt, quoteConsentSource: 'inbound_keyword', quoteConsentVersion: version }
      : { consentAt: optedInAt, consentSource: 'inbound_keyword', consentPurpose: purpose, consentVersion: version })
      .where(and(eq(prefs.id, row.id), eq(prefs.orgId, orgId)))
    await InternalAuditService.write({ orgId, action: 'sms.opted_in', entity: 'sms_preference', entityId: row.id,
      source: 'webhook', requestId: randomUUID(), changes: { purpose, version, at: optedInAt.toISOString() } }, tx)
  }))
}

export function unsubscribeToken(orgId: string, id: string) {
  const key = keys()[0]
  if (!key) throw unavailable()
  const payload = [key.version, orgId, id, Date.now() + 31 * DAY].join('.')
  return payload + '.' + mac(key.secret, 'stop:' + payload)
}
const invalidLink = () => new AppError('This unsubscribe link is invalid or expired.', 422, 'INVALID_LINK')
export async function unsubscribe(token: string) {
  const parts = token.split('.')
  const [version, orgId, id, expires, signature] = parts
  if (parts.length !== 5 || !/^\d{13}$/.test(expires) || Number(expires) <= Date.now()) throw invalidLink()
  const key = keys().find(k => k.version === version)
  if (!key) throw invalidLink()
  const expected = mac(key.secret, 'stop:' + parts.slice(0, 4).join('.'))
  if (Buffer.byteLength(signature) !== expected.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
    throw invalidLink()
  }
  await withTenant(orgId, () => db.transaction(async tx => {
    // An old link is still valid after a fresh opt-in. A retry without any change is a no-op.
    const [row] = await tx.select().from(prefs).where(and(eq(prefs.orgId, orgId), eq(prefs.id, id))).for('update')
    if (!row) throw invalidLink()
    const choices = [row.consentAt, row.quoteConsentAt, row.scheduleConsentAt, row.reviewConsentAt, row.serviceConsentAt]
    if (!row.stoppedAt || choices.some(at => at && at > row.stoppedAt!)) await stop(tx, orgId, id, 'link')
  }))
  return { stopped: true }
}

// Number hashes stay inside Core. Read a page in one query, including previous key versions.
export async function preferenceRows(tx: DbTransaction | typeof db, orgId: string, phones: string[]) {
  const ring = keys()
  if (!await readable(tx, orgId)) throw unavailable()
  if (!ring.length || !phones.length) return new Map<string, Row | undefined>()
  const hashes = new Map([...new Set(phones)].map(phone =>
    [phone, ring.map(k => mac(k.secret, `number:${orgId}:${phone}`))]))
  const rows = await tx.select().from(prefs).where(and(eq(prefs.orgId, orgId),
    inArray(prefs.phoneHash, [...hashes.values()].flat())))
  const byHash = new Map(rows.map(row => [row.phoneHash, row]))
  return new Map([...hashes].map(([phone, values]) => {
    const matches = values.map(h => byHash.get(h)).filter(Boolean)
    if (matches.length > 1) throw unavailable()
    return [phone, matches[0]]
  }))
}
