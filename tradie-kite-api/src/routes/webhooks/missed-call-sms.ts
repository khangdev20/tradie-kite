import type { FastifyPluginAsync } from 'fastify'
import twilio from 'twilio'
import { env } from '../../config/env'
import { lines, mobile, OPT_IN, QUOTE_OPT_IN, SCHEDULE_OPT_IN, REVIEW_OPT_IN, SERVICE_OPT_IN, origin } from '../../services/sms/config'
import { lookupConsent } from '../../services/sms/provider'
import { inboundChoice } from '../../services/sms/preferences'
import { queueMissedCall } from '../../services/sms/text-back'

const stopWords = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'REVOKE', 'OPTOUT', 'OPT OUT'])
const keywords = new Map<string, Parameters<typeof inboundChoice>[4]>([
  [OPT_IN, 'missed_call_reply'], [QUOTE_OPT_IN, 'quote_nudge'],
  [SERVICE_OPT_IN, 'service_reminder'],
  [SCHEDULE_OPT_IN, 'schedule_change'], [REVIEW_OPT_IN, 'review_request'],
] as const)
const dialPath = '/webhooks/twilio/missed-call'
const choicePath = '/webhooks/twilio/sms-choice'

// Dedicated, signed AI dial-action callback only. Never subscribe the direct-line rehearsal to this handler.
export const missedCallSmsWebhooks: FastifyPluginAsync = async app => {
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 16384 }, (_, body, done) => {
    const fields: Record<string, string> = Object.create(null)
    for (const [key, value] of new URLSearchParams(String(body))) {
      if (Object.hasOwn(fields, key)) return done(null, null)
      fields[key] = value
    }
    done(null, fields)
  })
  for (const path of [dialPath, choicePath]) {
    app.post<{ Body: Record<string, string> }>(path, { bodyLimit: 16384 }, async (request, reply) => {
      const base = origin(env.SMS_WEBHOOK_ORIGIN)
      const signature = request.headers['x-twilio-signature']
      const fields = request.body
      const reject = () => reply.code(403).send({ error: 'Invalid callback' })
      if (!base || request.url !== path || !env.TWILIO_AUTH_TOKEN || typeof signature !== 'string' ||
          request.headers['content-type']?.split(';')[0].trim() !== 'application/x-www-form-urlencoded' ||
          !fields || fields.AccountSid !== env.TWILIO_ACCOUNT_SID ||
          !twilio.validateRequest(env.TWILIO_AUTH_TOKEN, signature, base + path, fields)) return reject()

      const line = lines().find(l => l.number === fields.To)
      if (!line) return reject()
      const phone = mobile(fields.From ?? '')
      const ack = () => reply.type('text/xml').send('<Response/>')
      if (!phone) return ack()
      try {
        if (path === choicePath) {
          const sid = fields.MessageSid
          if (!/^SM[0-9a-f]{32}$/i.test(sid)) return reject()
          const word = fields.Body?.trim().toUpperCase()
          const purpose = keywords.get(word)
          if (fields.OptOutType === 'STOP' || stopWords.has(word)) {
            // Honour STOP even when new sends are disabled.
            await inboundChoice(line.orgId, phone, sid, null)
          } else if (line.verified && purpose) {
            const issued = await lookupConsent(sid, fields.From, fields.To, word)
            if (!issued) return reject()
            await inboundChoice(line.orgId, phone, sid, issued, purpose)
          }
        } else {
          if (!/^CA[0-9a-f]{32}$/i.test(fields.CallSid) || fields.Direction !== 'inbound') return reject()
          const failed = ['busy', 'no-answer', 'failed', 'canceled'].includes(fields.DialCallStatus)
          const early = fields.DialCallStatus === 'completed' && /^[0-5]$/.test(fields.DialCallDuration)
          if (failed || early) await queueMissedCall(line.orgId, fields.CallSid, phone, fields.To)
        }
        return ack()
      } catch {
        // Provider SDK errors can include phone numbers and private URLs.
        return reply.code(503).send({ error: 'Callback temporarily unavailable' })
      }
    })
  }
}
