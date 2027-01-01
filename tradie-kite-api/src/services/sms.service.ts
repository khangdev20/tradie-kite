import { createHmac, randomUUID } from 'node:crypto'
import twilio from 'twilio'
import type { SmsPurpose } from '@tradiemate/contracts'
import { env } from '../config/env'
import { assertPanelSmsAllowed } from './sms/preferences'
import { mobile, unavailable } from './sms/config'
import { deliverText } from './sms/provider'
import { redis } from '../utils/redis'
import { AppError } from '../utils/errors'

let client: twilio.Twilio | null = null

function getClient(): twilio.Twilio | null {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    return null
  }
  if (!client) {
    client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  }
  return client
}

export async function sendSms(to: string, body: string): Promise<void> {
  const c = getClient()
  const from = process.env.TWILIO_FROM_NUMBER

  if (!c || !from) {
    throw new Error('Twilio is not configured')
  }

  await c.messages.create({ to, from, body })
}

export async function sendOtpSms(to: string, code: string): Promise<void> {
  await sendSms(to, `Your TradieKite verification code is ${code}. It expires in 5 minutes.`)
}

function phoneHash(orgId: string, phone: string): string {
  return createHmac('sha256', env.JWT_SECRET).update(`${orgId}:${phone}`).digest('hex')
}

function hourInTimezone(timezone: string, now = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-AU', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    }).formatToParts(now)
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12')
    return Number.isFinite(hour) ? hour : 12
  } catch {
    return now.getUTCHours()
  }
}

export async function legacyStop(orgId: string, phone: string) {
  if (redis.status !== 'ready') throw new AppError('SMS preferences unavailable.', 503, 'SMS_UNAVAILABLE')
  const normalized = mobile(phone)
  const variants = new Set(normalized ? [phone, normalized, '0' + normalized.slice(3)] : [phone])
  const flags = await Promise.all([...variants].map(value => redis.get(`sms:optout:${orgId}:${phoneHash(orgId, value)}`)))
  return flags.some(Boolean)
}

async function assertRateLimits(orgId: string, phone: string) {
  if (redis.status !== 'ready') throw new AppError('SMS limits unavailable.', 503, 'SMS_UNAVAILABLE')
  const now = Date.now()
  const orgKey = `sms:rate:org:${orgId}`
  const numKey = `sms:rate:num:${orgId}:${phoneHash(orgId, phone)}`
  const windowMs = 60 * 60_000
  const orgMax = 60
  const numMax = 5

  const script = `
    local now = tonumber(ARGV[1])
    local window = tonumber(ARGV[2])
    local orgMax = tonumber(ARGV[3])
    local numMax = tonumber(ARGV[4])
    local id = ARGV[5]
    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
    redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - window)
    local orgCount = redis.call('ZCARD', KEYS[1])
    local numCount = redis.call('ZCARD', KEYS[2])
    if orgCount >= orgMax or numCount >= numMax then
      local boundary = redis.call('ZRANGE', KEYS[2], 0, 0, 'WITHSCORES')
      local retry = boundary[2] and math.ceil((tonumber(boundary[2]) + window - now) / 1000) or 60
      return retry
    end
    redis.call('ZADD', KEYS[1], now, id)
    redis.call('ZADD', KEYS[2], now, id)
    redis.call('PEXPIRE', KEYS[1], window)
    redis.call('PEXPIRE', KEYS[2], window)
    return 0
  `

  const wait = await redis.eval(script, 2, orgKey, numKey, String(now), String(windowMs), String(orgMax), String(numMax), randomUUID())
  if (typeof wait === 'number' && wait > 0) {
    throw new AppError('SMS rate limit reached.', 409, 'SMS_RATE_LIMITED', { retryAfter: wait })
  }
}

function assertQuietHours(purpose: TransactionalSmsInput['purpose'], timezone: string) {
  if (purpose === 'enquiry_reply') return
  const hour = hourInTimezone(timezone)
  if (hour < 8 || hour >= 20) {
    throw new AppError('SMS quiet hours are 8pm–8am local time.', 409, 'SMS_QUIET_HOURS', {
      retryAfter: Math.max(1, ((hour >= 20 ? 32 : 8) - hour) * 3600),
    })
  }
}

export type TransactionalSmsInput = {
  orgId: string
  to: string
  timezone?: string
} & (
  | { purpose: 'service_reminder'; beforeServiceSend: () => Promise<{ from: string; body: string }> }
  | { purpose: 'review_request'; beforeReviewSend: () => Promise<{ from: string; body: string }> }
  | {
      purpose: Exclude<SmsPurpose, 'review_request'> | 'schedule_change'
      body: string
      beforeScheduleSend?: () => Promise<string>
      beforeQuoteSend?: () => Promise<string>
    }
)

/**
 * Send a Panel-triggered transactional SMS (ADR-0036).
 * Never log the destination number or message body.
 */
export async function sendTransactionalSms(input: TransactionalSmsInput): Promise<{ messageId: string }> {
  const timezone = input.timezone ?? 'Australia/Brisbane'
  const phone = mobile(input.to)
  if (await legacyStop(input.orgId, input.to)) {
    throw new AppError('Recipient opted out of SMS.', 409, 'SMS_OPTED_OUT')
  }
  assertQuietHours(input.purpose, timezone)
  await assertRateLimits(input.orgId, phone ?? input.to)
  if (input.purpose === 'service_reminder' || input.purpose === 'review_request' || input.purpose === 'quote_nudge' || input.purpose === 'schedule_change') {
    if (!phone) throw unavailable()
    const prepared = input.purpose === 'service_reminder' ? await input.beforeServiceSend()
      : input.purpose === 'review_request' ? await input.beforeReviewSend() : {
      body: input.body,
      from: input.purpose === 'quote_nudge' ? await input.beforeQuoteSend?.() : await input.beforeScheduleSend?.(),
    }
    if (!prepared?.from || !prepared.body) throw unavailable()
    try {
      return { messageId: await deliverText(prepared.from, phone, prepared.body) }
    } catch {
      // Provider exceptions may contain contact details. Retain the pending reservation for review.
      throw new AppError('Reminder delivery needs review.', 502, 'SMS_UNKNOWN')
    }
  }
  await assertPanelSmsAllowed(input.orgId, input.to)

  const body = input.body
  // CI supplies credentials for webhook verification, not for sending transactional messages.
  const c = env.NODE_ENV === 'test' ? null : getClient()
  const from = process.env.TWILIO_FROM_NUMBER

  if (!c || !from) {
    if (env.NODE_ENV === 'test') {
      return { messageId: `test-${randomUUID()}` }
    }
    throw new AppError('SMS provider is not configured.', 502, 'SMS_PROVIDER_UNAVAILABLE')
  }

  const message = await c.messages.create({ to: phone ?? input.to, from, body })
  return { messageId: message.sid }
}
