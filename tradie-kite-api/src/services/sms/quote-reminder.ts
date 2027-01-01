import { and, eq, inArray } from 'drizzle-orm'
import { db, type DbTransaction } from '../../config/db'
import { env } from '../../config/env'
import { smsPreferences as prefs } from '../../db/schema/sms-preferences'
import { keys, lines, mac, origin, QUOTE_VERSION, unavailable } from './config'
import { preference, readable } from './preferences'

export function quoteLine(orgId: string) {
  const line = lines().find(l => l.orgId === orgId)
  // This template offers STOP by reply. Never substitute the platform number or a one-way sender.
  if (!line?.verified || line.senderId || !line.optOutVerified || !line.historyReviewed ||
      !origin(env.SMS_WEBHOOK_ORIGIN) || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_ACCOUNT_SID) return
  return line.number
}

function authorised(row: typeof prefs.$inferSelect | undefined) {
  return row?.quoteConsentSource === 'inbound_keyword' && row.quoteConsentVersion === QUOTE_VERSION &&
    row.quoteConsentAt && row.quoteConsentAt <= new Date() && (!row.stoppedAt || row.quoteConsentAt > row.stoppedAt)
    ? row.quoteConsentAt.toISOString() : null
}

// Number hashes stay inside Core. Read a page in one query, including previous key versions.
export async function reminderPermissions(orgId: string, phones: string[]) {
  const ring = keys()
  if (!ring.length || !await readable(db, orgId)) throw unavailable()
  const hashes = new Map([...new Set(phones)].map(phone =>
    [phone, ring.map(k => mac(k.secret, `number:${orgId}:${phone}`))]))
  const rows = await db.select().from(prefs).where(and(eq(prefs.orgId, orgId),
    inArray(prefs.phoneHash, [...hashes.values()].flat())))
  const byHash = new Map(rows.map(row => [row.phoneHash, row]))
  return new Map([...hashes].map(([phone, values]) => {
    const matches = values.map(h => byHash.get(h)).filter(Boolean)
    if (matches.length > 1) throw unavailable()
    return [phone, authorised(matches[0])]
  }))
}

export async function lockReminderPermission(tx: DbTransaction, orgId: string, phone: string) {
  return authorised(await preference(tx, orgId, phone))
}

// GSM extension characters take two septets. A multipart message cannot split an escape pair.
export function smsSegments(message: string) {
  const basic = `@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà`
  const extended = '^{}\\[~]|€\f'
  const characters = [...message]
  const gsm = characters.every(ch => basic.includes(ch) || extended.includes(ch))
  const sizes = characters.map(ch => gsm ? (extended.includes(ch) ? 2 : 1) : ch.length)
  if (sizes.reduce((sum, size) => sum + size, 0) <= (gsm ? 160 : 70)) return 1
  let parts = 1, used = 0
  for (const size of sizes) {
    if (used + size > (gsm ? 153 : 67)) { parts++; used = 0 }
    used += size
  }
  return parts
}
