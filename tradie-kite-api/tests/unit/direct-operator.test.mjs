import { randomBytes, createHash } from 'node:crypto'
import Fastify from 'fastify'
import { expect, it, vi } from 'vitest'
import { watchCall } from '../../scripts/voice-dev-once.mjs'
import { registerDevVoiceIngress } from '../../src/services/missed-call/dev-ingress'
import { pilotEvents } from '../fixtures/missed-call-events'

const token = () => randomBytes(32).toString('base64url')
it('connects a local watchdog over HTTP before answering, tears down and never exposes the PIN', async () => {
  const app = Fastify()
  const pilot = pilotEvents()
  const arm = token()
  const grant = {
    watch: token(), did: '+61491570006', pin: '845301', connectionId: 'pilot',
    telnyx: token(), apiKey: 'sk-proj-' + token(), projectId: 'proj_test',
  }
  registerDevVoiceIngress(app, {
    NODE_ENV: 'development', VOICE_VERIFY_WEBHOOKS: '1', K_SERVICE: 'tm-core-temp',
    VOICE_TELNYX_PUBLIC_KEY: pilot.verification.telnyxPublicKey,
    VOICE_TELNYX_CONNECTION_ID: pilot.verification.connectionId,
    VOICE_DIRECT_ARM_SHA256: createHash('sha256').update(arm).digest('hex'),
    VOICE_DIRECT_ARM_UNTIL: String(Date.now() + 1800000),
  })
  const local = await app.listen({ host: '127.0.0.1', port: 0 })
  const http = globalThis.fetch
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const commands = []
  const post = async event => {
    const { raw, headers } = pilot.request(event, 'telnyx')
    return app.inject({ method: 'POST', url: '/webhooks/voice/telnyx', payload: raw,
      headers: { 'content-type': 'application/json', ...headers } })
  }
  vi.stubGlobal('fetch', async (url, options) => {
    const u = new URL(url)
    if (u.hostname === 'api.telnyx.com') {
      commands.push(u.pathname.split('/').pop())
      return Response.json({ data: { result: 'ok' } })
    }
    expect(u.hostname).toBe('tm-core-temp-461926091537.australia-southeast1.run.app')
    return http(local + u.pathname, options)
  })
  try {
    const finished = watchCall(grant, arm)
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.stringMatching(/^ARMED/)))
    const event = pilot.telnyx('trial')
    expect((await post(event)).statusCode).toBe(204)
    await vi.waitFor(() => expect(commands).toEqual(['answer', 'gather_using_speak']))
    await post({ data: { ...event.data, event_type: 'call.hangup' } })
    await finished
    expect(log).toHaveBeenCalledWith('CLOSED: caller')
    for (const privateValue of [arm, grant.watch, grant.did, grant.pin, grant.telnyx, grant.apiKey]) {
      expect(JSON.stringify(log.mock.calls)).not.toContain(privateValue)
    }
  } finally {
    log.mockRestore()
    vi.unstubAllGlobals()
    await app.close()
  }
})

it('never retries arm, asks Telnyx to hang up the bound call on Dev connection loss', async () => {
  const calls = []
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubGlobal('fetch', async url => {
    const path = new URL(url).pathname
    const action = path.split('/').pop()
    calls.push(action)
    if (action === 'run') throw Error('connection lost')
    if (action === 'hangup') expect(path).toBe('/v2/calls/v3%3Asynthetic/actions/hangup')
    return Response.json({ data: {
      arm: { expires: Date.now() + 900000 }, status: { phase: 'armed', watching: true },
      watch: { phase: 'claimed', id: 'v3:synthetic' },
    }[action] })
  })
  try {
    await expect(watchCall({ watch: token(), telnyx: token() }, token())).rejects.toThrow('connection lost')
    expect(calls).toEqual(['arm', 'watch', 'status', 'run', 'hangup', 'stop'])
  } finally {
    log.mockRestore()
    vi.unstubAllGlobals()
  }
})
