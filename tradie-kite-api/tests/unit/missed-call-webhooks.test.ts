import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pilotEvents } from '../fixtures/missed-call-events'

const proof = { sessionId: 'session-a', reason: 'busy' } as const
const token = 'synthetic-session-token-01'
const now = Date.parse('2026-12-31T00:00:00Z')

describe('ADR-0152 signed pilot events', () => {
  beforeEach(() => { vi.useFakeTimers({ now }) })
  afterEach(() => { vi.useRealTimers() })

  it('requires independent forwarding evidence, restricts the line and discards caller metadata', () => {
    const { webhooks, request, telnyx, initiated } = pilotEvents()
    const event = telnyx(proof.sessionId)
    const direct = request(event, 'telnyx')
    expect(webhooks.telnyx(direct.raw, direct.headers)).toBeNull()
    expect(webhooks.telnyx(direct.raw, direct.headers, { ...proof, sessionId: 'other' })).toBeNull()
    for (const change of [{ direction: 'outgoing' }, { to: '+61491570007' }, { connection_id: 'other' },
      { call_leg_id: '' }, { call_control_id: '' }]) {
      const { raw, headers } = request({ data: { ...event.data, payload: { ...event.data.payload, ...change } } }, 'telnyx')
      expect(webhooks.telnyx(raw, headers, proof)).toBeNull()
    }
    const inbound = initiated('session-b', 'no-answer')
    expect(inbound).toEqual({ sessionId: 'session-b', reason: 'no-answer',
      eventId: expect.any(String), legId: expect.any(String), controlId: expect.any(String) })
  })

  it('rejects modified Telnyx raw bytes, wrong keys, missing signatures, malformed signed bodies and duplicates', () => {
    const { webhooks, request, telnyx, initiated } = pilotEvents()
    const event = telnyx(proof.sessionId)
    const { raw, headers } = request(event, 'telnyx')
    expect(webhooks.telnyx(Buffer.concat([raw, Buffer.from(' ')]), headers, proof)).toBeNull()
    expect(pilotEvents().webhooks.telnyx(raw, headers, proof)).toBeNull()
    expect(webhooks.telnyx(raw, { 'telnyx-timestamp': headers['telnyx-timestamp'] }, proof)).toBeNull()
    const broken = request(Buffer.from('{"data":'), 'telnyx')
    expect(webhooks.telnyx(broken.raw, broken.headers, proof)).toBeNull()
    expect(webhooks.telnyx(raw, headers, proof)).toMatchObject(proof)
    expect(webhooks.telnyx(raw, headers, proof)).toBeNull()
    expect(initiated(proof.sessionId, 'busy')).toBeNull()
  })

  it('requires independent, signed transfer evidence for a single new outgoing leg under the admitted root', () => {
    const { initiated, outgoing, webhooks, telnyx, request } = pilotEvents()
    expect(outgoing(proof.sessionId, token)).toBeNull()
    const inbound = initiated(proof.sessionId, 'busy')!
    const { data } = telnyx(proof.sessionId)
    const wrongTarget = request({ data: { ...data, payload: {
      ...data.payload, direction: 'outgoing', to: 'sip:proj_other@sip.api.openai.com;transport=tls',
      client_state: Buffer.from(token).toString('base64'),
    } } }, 'telnyx')
    expect(webhooks.outgoing(wrongTarget.raw, wrongTarget.headers)).toBeNull()
    expect(outgoing(proof.sessionId, token, inbound.legId)).toBeNull()
    expect(outgoing(proof.sessionId, '')).toBeNull()
    expect(outgoing(proof.sessionId, token, 'leg-b')).toEqual({
      eventId: expect.any(String), sessionId: proof.sessionId, legId: 'leg-b', controlId: expect.any(String), token,
    })
    expect(outgoing(proof.sessionId, token)).toBeNull()
  })

  it('rejects stale or future deliveries and stale events redelivered with fresh signatures', () => {
    const { webhooks, request, telnyx, openai } = pilotEvents()
    const a = telnyx(proof.sessionId)
    const b = openai('call-b', token)
    for (const at of [now / 1000 - 121, now / 1000 + 60, now / 1000 + 600]) {
      if (at === now / 1000 + 600) vi.advanceTimersByTime(600_000)
      const left = request(a, 'telnyx', at)
      const right = request(b, 'openai', at)
      expect(webhooks.telnyx(left.raw, left.headers, proof)).toBeNull()
      expect(webhooks.openai(right.raw, right.headers)).toBeNull()
    }
  })

  it('binds OpenAI delivery, event and call IDs and checks the exact body before parsing', () => {
    const { webhooks, openai, request, incoming } = pilotEvents()
    const event = openai('call-b', token)
    const { raw, headers } = request(event, 'openai')
    expect(webhooks.openai(raw, { ...headers, 'webhook-id': 'other' })).toBeNull()
    expect(webhooks.openai(raw, { ...headers, 'webhook-signature': undefined })).toBeNull()
    expect(webhooks.openai(Buffer.concat([raw, Buffer.from('\n')]), headers)).toBeNull()
    expect(pilotEvents().webhooks.openai(raw, headers)).toBeNull()
    const broken = request(Buffer.from('{'), 'openai')
    expect(webhooks.openai(broken.raw, broken.headers)).toBeNull()
    expect(webhooks.openai(raw, headers)).toEqual({ eventId: event.id, callId: 'call-b', token })
    const retry = request(event, 'openai')
    expect(webhooks.openai(retry.raw, retry.headers)).toBeNull()
    expect(incoming('call-b', token)).toBeNull()
    const duplicate = request(openai('call-c', token), 'openai', undefined, headers['webhook-id'])
    expect(webhooks.openai(duplicate.raw, duplicate.headers)).toBeNull()
  })

  it('requires the Realtime event and exactly one plausible link, never From, To or Call-ID', () => {
    const { webhooks, openai, request } = pilotEvents()
    const event = openai('call-b', token)
    const link = { name: 'x-tradie-session', value: token }
    const send = (value: object) => {
      const { raw, headers } = request(value, 'openai')
      return webhooks.openai(raw, headers)
    }
    expect(send({ ...event, type: 'live.transport.incoming' })).toBeNull()
    expect(send({ ...event, id: '' })).toBeNull()
    expect(send({ ...event, data: { ...event.data, call_id: '' } })).toBeNull()
    const caller = ['From', 'To', 'Call-ID'].map(name => ({ name, value: token }))
    for (const sip_headers of [caller, [{ ...link, value: 'short' }], [...event.data.sip_headers, link]]) {
      expect(send({ ...event, data: { ...event.data, sip_headers } })).toBeNull()
    }
    expect(send({ ...event, data: { ...event.data, sip_headers: [...caller, link] } }))
      .toEqual({ eventId: event.id, callId: 'call-b', token })
  })
})
