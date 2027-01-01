import twilio from 'twilio'
import { env } from '../../config/env'
import { mobile, OPT_IN, unavailable } from './config'

function client() {
  if (env.NODE_ENV === 'test') throw unavailable()
  return twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, { timeout: 3500, autoRetry: false })
}

// Fetch only by a verified provider SID. Do not persist SMS bodies or the caller's number in the outbox.
export async function lookupCall(sid: string) {
  const call = await client().calls(sid).fetch()
  const phone = mobile(call.from)
  if (!phone || call.sid !== sid || call.direction !== 'inbound' || call.accountSid !== env.TWILIO_ACCOUNT_SID) return null
  return { phone, line: call.to, at: call.dateCreated }
}

export async function lookupConsent(sid: string, from: string, to: string, keyword = OPT_IN) {
  const message = await client().messages(sid).fetch()
  if (message.sid !== sid || message.accountSid !== env.TWILIO_ACCOUNT_SID || message.direction !== 'inbound' ||
    message.from !== from || message.to !== to || message.body.trim().toUpperCase() !== keyword) return null
  return message.dateCreated
}

export async function deliverText(from: string, to: string, body: string) {
  const message = await client().messages.create({ from, to, body })
  if (!message.sid || ['failed', 'undelivered', 'canceled'].includes(message.status)) throw unavailable()
  return message.sid
}
