import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify from 'fastify'
import { voiceIngress } from '../../src/services/missed-call/ingress'
import { PilotHandoff, PilotSideband, transferPlan } from '../../src/services/missed-call/transport'
import type { Action } from '../../src/services/missed-call/session'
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
  const trace: Action[] = []
  const route = new PilotHandoff(pilot, command => trace.push(command))
  const sessionId = randomUUID()
  const tls = certificate()
  const app = Fastify({ https: tls, logger: false, disableRequestLogging: true })
  app.register(voiceIngress, {
    webhooks: provider.webhooks, forwarding: () => ({ sessionId, reason }),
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
    const first = provider.telnyx(sessionId)
    const leg = first.data.payload.call_leg_id
    const inbound = provider.request(first, 'telnyx')
    check(await post('telnyx', { raw: inbound.raw, headers: {} }) === 401)
    check(await post('telnyx', inbound) === 204)
    check(await post('telnyx', inbound) === 204)
    check(trace.length === 1 && trace[0].kind === 'greet')
    check(await post('telnyx', provider.gather(sessionId, leg, '1')) === 204)
    const consent = trace[1]
    if (consent?.kind !== 'transfer') throw Error('Transfer not authorised')
    const plan = transferPlan('proj_pilot', consent)
    check(plan.time_limit_secs === 120 && plan.media_encryption === 'SRTP' && plan.sip_transport_protocol === 'TLS')
    const legB = randomUUID()
    const callId = randomUUID()
    const outgoing = provider.transfer(sessionId, Buffer.from(plan.target_leg_client_state, 'base64').toString(), legB)
    const invite = provider.request(provider.openai(callId, plan.custom_headers[0].value), 'openai')
    const a = () => post('telnyx', outgoing)
    const b = () => post('openai', invite)
    check(await (reason === 'busy' ? a() : b()) === 204)
    check(trace.length === 2)
    check(await (reason === 'busy' ? b() : a()) === 204)
    const accepted = trace[2]
    check(accepted.kind === 'accept-sip' && !accepted.createResponse && accepted.tracing === null && accepted.transcription === null)
    const socket = new PilotSideband(pilot, callId, usage => usage ? 12000 : null)
    const collect = await socket.socket(true)
    if (collect.kind !== 'collect') throw Error('No controlled response')
    const firstTurn = response(collect.turn, sampleMessage)
    await socket.receive(firstTurn.created)
    const read = await socket.receive(firstTurn.done)
    if (read.kind !== 'read-back') throw Error('No validated read-back')
    const finalTurn = response(read.turn)
    await socket.receive(finalTurn.created)
    await socket.receive(finalTurn.audio('started'))
    await socket.receive(finalTurn.done)
    await socket.receive(finalTurn.audio('stopped'))
    const submit = () => socket.receive({ type: 'input_audio_buffer.dtmf_event_received',
      event: '5', received_at: Math.floor(run.now() / 1000) })
    await socket.receive({ type: 'playback.confirmed', turn: read.turn })
    const early = await submit()
    check(early.kind === 'ignore')
    check(run.saved.length === 0)
    // The simulated independent listener is the only source of playback evidence.
    await pilot.control({ kind: 'playback.confirmed', callId, eventId: randomUUID(), turn: read.turn })
    run.advance(2000)
    const done = await submit()
    check(done.kind === 'end' && done.stopAI && !!done.messageId)
    check(await post('telnyx', provider.hangup(sessionId, legB)) === 204)
    check(await post('telnyx', provider.hangup(sessionId, leg)) === 204)
    check(route.confirmAiEnded(callId))
    check(run.saved.length === 1)
    return { reason, actions: trace.map(a => a.kind), early: early.kind, messages: run.saved.length }
  } finally {
    clearInterval(timer)
    await app.close()
  }
}
