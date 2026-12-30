import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { voiceIngress } from '../../src/services/missed-call/ingress'
import { pilotEvents } from '../fixtures/missed-call-events'

function harness() {
  const events = pilotEvents()
  const webhook = {
    webhooks: events.webhooks,
    forwarding: vi.fn(() => ({ sessionId: 'root', reason: 'no-answer' as const })),
    inbound: vi.fn(), outgoing: vi.fn(), gather: vi.fn(), sip: vi.fn(), hangup: vi.fn(),
  }
  const logs: string[] = []
  const app = Fastify({ logger: { stream: { write: (line: string) => { logs.push(line) } } } })
  app.register(voiceIngress, webhook)
  app.post('/normal', async req => ({ parsed: !Buffer.isBuffer(req.body) }))
  const post = (provider: string, signed: ReturnType<typeof events.request>, content = 'application/json') =>
    app.inject({ method: 'POST', url: '/webhooks/voice/' + provider, payload: signed.raw,
      headers: { 'content-type': content, ...signed.headers } })
  return { app, logs, events, webhook, post }
}

describe('ADR-0152 pilot ingress', () => {
  let run: ReturnType<typeof harness>
  afterEach(async () => { await run.app.close() })

  it('authenticates both legs, consent and SIP over the original bytes, acknowledging exact repeats once', async () => {
    run = harness()
    const { app, events, webhook, post } = run
    const inbound = events.telnyx('root')
    const legId = inbound.data.payload.call_leg_id
    const token = 'synthetic-session-token-01'
    const a = events.request(Buffer.from(JSON.stringify(inbound, null, 2)), 'telnyx')
    const digit = events.gather('root', legId, '1')
    const b = events.transfer('root', token, 'leg-b')
    const sip = events.request(events.openai('call-b', token), 'openai')
    for (const request of [a, digit, b, sip]) {
      for (let count = 0; count < 2; count++) {
        const response = await post(request === sip ? 'openai' : 'telnyx', request, 'application/json; charset=utf-8')
        expect([response.statusCode, response.body]).toEqual([204, ''])
      }
    }
    for (const handler of [webhook.forwarding, webhook.inbound, webhook.gather, webhook.outgoing, webhook.sip]) {
      expect(handler).toHaveBeenCalledOnce()
    }
    expect(webhook.gather).toHaveBeenCalledWith({ sessionId: 'root', legId, digit: '1', eventId: expect.any(String) })
    expect(webhook.outgoing).toHaveBeenCalledWith(expect.objectContaining({ legId: 'leg-b', token }))
    expect(webhook.sip).toHaveBeenCalledWith(expect.objectContaining({ callId: 'call-b', token }))
    expect((await app.inject({ method: 'POST', url: '/normal', payload: { ok: true } })).json()).toEqual({ parsed: true })
  })

  it('ignores unrelated, late or invalid gathers and never mistakes the send digit for consent', async () => {
    run = harness()
    const { events, webhook, post } = run
    const a = events.telnyx('root')
    const { call_leg_id: leg, call_control_id: control } = a.data.payload
    expect((await post('telnyx', events.gather('root', leg, '1'))).statusCode).toBe(401)
    await post('telnyx', events.request(a, 'telnyx'))
    for (const request of [events.gather('root', 'other', '1', control), events.gather('other', leg, '1'),
      events.gather('root', leg, '1', 'wrong')]) expect((await post('telnyx', request)).statusCode).toBe(401)
    for (const digit of ['5', null, '2', '0']) await post('telnyx', events.gather('root', leg, digit))
    expect(webhook.gather.mock.calls.map(([event]) => event.digit)).toEqual([null, null, '2', '0'])
    await post('telnyx', events.transfer('root', 'synthetic-session-token-01'))
    expect((await post('telnyx', events.gather('root', leg, '1'))).statusCode).toBe(401)
  })

  it.each(['a-first', 'b-first'])('authenticates each hangup independently and only once, %s', async order => {
    run = harness()
    const { events, webhook, post } = run
    const inbound = events.telnyx('root')
    const { call_leg_id: a, call_control_id: controlA } = inbound.data.payload
    const b = 'leg-b'
    await post('telnyx', events.request(inbound, 'telnyx'))
    await post('telnyx', events.transfer('root', 'synthetic-session-token-01', b))
    for (const bad of [events.hangup('root', b, controlA), events.hangup('other', a), events.hangup('root', 'other', controlA)]) {
      expect((await post('telnyx', bad)).statusCode).toBe(401)
    }
    const legs = order === 'a-first' ? [a, b] : [b, a]
    for (const legId of legs) {
      const closed = events.hangup('root', legId)
      expect((await post('telnyx', { ...closed, headers: {} })).statusCode).toBe(401)
      expect((await post('telnyx', closed)).statusCode).toBe(204)
      expect((await post('telnyx', closed)).statusCode).toBe(204)
      expect((await post('telnyx', events.hangup('root', legId))).statusCode).toBe(401)
    }
    expect(webhook.hangup.mock.calls).toEqual(legs.map(legId => [{ kind: 'hangup', eventId: expect.any(String), sessionId: 'root', legId }]))
    expect(webhook.gather).not.toHaveBeenCalled()
  })

  it('closes the original leg before a late consent or transfer can dispatch', async () => {
    run = harness()
    const { events, webhook, post } = run
    const inbound = events.telnyx('root')
    const legId = inbound.data.payload.call_leg_id
    await post('telnyx', events.request(inbound, 'telnyx'))
    await post('telnyx', events.hangup('root', legId))
    expect((await post('telnyx', events.gather('root', legId, '1'))).statusCode).toBe(401)
    expect((await post('telnyx', events.transfer('root', 'synthetic-session-token-01'))).statusCode).toBe(401)
    expect(webhook.outgoing).not.toHaveBeenCalled()
    expect(webhook.gather).not.toHaveBeenCalled()
  })

  it('rejects oversized, unsigned, malformed, wrong media and tampered bodies without dispatch or reflection', async () => {
    run = harness()
    const { events, webhook, post } = run
    const signed = events.request(events.telnyx('root'), 'telnyx')
    const bad = { raw: Buffer.from('unprintable'), headers: {} }
    for (const provider of ['telnyx', 'openai']) {
      expect((await post(provider, { ...bad, raw: Buffer.alloc(65537) })).statusCode).toBe(413)
      expect((await post(provider, bad, 'text/plain')).statusCode).toBe(415)
      const response = await post(provider, bad)
      expect([response.statusCode, response.body]).toEqual([401, ''])
    }
    expect((await post('telnyx', { ...signed, raw: Buffer.concat([signed.raw, Buffer.from(' ')]) })).statusCode).toBe(401)
    expect((await post('telnyx', events.request(bad.raw, 'telnyx'))).statusCode).toBe(401)
    for (const callback of [webhook.forwarding, webhook.inbound, webhook.gather, webhook.sip, webhook.outgoing]) {
      expect(callback).not.toHaveBeenCalled()
    }
    expect(run.logs.join('')).not.toContain('unprintable')
  })

  it('never logs or echoes errors from the controller or acknowledges a failed delivery as successful', async () => {
    run = harness()
    const { events, webhook, post, logs } = run
    webhook.inbound.mockRejectedValueOnce(new Error('unprintable'))
    const delivery = events.request(events.telnyx('root'), 'telnyx')
    const response = await post('telnyx', delivery)
    expect([response.statusCode, response.body]).toEqual([500, ''])
    expect((await post('telnyx', delivery)).statusCode).toBe(401)
    expect(webhook.inbound).toHaveBeenCalledOnce()
    expect(logs.join('')).not.toContain('unprintable')
  })
})
