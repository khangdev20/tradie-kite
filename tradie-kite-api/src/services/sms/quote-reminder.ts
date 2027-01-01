import { db, type DbTransaction } from '../../config/db'
import { env } from '../../config/env'
import { smsPreferences as prefs } from '../../db/schema/sms-preferences'
import { keys, lines, origin, QUOTE_VERSION, unavailable } from './config'
import { preference, preferenceRows } from './preferences'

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

export async function reminderPermissions(orgId: string, phones: string[]) {
  if (!keys().length) throw unavailable()
  const rows = await preferenceRows(db, orgId, phones)
  return new Map([...rows].map(([phone, row]) => [phone, authorised(row)]))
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
