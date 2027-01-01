import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { z } from 'zod'
import { env } from '../../config/env'
import { AppError } from '../../utils/errors'

export const PURPOSE = 'missed_call_reply'
export const CONSENT_VERSION = 'missed-call-v1'
export const SCHEDULE_OPT_IN = 'START SCHEDULE SMS'
export const SCHEDULE_VERSION = 'schedule-updates-v1'
export const SERVICE_OPT_IN = 'START SERVICE SMS'
export const SERVICE_VERSION = 'service-reminders-v1'
export const REVIEW_OPT_IN = 'START REVIEW SMS'
export const REVIEW_VERSION = 'review-requests-v1'
export const QUOTE_OPT_IN = 'START QUOTE SMS'
export const QUOTE_VERSION = 'quote-reminders-v1'
export const OPT_IN = 'START MISSED CALL SMS'
export const EVENT = 'internal.missed-call-sms'
export const DAY = 86_400_000
export const unavailable = () => new AppError('SMS preferences are unavailable.', 503, 'SMS_UNAVAILABLE')

export function mobile(raw: string) {
  if (!/^[+()\d .-]+$/.test(raw)) return null
  const phone = raw.replace(/[() .-]/g, '').replace(/^04/, '+614').replace(/^614/, '+614')
  return /^\+614\d{8}$/.test(phone) ? phone : null
}

function parse(raw?: string): unknown {
  try { return JSON.parse(raw ?? '') } catch { return null }
}

export function mac(secret: string, input: string) {
  return createHmac('sha256', secret).update(input).digest('base64url')
}

// Newest first. Fingerprints also catch an accidental replacement of key material.
export function keys() {
  if (!env.SMS_PREFERENCE_KEYS) return []
  const values = z.array(z.string().min(32)).min(1).max(8).safeParse(parse(env.SMS_PREFERENCE_KEYS))
  if (!values.success || values.data.some(k => [env.JWT_SECRET, env.TWILIO_AUTH_TOKEN, env.INTERNAL_SERVICE_TOKEN].includes(k))) {
    throw unavailable()
  }
  return values.data.map(secret => ({ secret, version: mac(secret, 'sms-key-version').slice(0, 16) }))
}

const routing = z.array(z.object({
  orgId: z.string().uuid().transform(id => id.toLowerCase()),
  number: z.string().regex(/^\+61\d{9}$/),
  senderId: z.string().regex(/^(?=.*[a-zA-Z])[a-zA-Z0-9 ]{1,11}$/).optional(),
  verified: z.boolean(), optOutVerified: z.boolean(), historyReviewed: z.boolean(),
}).strict())

export function lines() {
  const parsed = routing.safeParse(parse(env.SMS_TEXT_BACK_LINES))
  if (!parsed.success) return []
  const rows = parsed.data
  if (new Set(rows.map(r => r.number)).size !== rows.length || new Set(rows.map(r => r.orgId)).size !== rows.length) return []
  return rows
}

export function origin(raw?: string) {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      isIP(url.hostname) || !url.hostname.includes('.') || /(?:^|\.)(?:localhost|local|run\.app)\.?$/.test(url.hostname)) return null
    return url.origin
  } catch { return null }
}

export function inWindow(timezone: string | null, when: Date) {
  if (!timezone) return false
  try {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(when))
    return hour >= 8 && hour < 19
  } catch { return false }
}
