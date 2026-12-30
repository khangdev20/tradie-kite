import { createHmac, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto'
import { PilotWebhooks, type VerifiedInbound } from '../../src/services/missed-call/webhooks'

/** Local, ephemeral keys. Never consult provider settings or make a network request. */
export function pilotEvents() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const key = randomBytes(32)
  const connectionId = 'pilot'
  const destination = '+61491570006'
  const sipDestination = 'sip:proj_pilot@sip.api.openai.com;transport=tls'
  const verification = {
    telnyxPublicKey: Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url').toString('base64'),
    openaiSecret: 'whsec_' + key.toString('base64'), connectionId,
  }
  const webhooks = new PilotWebhooks({ ...verification, destination, sipDestination })
  const seconds = () => Math.floor(Date.now() / 1000)
  const request = (input: object, provider: 'telnyx' | 'openai', at = seconds(), delivery: string = randomUUID()) => {
    const raw = Buffer.isBuffer(input) ? input : Buffer.from(JSON.stringify(input))
    const headers: Record<string, string> = provider === 'telnyx' ? {
      'telnyx-timestamp': String(at),
      'telnyx-signature-ed25519': sign(null, Buffer.concat([Buffer.from(`${at}|`), raw]), privateKey).toString('base64'),
    } : {
      'webhook-id': delivery, 'webhook-timestamp': String(at),
      'webhook-signature': 'v1,' + createHmac('sha256', key).update(`${delivery}.${at}.`).update(raw).digest('base64'),
    }
    return { raw, headers }
  }
  const controls = new Map<string, string>()
  const transfers = new Set<string>()
  const telnyx = (sessionId: string) => {
    const call_leg_id = randomUUID()
    const call_control_id = 'v3:' + randomUUID()
    controls.set(call_leg_id, call_control_id)
    return { data: {
      event_type: 'call.initiated', record_type: 'event', id: randomUUID(), occurred_at: new Date().toISOString(),
      payload: { call_session_id: sessionId, call_leg_id, call_control_id,
        connection_id: connectionId, direction: 'incoming', to: destination, from: 'anonymous' },
    } }
  }
  function transfer(sessionId: string, token: string, legId: string = randomUUID()) {
    const { data } = telnyx(sessionId)
    if (!controls.has(legId)) {
      controls.set(legId, data.payload.call_control_id)
      transfers.add(legId)
    }
    return request({ data: { ...data, payload: {
      ...data.payload, direction: 'outgoing', to: sipDestination, call_leg_id: legId,
      client_state: Buffer.from(token).toString('base64'),
    } } }, 'telnyx')
  }
  const openai = (callId: string, token: string) => ({
    object: 'event', id: randomUUID(), type: 'realtime.call.incoming', created_at: seconds(),
    data: { call_id: callId, sip_headers: [{ name: 'X-Tradie-Session', value: token }] },
  })
  return {
    verification, webhooks, request, telnyx, openai, transfer,
    hangup(sessionId: string, legId: string, controlId = controls.get(legId)) {
      return request({ data: {
        event_type: 'call.hangup', record_type: 'event', id: randomUUID(), occurred_at: new Date().toISOString(),
        payload: { call_session_id: sessionId, call_leg_id: legId, call_control_id: controlId,
          connection_id: connectionId, to: transfers.has(legId) ? sipDestination : destination, hangup_cause: 'normal_clearing' },
      } }, 'telnyx')
    },
    gather(sessionId: string, legId: string, digit: string | null, controlId = controls.get(legId)) {
      return request({ data: {
        event_type: 'call.gather.ended', record_type: 'event', id: randomUUID(), occurred_at: new Date().toISOString(),
        payload: { call_session_id: sessionId, call_leg_id: legId, call_control_id: controlId,
          connection_id: connectionId, to: destination, status: digit === null ? 'timeout' : 'valid', digits: digit ?? '' },
      } }, 'telnyx')
    },
    initiated(sessionId: string, reason: VerifiedInbound['reason']) {
      const { raw, headers } = request(telnyx(sessionId), 'telnyx')
      return webhooks.telnyx(raw, headers, { sessionId, reason })
    },
    outgoing(sessionId: string, token: string, legId: string = randomUUID()) {
      const { raw, headers } = transfer(sessionId, token, legId)
      return webhooks.outgoing(raw, headers)
    },
    incoming(callId: string, token: string) {
      const { raw, headers } = request(openai(callId, token), 'openai')
      return webhooks.openai(raw, headers)
    },
  }
}
