import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify from 'fastify'
import { createPilotController } from '../../src/services/missed-call/controller'
import { voiceIngress } from '../../src/services/missed-call/ingress'
import type { transferPlan } from '../../src/services/missed-call/transport'
import { sampleMessage, simulation } from './missed-call-flow'

// Only the client making this loopback request trusts the temporary certificate.
function certificate() {
  const dir = mkdtempSync(join(tmpdir(), 'voice-tls-'))
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-keyout', 'key.pem', '-out', 'cert.pem', '-subj', '/CN=127.0.0.1',
      '-addext', 'subjectAltName=IP:127.0.0.1'], { cwd: dir, stdio: 'ignore' })
    return { cert: readFileSync(join(dir, 'cert.pem')), key: readFileSync(join(dir, 'key.pem')) }
  } finally {
    rmSync(dir, { recursive: true })
  }
}

function response(turn: string, candidate?: unknown) {
  const id = randomUUID()
  const meta = { id, metadata: { turn } }
  const output = candidate ? [{ type: 'function_call', name: 'propose_message',
    status: 'completed', arguments: JSON.stringify(candidate) }] : []
  return {
    created: { type: 'response.created', event_id: randomUUID(), response: meta },
    done: { type: 'response.done', event_id: randomUUID(), response: {
      ...meta, output, status: 'completed', usage: { total_tokens: 60 } } },
    audio: (event: string) => ({ type: 'output_audio_buffer.' + event, event_id: randomUUID(), response_id: id }),
  }
}

function check(condition: boolean) {
  if (!condition) throw Error('Unexpected pilot response')
}

export async function runHttpsTrial(reason: 'busy' | 'no-answer') {
  const run = simulation()
  const { provider, pilot } = run
  type Receipt = { provider: 'telnyx' | 'openai'; kind: string; target: string; id: string }
  const trace: Receipt[] = []
  const plans: ReturnType<typeof transferPlan>[] = []
  const route = createPilotController(pilot, {
    mode: 'simulation',
    telnyx: command => {
      if (command.kind === 'transfer') plans.push(command.plan)
      const { kind, target, id } = command
      trace.push({ provider: 'telnyx', kind, target, id })
      return true
    },
    openai: command => {
      if (command.kind === 'accept-sip') {
        const { createResponse, transcription, tracing } = command.settings
        check(createResponse === false && transcription === null && tracing === null)
      }
      const { kind, target, id } = command
      trace.push({ provider: 'openai', kind, target, id })
      return true
    },
    costMicros: usage => usage ? 12000 : null,
  })
  if (!route) throw Error('Local simulation unavailable')
  function issued(index: number, provider: Receipt['provider'], kind: string, target: string) {
    const command = trace[index]
    check(command?.provider === provider && command.kind === kind && command.target === target)
  }
  const sessionId = randomUUID()
  let forwarded = false
  const tls = certificate()
  const app = Fastify({ https: tls, logger: false, disableRequestLogging: true })
  app.register(voiceIngress, {
    webhooks: provider.webhooks, forwarding: () => forwarded ? { sessionId, reason } : undefined,
    awaitingTeardown: route.awaitingTeardown,
    inbound: route.inbound, gather: route.gather, outgoing: route.outgoing, sip: route.sip, hangup: route.hangup,
  })
  const timer = setInterval(() => route.tick(), 100)
  try {
    const base = await app.listen({ host: '127.0.0.1', port: 0 })
    const post = (name: 'telnyx' | 'openai', signed: ReturnType<typeof provider.request>) =>
      new Promise<number | undefined>((resolve, reject) => {
        const req = request(base + '/webhooks/voice/' + name, {
          method: 'POST', ca: tls.cert, agent: false, timeout: 2000,
          headers: { ...signed.headers, 'content-type': 'application/json' },
        }, res => { res.resume(); resolve(res.statusCode) })
        req.on('timeout', () => req.destroy(Error('Local callback timeout')))
        req.on('error', reject)
        req.end(signed.raw)
      })
    const direct = provider.request(provider.telnyx(randomUUID()), 'telnyx')
    check(await post('telnyx', direct) === 401)
    const first = provider.telnyx(sessionId)
    const { call_leg_id: leg, call_control_id: controlA } = first.data.payload
    const inbound = provider.request(first, 'telnyx')
    check(await post('telnyx', { raw: inbound.raw, headers: {} }) === 401)
    check(trace.length === 0)
    forwarded = true
    check(await post('telnyx', inbound) === 204)
    check(await post('telnyx', inbound) === 204)
    check(trace.length === 2)
    issued(0, 'telnyx', 'answer', controlA)
    issued(1, 'telnyx', 'gather', controlA)
    const consent = provider.gather(sessionId, leg, '1')
    check(await post('telnyx', consent) === 204)
    check(await post('telnyx', consent) === 204)
    check(trace.length === 3 && plans.length === 1)
    issued(2, 'telnyx', 'transfer', controlA)
    const [plan] = plans
    check(plan.to === 'sip:proj_pilot@sip.api.openai.com;transport=tls' && plan.time_limit_secs === 120 &&
      plan.media_encryption === 'SRTP' && plan.sip_transport_protocol === 'TLS')
    const legB = randomUUID()
    const callId = randomUUID()
    const outgoing = provider.transfer(sessionId, Buffer.from(plan.target_leg_client_state, 'base64').toString(), legB)
    const controlB: string = JSON.parse(outgoing.raw.toString('utf8')).data.payload.call_control_id
    check(controlB !== controlA)
    const invite = provider.request(provider.openai(callId, plan.custom_headers[0].value), 'openai')
    const a = () => post('telnyx', outgoing)
    const b = () => post('openai', invite)
    check(await (reason === 'busy' ? a() : b()) === 204)
    check(trace.length === 3)
    check(await (reason === 'busy' ? b() : a()) === 204)
    check(await a() === 204 && await b() === 204)
    check(trace.length === 4)
    issued(3, 'openai', 'accept-sip', callId)
    const collect = await route.socket(callId, true)
    if (collect.kind !== 'collect') throw Error('No controlled response')
    issued(4, 'openai', 'collect', callId)
    const firstTurn = response(collect.turn, sampleMessage)
    const receive = (event: unknown) => route.receive(callId, event)
    await receive(firstTurn.created)
    const read = await receive(firstTurn.done)
    if (read.kind !== 'read-back') throw Error('No validated read-back')
    issued(5, 'openai', 'read-back', callId)
    const finalTurn = response(read.turn)
    await receive(finalTurn.created)
    await receive(finalTurn.audio('started'))
    await receive(finalTurn.done)
    await receive(finalTurn.audio('stopped'))
    const submit = () => receive({ type: 'input_audio_buffer.dtmf_event_received',
      event: '5', received_at: Math.floor(run.now() / 1000) })
    await receive({ type: 'playback.confirmed', turn: read.turn })
    const early = await submit()
    check(early.kind === 'ignore')
    check(run.saved.length === 0 && trace.length === 6)
    // The simulated independent listener is the only source of playback evidence.
    await route.playbackConfirmed(callId, read.turn)
    run.advance(2000)
    const done = await submit()
    check(done.kind === 'end' && done.stopAI && !!done.messageId)
    issued(6, 'openai', 'stop', callId)
    issued(7, 'openai', 'hangup', callId)
    issued(8, 'telnyx', 'hangup', controlB)
    issued(9, 'telnyx', 'hangup', controlA)
    check(await post('telnyx', provider.hangup(sessionId, legB)) === 204)
    check(await post('telnyx', provider.hangup(sessionId, leg)) === 204)
    check(route.confirmAiEnded(callId))
    check(run.saved.length === 1 && trace.length === 10)
    check(trace.every(c => !!c.id && c.id !== c.target) && new Set(trace.map(c => c.id)).size === trace.length)
    // Preserve the rehearsal's three handoff milestones, without returning any identifiers.
    const actions = trace.slice(1, 4).map(c => c.kind === 'gather' ? 'greet' : c.kind)
    return { reason, actions, early: early.kind, messages: run.saved.length }
  } finally {
    clearInterval(timer)
    await app.close()
  }
}
