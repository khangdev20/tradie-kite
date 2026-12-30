import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerDevVoiceIngress } from '../../src/services/missed-call/dev-ingress'
import { pilotEvents } from '../fixtures/missed-call-events'

function receiver(overrides: NodeJS.ProcessEnv = {}) {
  const events = pilotEvents()
  const logs: string[] = []
  const app = Fastify({ logger: { stream: { write: (line: string) => { logs.push(line) } } } })
  const { telnyxPublicKey, openaiSecret, connectionId } = events.verification
  registerDevVoiceIngress(app, {
    NODE_ENV: 'development', VOICE_VERIFY_WEBHOOKS: '1',
    VOICE_TELNYX_PUBLIC_KEY: telnyxPublicKey, VOICE_TELNYX_CONNECTION_ID: connectionId,
    VOICE_OPENAI_WEBHOOK_SECRET: openaiSecret, ...overrides,
  })
  const post = async (provider: string, request: ReturnType<typeof events.request>, headers = {}) => {
    const response = await app.inject({
      method: 'POST', url: '/webhooks/voice/' + provider, payload: request.raw,
      headers: { 'content-type': 'application/json; charset=utf-8', ...request.headers, ...headers },
    })
    expect(response.body).toBe('')
    return response.statusCode
  }
  return { app, logs, events, post }
}

describe('ADR-0152 verification-only endpoints', () => {
  let run: ReturnType<typeof receiver>
  afterEach(async () => {
    vi.restoreAllMocks()
    await run.app.close()
  })

  it.each([
    { NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { NODE_ENV: undefined },
    { VOICE_VERIFY_WEBHOOKS: undefined }, { VOICE_VERIFY_WEBHOOKS: 'true' },
  ])('only registers in explicitly enabled development environments (%o)', async overrides => {
    run = receiver(overrides)
    await run.app.ready()
    for (const provider of ['telnyx', 'openai']) {
      expect(run.app.hasRoute({ method: 'POST', url: '/webhooks/voice/' + provider })).toBe(false)
    }
  })

  it.each([
    [{ VOICE_TELNYX_PUBLIC_KEY: undefined }, 503, 204],
    [{ VOICE_TELNYX_PUBLIC_KEY: 'invalid' }, 503, 204],
    [{ VOICE_TELNYX_CONNECTION_ID: '' }, 503, 204],
    [{ VOICE_TELNYX_CONNECTION_ID: 'another-app' }, 401, 204],
    [{ VOICE_OPENAI_WEBHOOK_SECRET: undefined }, 204, 503],
    [{ VOICE_OPENAI_WEBHOOK_SECRET: 'whsec_invalid' }, 204, 503],
  ] as const)('fails closed per provider (%o)', async (overrides, telnyxStatus, openaiStatus) => {
    run = receiver(overrides)
    const { events, post } = run
    expect(await post('telnyx', events.request(events.telnyx('root'), 'telnyx'))).toBe(telnyxStatus)
    expect(await post('openai', events.request(events.openai('sip', 'test'), 'openai'))).toBe(openaiStatus)
  })

  it('verifies raw bytes, scope and time on every delivery without calling providers or logging content', async () => {
    run = receiver()
    const { events, post, logs } = run
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected provider request'))
    const telnyx = events.telnyx('private-session')
    const sip = events.openai('private-call-id', 'private-session')
    // A normal provider test can lack X-Tradie-Session. ACK is not SIP acceptance.
    sip.data.sip_headers = [{ name: 'From', value: 'private-sip-contact' }]
    for (const provider of ['telnyx', 'openai'] as const) {
      const event = provider === 'telnyx' ? telnyx : sip
      const raw = Buffer.from(JSON.stringify(event, null, 2))
      const signed = events.request(raw, provider)
      expect(await post(provider, signed)).toBe(204)
      expect(await post(provider, signed)).toBe(204)
      expect(await post(provider, { raw, headers: {} })).toBe(401)
      expect(await post(provider, { ...signed, raw: Buffer.from(JSON.stringify(event)) })).toBe(401)
      expect(await post(provider, pilotEvents().request(raw, provider))).toBe(401)
      expect(await post(provider, events.request(raw, provider, Math.floor(Date.now() / 1000) - 130))).toBe(401)
      expect(await post(provider, events.request(Buffer.from('{private-malformed'), provider))).toBe(401)
      expect(await post(provider, signed, { 'content-encoding': 'gzip' })).toBe(415)
      expect(await post(provider, signed, { 'content-type': 'text/plain' })).toBe(415)
      expect(await post(provider, { ...signed, raw: Buffer.alloc(65537) })).toBe(413)
    }
    expect(await post('openai', events.request({ ...sip, type: 'response.completed' }, 'openai'))).toBe(401)
    expect(await post('telnyx', events.request({ ...telnyx, data: { ...telnyx.data, payload: {
      ...telnyx.data.payload, direction: undefined,
    } } }, 'telnyx'))).toBe(401)
    expect(fetch).not.toHaveBeenCalled()
    expect(logs.join('')).not.toContain('private-')
  })
})
