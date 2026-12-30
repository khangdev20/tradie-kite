import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { PilotHandoff } from '../../src/services/missed-call/transport'
import type { Action } from '../../src/services/missed-call/session'
import { sampleMessage, simulation } from '../fixtures/missed-call-flow'
import { runHttpsTrial } from '../fixtures/missed-call-https'

describe('Voice infrastructure | loopback HTTPS and simulated Realtime events', () => {
  it.each(['busy', 'no-answer'] as const)('verifies TLS, signed legs in either order and a confirmed callback for %s', async reason => {
    expect(await runHttpsTrial(reason)).toEqual({
      reason, actions: ['greet', 'transfer', 'accept-sip'], early: 'ignore', messages: 1,
    })
  })

  it('a mismatched SIP invitation invalidates the pending handoff and requires leg B teardown', () => {
    const run = simulation()
    const { provider, pilot } = run
    const trace: Action[] = []
    const route = new PilotHandoff(pilot, action => trace.push(action))
    const root = randomUUID()
    const inbound = provider.initiated(root, 'busy')!
    route.inbound(inbound)
    route.gather({ ...inbound, digit: '1', eventId: randomUUID() })
    const transfer = trace[1]
    if (transfer.kind !== 'transfer') throw Error('Transfer unavailable')
    const out = provider.outgoing(root, transfer.token)!
    route.outgoing(out)
    route.sip(provider.incoming(randomUUID(), randomUUID())!)
    route.sip(provider.incoming(randomUUID(), transfer.token)!)
    expect(trace.map(a => a.kind)).toEqual(['greet', 'transfer', 'reject-sip', 'end', 'reject-sip'])
    expect(pilot.closed(inbound.legId)).toBe(false)
    expect(pilot.closed(inbound.legId, out.legId)).toBe(true)
  })

  it('hangup before 5 discards the proposal even after playback and waits for separate evidence', async () => {
    const run = simulation()
    const { provider, pilot } = run
    const trace: Action[] = []
    const route = new PilotHandoff(pilot, action => trace.push(action))
    const root = randomUUID()
    const inbound = provider.initiated(root, 'no-answer')!
    route.inbound(inbound)
    route.gather({ ...inbound, digit: '1', eventId: randomUUID() })
    const transfer = trace[1]
    if (transfer.kind !== 'transfer') throw Error('Transfer unavailable')
    const out = provider.outgoing(root, transfer.token)!
    const callId = randomUUID()
    route.outgoing(out)
    route.sip(provider.incoming(callId, transfer.token)!)
    const call = { callId, eventId: randomUUID() }
    const collect = await pilot.control({ ...call, kind: 'socket.ready' })
    if (collect.kind !== 'collect') throw Error('No speech')
    const read = await pilot.control({ callId, eventId: randomUUID(), kind: 'response.done',
      status: 'completed', turn: collect.turn, costMicros: 5000, candidate: sampleMessage })
    if (read.kind !== 'read-back') throw Error('No read-back')
    const turn = read.turn
    await pilot.control({ callId, turn, eventId: randomUUID(), kind: 'output_audio_buffer.started' })
    await pilot.control({ callId, turn, eventId: randomUUID(), kind: 'response.done', status: 'completed', costMicros: 5000 })
    await pilot.control({ callId, turn, eventId: randomUUID(), kind: 'output_audio_buffer.stopped' })
    await pilot.control({ callId, turn, eventId: randomUUID(), kind: 'playback.confirmed' })
    route.hangup(inbound)
    run.advance(2000)
    expect(await pilot.control({ callId, eventId: randomUUID(), kind: 'key', digit: '5', receivedAt: run.now() }))
      .toEqual({ kind: 'ignore' })
    expect(run.saved.length).toBe(0)
    expect(route.confirmAiEnded(callId)).toBe(false)
    expect(run.forward('busy').action.kind).toBe('decline')
    route.hangup(out)
    expect(run.forward('busy').action.kind).toBe('greet')
  })
})
