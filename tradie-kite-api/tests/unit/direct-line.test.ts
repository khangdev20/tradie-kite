import { createHash, randomBytes } from 'node:crypto'
import Fastify from 'fastify'
import { WebSocket } from 'ws'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pilotEvents } from '../fixtures/missed-call-events'
import { registerDevVoiceIngress } from '../../src/services/missed-call/dev-ingress'
import { directStreamUrl } from '../../src/services/missed-call/direct-telnyx'
import { bridgeMedia } from '../../src/services/missed-call/direct-media'

vi.mock('../../src/services/missed-call/direct-media', () => ({ bridgeMedia: vi.fn() }))
const secret = () => randomBytes(32).toString('base64url')
const arm = secret()
const grant = {
  watch: secret(), did: '+61491570006', pin: '064219', connectionId: 'pilot',
  telnyx: secret(), apiKey: 'sk-proj-' + secret(), projectId: 'proj_test',
}
const apps: ReturnType<typeof Fastify>[] = []
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(apps.splice(0).map(a => a.close()))
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
async function setup(overrides: NodeJS.ProcessEnv = {}) {
  const pilot = pilotEvents()
  const app = Fastify()
  apps.push(app)
  const ops: { command: string; state: string }[] = []
  const fetchMock = vi.fn(async (url: string, opts: RequestInit) => {
    ops.push({ command: url.split('/').pop()!, state: JSON.parse(String(opts.body)).client_state })
    return Response.json({ data: { result: 'ok' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  registerDevVoiceIngress(app, {
    NODE_ENV: 'development', VOICE_VERIFY_WEBHOOKS: '1', K_SERVICE: 'tm-core-temp',
    VOICE_TELNYX_PUBLIC_KEY: pilot.verification.telnyxPublicKey,
    VOICE_TELNYX_CONNECTION_ID: pilot.verification.connectionId,
    VOICE_DIRECT_ARM_SHA256: createHash('sha256').update(arm).digest('hex'),
    VOICE_DIRECT_ARM_UNTIL: String(Date.now() + 1800000), ...overrides,
  })
  await app.ready()
  const control = async (action: string, payload?: object, token = grant.watch) => app.inject({
    method: 'POST', url: '/webhooks/voice/dev/' + action, headers: { authorization: 'Bearer ' + token }, payload,
  })
  const post = async (event: object, valid = true) => {
    const request = pilot.request(event, 'telnyx')
    return (await app.inject({ method: 'POST', url: '/webhooks/voice/telnyx', payload: request.raw,
      headers: { 'content-type': 'application/json', ...(valid ? request.headers : {}) } })).statusCode
  }
  async function claim() {
    expect((await control('arm', grant, arm)).statusCode).toBe(200)
    const waiting = control('watch')
    await vi.waitFor(async () => expect((await control('status')).json().data.watching).toBe(true))
    const event = pilot.telnyx('trial')
    const p = event.data.payload
    expect(await post(event, false)).toBe(401)
    for (const patch of [{ to: '+61491570007' }, { direction: 'outgoing' }]) {
      await post({ data: { ...event.data, payload: { ...p, ...patch } } })
    }
    await Promise.all([post(event), post(pilot.telnyx('racing'))])
    const id = (await waiting).json().data.id
    expect(id).toBe(p.call_control_id)
    expect(ops).toEqual([])
    expect((await control('run', { id: 'wrong' })).statusCode).toBe(409)
    const completed = control('run', { id })
    await vi.waitFor(() => expect(ops.length).toBe(2))
    expect((await control('run', { id })).statusCode).toBe(409)
    const send = (patch: object, type = 'call.gather.ended') => post({ data: {
      ...event.data, event_type: type, payload: { ...p, status: 'valid', digits: grant.pin, client_state: ops[1].state, ...patch },
    } })
    return { send, completed, id }
  }
  return { app, control, claim, pilot, post, ops }
}

describe('ADR-0170 authenticated one-call Dev grant', () => {
  it.each([{ NODE_ENV: 'production' }, { K_SERVICE: 'other' }, { VOICE_DIRECT_ARM_UNTIL: '1' }, { VOICE_DIRECT_ARM_SHA256: '' }])(
    'does not register operator endpoints without the restricted scope %j', async overrides => {
      const { control } = await setup(overrides)
      expect((await control('arm', grant, arm)).statusCode).toBe(404)
    })
  it('starts closed, ignores calls without a watcher and expires without restoring provider keys', async () => {
    const { control, post, pilot, ops } = await setup()
    expect((await control('arm', grant, secret())).statusCode).toBe(404)
    expect((await control('arm', { ...grant, connectionId: 'other' }, arm)).statusCode).toBe(400)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    expect((await control('arm', grant, arm)).statusCode).toBe(200)
    await post(pilot.telnyx('a'))
    expect((await control('status')).json().data.phase).toBe('armed')
    await vi.advanceTimersByTimeAsync(900001)
    expect((await control('status')).json().data.phase).toBe('ended')
    expect((await control('arm', grant, arm)).statusCode).toBe(404)
    expect(ops).toEqual([])
  })
  it('binds consent to one signed leg, blocks replay and closes on a wrong PIN', async () => {
    const { claim, ops, control } = await setup()
    const { send, completed } = await claim()
    await send({ call_leg_id: 'other' })
    await send({ client_state: 'other' })
    await send({ digits: '123456' })
    await send({})
    expect((await completed).json().data.outcome).toBe('denied')
    expect((await control('arm', grant, arm)).statusCode).toBe(404)
    expect(ops.map(o => o.command)).toEqual(['answer', 'gather_using_speak', 'hangup'])
  })
  it('only bridges a signed stream after consent and tears down on caller exit', async () => {
    const { app, claim, ops, pilot } = await setup()
    const address = await app.listen({ host: '127.0.0.1', port: 0 })
    const { send, completed, id } = await claim()
    await Promise.all([send({}), send({})])
    expect(ops.map(o => o.command)).toEqual(['answer', 'gather_using_speak', 'streaming_start'])
    const url = address.replace('http:', 'ws:') + '/webhooks/voice/media'
    const invalid = new WebSocket(url)
    await new Promise(resolve => invalid.once('error', resolve))
    expect(bridgeMedia).not.toHaveBeenCalled()
    const ws = new WebSocket(url, { headers: pilot.request(Buffer.from(directStreamUrl), 'telnyx').headers })
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject))
    expect(bridgeMedia).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      controlId: id, sessionId: 'trial', state: ops[2].state,
    }), expect.any(Function))
    await send({}, 'call.hangup')
    expect((await completed).json().data.outcome).toBe('caller')
    expect(ops).toHaveLength(3)
  })
  it('bounds an unanswered media connection and never accepts a second call', async () => {
    const { claim, ops, pilot, post } = await setup()
    const { send, completed } = await claim()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    await send({})
    await vi.advanceTimersByTimeAsync(60000)
    await post(pilot.telnyx('blocked'))
    expect((await completed).json().data.outcome).toBe('limit')
    expect(ops.map(o => o.command)).toEqual(['answer', 'gather_using_speak', 'streaming_start', 'hangup'])
  })
})
