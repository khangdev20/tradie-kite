import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto'
import { z } from 'zod'

export type ForwardingEvidence = { sessionId: string; reason: 'busy' | 'no-answer' }
type VerifiedLeg = { eventId: string; sessionId: string; legId: string; controlId: string }
export type VerifiedInbound = VerifiedLeg & ForwardingEvidence
export type VerifiedOutgoing = VerifiedLeg & { token: string }
export type VerifiedGather = { eventId: string; sessionId: string; legId: string; digit: string | null }
export type VerifiedHangup = Pick<VerifiedLeg, 'eventId' | 'sessionId' | 'legId'> & { kind: 'hangup' }
type RegisteredLeg = { legId: string; controlId: string; started: number; ended: boolean }
export type VerifiedSip = { eventId: string; callId: string; token: string }

// Node HTTP header names are lower case. Do not re-serialise JSON before verification.
type Headers = Readonly<Record<string, string | string[] | undefined>>
const id = z.string().regex(/^[A-Za-z0-9_:-]{1,256}$/)
const sessionToken = /^[A-Za-z0-9_-]{22,128}$/
const telnyxPayload = z.object({ connection_id: id, to: z.string(), call_session_id: id, call_leg_id: id, call_control_id: id })
const telnyxEvent = z.object({ data: z.object({
  record_type: z.literal('event'), id, occurred_at: z.string().datetime({ offset: true }),
  event_type: z.enum(['call.initiated', 'call.gather.ended', 'call.hangup']),
  payload: telnyxPayload.extend({
    direction: z.enum(['incoming', 'outgoing']).optional(), client_state: z.string().nullish(),
    digits: z.string().optional(), status: z.string().optional(),
  }),
}) })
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

// Authentication is separate from approval to act on a call. A valid signature
// alone proves neither forwarding from the tradie nor the caller's consent.
export function telnyxVoiceVerifier(publicKey?: string, connectionId?: string) {
  if (!publicKey || !id.safeParse(connectionId).success) return null
  const bytes = decode(publicKey)
  if (bytes.length !== 32) return null
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: bytes.toString('base64url') }, format: 'jwk',
  })
  return (raw: Buffer, headers: Headers) => {
    const at = headers['telnyx-timestamp']
    const signature = headers['telnyx-signature-ed25519']
    if (!validDelivery(raw, at) || typeof signature !== 'string' || signature.length !== 88) return null
    if (!verify(null, Buffer.concat([Buffer.from(at + '|'), raw]), key, decode(signature))) return null
    const event = telnyxEvent.safeParse(body(raw))
    if (!event.success) return null
    const { data } = event.data
    if (!fresh(Date.parse(data.occurred_at) / 1000) || data.payload.connection_id !== connectionId ||
        (data.event_type === 'call.initiated' && !data.payload.direction)) return null
    return data
  }
}

// Standard Webhooks v1. The pinned OpenAI v4 client does not expose webhooks.unwrap.
export function openaiVoiceVerifier(secret?: string) {
  if (!secret?.startsWith('whsec_')) return null
  const key = decode(secret.slice(6))
  if (key.length < 24) return null
  return (raw: Buffer, headers: Headers) => {
    const at = headers['webhook-timestamp']
    const delivery = headers['webhook-id']
    const signatures = headers['webhook-signature']
    if (!validDelivery(raw, at) || typeof delivery !== 'string' || !id.safeParse(delivery).success ||
        typeof signatures !== 'string' || signatures.length > 1024) return null
    const digest = createHmac('sha256', key).update(delivery + '.' + at + '.').update(raw).digest()
    const valid = signatures.split(' ').some(entry => {
      if (!entry.startsWith('v1,')) return false
      const bytes = decode(entry.slice(3))
      return bytes.length === digest.length && timingSafeEqual(bytes, digest)
    })
    if (!valid) return null
    const event = incoming.safeParse(body(raw))
    if (!event.success || !fresh(event.data.created_at)) return null
    return { delivery, event: event.data }
  }
}

/** One offline pilot run only. No live routes. A real deployment needs shared, durable replay protection. */
export class PilotWebhooks {
  readonly #verifyTelnyx
  readonly #verifyOpenai
  readonly #destination: string
  readonly #sipDestination?: string
  readonly #seen = new Set<string>()
  readonly #roots = new Map<string, RegisteredLeg & { transfer?: RegisteredLeg }>()

  constructor(config: { telnyxPublicKey: string; openaiSecret: string; connectionId: string; destination: string; sipDestination?: string }) {
    const telnyx = telnyxVoiceVerifier(config.telnyxPublicKey, config.connectionId)
    const openai = openaiVoiceVerifier(config.openaiSecret)
    if (!telnyx || !openai) throw new Error('Invalid pilot verification keys')
    this.#verifyTelnyx = telnyx
    this.#verifyOpenai = openai
    this.#destination = config.destination
    this.#sipDestination = config.sipDestination
  }

  private claim(...ids: string[]) {
    // Bound memory without evicting a replay marker during the five-call trial.
    if (this.#seen.size + ids.length > 80 || ids.some(key => this.#seen.has(key))) return false
    for (const key of ids) this.#seen.add(key)
    return true
  }

  // https://developers.telnyx.com/api-reference/callbacks/call-initiated
  receiveTelnyx(raw: Buffer, headers: Headers, forwarding: () => ForwardingEvidence | undefined,
    awaitingTeardown?: (sessionId: string) => boolean):
    VerifiedInbound | VerifiedOutgoing | VerifiedGather | VerifiedHangup | null {
    const event = this.#verifyTelnyx(raw, headers)
    if (!event) return null
    const { id: eventId, occurred_at, payload: p } = event
    const time = Date.parse(occurred_at)
    const { call_session_id: sessionId, call_leg_id: legId, call_control_id: controlId } = p
    const root = this.#roots.get(sessionId)
    if (root && time < root.started) return null
    if (event.event_type === 'call.hangup') {
      // B may end first on a failed transfer. Neither leg proves the other has ended.
      const leg = root?.legId === legId ? root : root?.transfer
      if (!leg || leg.ended || leg.legId !== legId || leg.controlId !== controlId ||
          time < leg.started || !this.claim('event:' + eventId)) return null
      leg.ended = true
      return { kind: 'hangup', eventId, sessionId, legId }
    }
    // A delayed transfer notification can be needed to stop the outgoing leg.
    // This exception cannot authorise a keypad event or start a new call.
    if (root?.ended && !(event.event_type === 'call.initiated' && p.direction === 'outgoing' &&
        awaitingTeardown?.(sessionId) === true)) return null
    if (event.event_type === 'call.gather.ended') {
      if (!root || root.legId !== legId || root.controlId !== controlId || p.to !== this.#destination ||
          p.direction === 'outgoing' || root.transfer ||
          !p.status || !['valid', 'invalid', 'timeout'].includes(p.status) || !this.claim('event:' + eventId)) return null
      const digit = p.status === 'valid' && p.digits && /^[012]$/.test(p.digits) ? p.digits : null
      return { eventId, sessionId, legId, digit }
    }
    if (p.direction === 'outgoing') {
      // Telnyx transfer.target_leg_client_state is echoed only on the new leg.
      if (!root || root.transfer || !p.client_state || p.to !== this.#sipDestination ||
          !/^sip:proj_[a-zA-Z0-9_-]+@sip\.api\.openai\.com;transport=tls$/.test(p.to)) return null
      const token = decode(p.client_state).toString('utf8')
      if (!sessionToken.test(token) || !this.claim('event:' + eventId, 'leg:' + legId, 'control:' + controlId)) return null
      root.transfer = { legId, controlId, started: time, ended: false }
      return { eventId, sessionId, legId, controlId, token }
    }
    if (root || p.direction !== 'incoming' || p.to !== this.#destination || !/^\+61\d{9}$/.test(p.to) ||
        !this.claim('event:' + eventId, 'leg:' + legId, 'control:' + controlId)) return null
    // A signed destination does not prove diversion. Only the controlled test
    // harness supplies evidence, independently of caller ID and SIP headers.
    const evidence = forwarding()
    if (!evidence || evidence.sessionId !== sessionId ||
        (evidence.reason !== 'busy' && evidence.reason !== 'no-answer')) return null
    this.#roots.set(sessionId, { legId, controlId, started: time, ended: false })
    return { eventId, sessionId, legId, controlId, reason: evidence.reason }
  }

  telnyx(raw: Buffer, headers: Headers, evidence?: ForwardingEvidence): VerifiedInbound | null {
    const event = this.receiveTelnyx(raw, headers, () => evidence)
    return event && 'reason' in event ? event : null
  }

  outgoing(raw: Buffer, headers: Headers): VerifiedOutgoing | null {
    const event = this.receiveTelnyx(raw, headers, () => undefined)
    return event && 'token' in event ? event : null
  }

  openai(raw: Buffer, headers: Headers): VerifiedSip | null {
    const verified = this.#verifyOpenai(raw, headers)
    if (!verified) return null
    const { delivery, event: { id: eventId, data } } = verified
    const links = data.sip_headers.filter(h => h.name.toLowerCase() === 'x-tradie-session')
    if (links.length !== 1 || !sessionToken.test(links[0].value)) return null
    if (!this.claim('delivery:' + delivery, 'incoming:' + eventId, 'call:' + data.call_id)) return null
    // Signature authenticates delivery only. The session must still consume the
    // short-lived token once and recheck consent and scope before accepting SIP.
    return { eventId, callId: data.call_id, token: links[0].value }
  }
}
