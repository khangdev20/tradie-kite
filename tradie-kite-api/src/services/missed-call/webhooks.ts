import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto'
import { z } from 'zod'

type ForwardingEvidence = { sessionId: string; reason: 'busy' | 'no-answer' }
type VerifiedLeg = { eventId: string; sessionId: string; legId: string; controlId: string }
export type VerifiedInbound = VerifiedLeg & ForwardingEvidence
export type VerifiedOutgoing = VerifiedLeg & { token: string }
export type VerifiedSip = { eventId: string; callId: string; token: string }

// Node HTTP header names are lower case. Do not re-serialise JSON before verification.
type Headers = Readonly<Record<string, string | string[] | undefined>>
const id = z.string().regex(/^[A-Za-z0-9_:-]{1,256}$/)
const sessionToken = /^[A-Za-z0-9_-]{22,128}$/
const initiated = z.object({
  record_type: z.literal('event'), event_type: z.literal('call.initiated'),
  id, occurred_at: z.string().datetime({ offset: true }),
  payload: z.object({
    direction: z.enum(['incoming', 'outgoing']), connection_id: id, to: z.string(),
    client_state: z.string().nullish(),
    call_session_id: id, call_leg_id: id, call_control_id: id,
  }),
})
const telnyxEvent = z.object({ data: initiated })
const incoming = z.object({
  object: z.literal('event'), type: z.literal('realtime.call.incoming'),
  id, created_at: z.number().int(),
  data: z.object({
    call_id: id,
    sip_headers: z.array(z.object({ name: z.string(), value: z.string() })).max(128),
  }),
})

function decode(text: string) {
  const bytes = Buffer.from(text, 'base64')
  return bytes.toString('base64') === text ? bytes : Buffer.alloc(0)
}

function fresh(seconds: number) {
  const age = Date.now() / 1000 - seconds
  return age >= -5 && age <= 120
}

function validDelivery(raw: Buffer, timestamp: Headers[string]) {
  return Buffer.isBuffer(raw) && raw.length <= 65536 && typeof timestamp === 'string' &&
    /^\d{10}$/.test(timestamp) && fresh(Number(timestamp))
}

function body(raw: Buffer): unknown {
  try { return JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(raw)) }
  catch { return null }
}

/** One offline pilot run only. No live routes. A real deployment needs shared, durable replay protection. */
export class PilotWebhooks {
  readonly #telnyxKey
  readonly #openaiKey
  readonly #connection: string
  readonly #destination: string
  readonly #sipDestination?: string
  readonly #seen = new Set<string>()

  constructor(config: { telnyxPublicKey: string; openaiSecret: string; connectionId: string; destination: string; sipDestination?: string }) {
    const key = decode(config.telnyxPublicKey)
    this.#openaiKey = decode(config.openaiSecret.slice(6))
    if (key.length !== 32 || !config.openaiSecret.startsWith('whsec_') || this.#openaiKey.length < 24) {
      throw new Error('Invalid pilot verification keys')
    }
    this.#telnyxKey = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: key.toString('base64url') }, format: 'jwk',
    })
    this.#connection = config.connectionId
    this.#destination = config.destination
    this.#sipDestination = config.sipDestination
  }

  private claim(...ids: string[]) {
    // Bound memory without evicting a replay marker during the five-call trial.
    if (this.#seen.size + ids.length > 64 || ids.some(key => this.#seen.has(key))) return false
    for (const key of ids) this.#seen.add(key)
    return true
  }

  // https://developers.telnyx.com/api-reference/callbacks/call-initiated
  private leg(raw: Buffer, headers: Headers, direction: 'incoming' | 'outgoing', to?: string) {
    const at = headers['telnyx-timestamp']
    const signature = headers['telnyx-signature-ed25519']
    if (!validDelivery(raw, at) || typeof signature !== 'string' || signature.length !== 88) return null
    if (!verify(null, Buffer.concat([Buffer.from(at + '|'), raw]), this.#telnyxKey, decode(signature))) return null
    const event = telnyxEvent.safeParse(body(raw))
    if (!event.success) return null
    const { id: eventId, occurred_at, payload: p } = event.data.data
    if (!fresh(Date.parse(occurred_at) / 1000) || p.connection_id !== this.#connection || p.direction !== direction || p.to !== to) return null
    if (!this.claim('event:' + eventId, 'leg:' + p.call_leg_id, 'control:' + p.call_control_id)) return null
    return { eventId, sessionId: p.call_session_id, legId: p.call_leg_id, controlId: p.call_control_id, state: p.client_state }
  }

  telnyx(raw: Buffer, headers: Headers, evidence?: ForwardingEvidence): VerifiedInbound | null {
    if (!/^\+61\d{9}$/.test(this.#destination)) return null
    const leg = this.leg(raw, headers, 'incoming', this.#destination)
    // A signed destination does not prove diversion. Only the controlled test harness
    // supplies evidence, independently of webhook fields, caller ID and SIP headers.
    if (!leg || !evidence || evidence.sessionId !== leg.sessionId ||
        (evidence.reason !== 'busy' && evidence.reason !== 'no-answer')) return null
    if (!this.claim('session:' + leg.sessionId)) return null
    const { eventId, sessionId, legId, controlId } = leg
    return { eventId, sessionId, legId, controlId, reason: evidence.reason }
  }

  // Telnyx transfer.target_leg_client_state is echoed only on the new leg.
  outgoing(raw: Buffer, headers: Headers): VerifiedOutgoing | null {
    if (!this.#sipDestination?.match(/^sip:proj_[a-zA-Z0-9_-]+@sip\.api\.openai\.com;transport=tls$/)) return null
    const leg = this.leg(raw, headers, 'outgoing', this.#sipDestination)
    if (!leg?.state || !this.#seen.has('session:' + leg.sessionId)) return null
    const token = decode(leg.state).toString('utf8')
    if (!sessionToken.test(token) || !this.claim('transfer:' + leg.sessionId)) return null
    const { eventId, sessionId, legId, controlId } = leg
    return { eventId, sessionId, legId, controlId, token }
  }

  // Standard Webhooks v1. The pinned OpenAI v4 client does not expose webhooks.unwrap.
  openai(raw: Buffer, headers: Headers): VerifiedSip | null {
    const at = headers['webhook-timestamp']
    const delivery = headers['webhook-id']
    const signatures = headers['webhook-signature']
    if (!validDelivery(raw, at) || !id.safeParse(delivery).success ||
        typeof signatures !== 'string' || signatures.length > 1024) return null
    const digest = createHmac('sha256', this.#openaiKey).update(delivery + '.' + at + '.').update(raw).digest()
    const valid = signatures.split(' ').some(entry => {
      if (!entry.startsWith('v1,')) return false
      const bytes = decode(entry.slice(3))
      return bytes.length === digest.length && timingSafeEqual(bytes, digest)
    })
    if (!valid) return null
    const event = incoming.safeParse(body(raw))
    if (!event.success || !fresh(event.data.created_at)) return null
    const { id: eventId, data } = event.data
    const links = data.sip_headers.filter(h => h.name.toLowerCase() === 'x-tradie-session')
    if (links.length !== 1 || !sessionToken.test(links[0].value)) return null
    if (!this.claim('delivery:' + delivery, 'incoming:' + eventId, 'call:' + data.call_id)) return null
    // Signature authenticates delivery only. The session must still consume the
    // short-lived token once and recheck consent and scope before accepting SIP.
    return { eventId, callId: data.call_id, token: links[0].value }
  }
}
