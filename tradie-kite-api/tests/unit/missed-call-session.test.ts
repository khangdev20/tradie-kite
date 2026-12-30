import { randomBytes, randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { fallback } from '../../src/services/missed-call/session'
import { replyStyle } from '../../src/services/missed-call/voice-copy'
import { sampleMessage, simulation } from '../fixtures/missed-call-flow'

type Run = ReturnType<typeof simulation>
type Call = ReturnType<Run['forward']>
const stop = { kind: 'end', stopAI: true }
const manual = { kind: 'end', stopAI: false, fallback }
const transfer = (call: Call) => {
  const action = call.press('1')
  if (action.kind !== 'transfer') throw Error('Expected a simulated SIP transfer')
  return action
}
const finish = (turn: string, costMicros: number | null = 1) =>
  ({ kind: 'response.done', turn, status: 'completed', costMicros, candidate: sampleMessage } as const)
const confirm = (run: Run, call: Call) => call.send({ kind: 'key', digit: '5', receivedAt: run.now() })

async function played(run: Run) {
  const call = run.forward('busy')
  await call.play(await call.propose(await call.begin()))
  run.advance(10)
  return call
}

describe('ADR-0152 | caller guidance', () => {
  it('guides ordinary replies, privacy warnings and early exits separately', () => {
    expect(replyStyle).toMatch(/Skip greetings and introductions.*answer honestly/)
    expect(replyStyle).toMatch(/apologise or correct.*No worries/)
    expect(replyStyle).toContain('at most one short question')
    expect(replyStyle).toMatch(/refusal of AI.*take care/)
    expect(replyStyle).toMatch(/access codes.*never request or repeat/)
    expect(replyStyle).toMatch(/privacy.*over the phone or in chat.*request a time with the tradie/)
  })

  it('discloses AI once before consent, supports replay and uses the reply style only after handoff', async () => {
    const call = simulation().forward('busy')
    if (call.action.kind !== 'greet') throw Error('Expected the disclosure')
    const greeting = call.action.text
    expect(greeting.match(/\bAI\b/g)).toHaveLength(1)
    expect(greeting).toContain('Example Plumbing')
    expect(greeting).toMatch(/Press 1.*AI assistant.*processed overseas.*check the summary.*send it to the tradie.*Press 2.*0 to decline/)
    expect(call.press('2')).toMatchObject({ kind: 'greet', text: greeting })
    const action = transfer(call)
    expect(call.connect(action.token)).toMatchObject({ kind: 'accept-sip', createResponse: false })
    const first = await call.send({ kind: 'socket.ready' })
    expect(first).toMatchObject({ kind: 'collect', text: expect.stringContaining(replyStyle) })
    if (first.kind !== 'collect') throw Error('Expected the first collection prompt')
    const next = await call.send({ kind: 'response.done', turn: first.turn, status: 'completed', costMicros: 500 })
    expect(next).toMatchObject({ kind: 'collect', text: first.text })
    expect(first.text).not.toContain(greeting)
    expect(first.text).toContain('callback number explicitly')
    expect(first.text).toContain('confirm after the read-back')
  })
})

describe('ADR-0152 | admission and independent deadlines', () => {
  it('never answers without a phone budget and never transfers without AI credit', () => {
    expect(simulation({ phoneAttempts: 0 }).forward('busy').action.kind).toBe('decline')
    expect(simulation({ legASeconds: 0 }).forward('busy').action.kind).toBe('decline')
    for (const aiMicros of [0, 99_999, NaN]) {
      const call = simulation({ aiMicros }).forward('busy')
      expect(call.action).toEqual(manual)
      expect(call.press('1').kind).toBe('ignore')
    }
  })

  it('rejects consent on the wrong leg, repeated events and invalid input after one reminder', () => {
    const run = simulation()
    const call = run.forward('busy')
    expect(run.pilot.start(call.inbound).kind).toBe('ignore')
    expect(run.pilot.consent(call.legB, 'event', '1').kind).toBe('ignore')
    expect(call.press(null, 'silence').kind).toBe('greet')
    expect(call.press('1', 'silence').kind).toBe('ignore')
    expect(call.press('5')).toEqual(manual)
    expect(run.saved.length).toBe(0)
  })

  it('rechecks work before transfer and profile before accepting the second leg', () => {
    const before = simulation()
    const busy = before.forward('busy')
    before.access.jobs[0].status = 'COMPLETED'
    expect(busy.press('1')).toEqual(manual)

    const run = simulation()
    const call = run.forward('no-answer')
    const { token } = transfer(call)
    run.access.activeScope.profileId = 'different-profile'
    expect(call.connect(token)).toEqual(manual)
    expect(run.pilot.closed(call.inbound.legId, call.legB)).toBe(true)
  })

  it('disarms a mismatched SIP invitation even if a second invite presents the right token', () => {
    const run = simulation()
    const call = run.forward('busy')
    const { token } = transfer(call)
    const leg = run.provider.outgoing(call.inbound.sessionId, token, call.legB)
    const wrong = run.provider.incoming(randomUUID(), randomBytes(24).toString('base64url'))
    const late = run.provider.incoming(randomUUID(), token)
    if (!leg || !wrong || !late) throw Error('Expected signed fixture events')
    expect(run.pilot.accept(leg, wrong).kind).toBe('reject-sip')
    expect(run.pilot.accept(leg, late).kind).toBe('reject-sip')
    expect(run.pilot.tick()).toEqual(manual)
    expect(run.pilot.closed(call.inbound.legId)).toBe(false)
    expect(run.pilot.closed(call.inbound.legId, call.legB)).toBe(true)
  })

  it('expires the transfer token even if the original leg has time remaining', () => {
    const run = simulation()
    const call = run.forward('no-answer')
    const { token } = transfer(call)
    run.advance(20_000)
    expect(call.connect(token)).toEqual(manual)
    expect(run.saved.length).toBe(0)
  })

  it('requires at least five seconds for a transfer and never extends leg A on repeat', () => {
    expect(transfer(simulation({ legASeconds: 5 }).forward('busy')).seconds).toBe(5)
    for (const elapsed of [1_000, 4_001]) {
      const run = simulation({ legASeconds: 5 })
      const call = run.forward('busy')
      run.advance(elapsed)
      expect(call.press('1').kind).toBe('end')
    }
    const run = simulation({ legASeconds: 5 })
    const call = run.forward('busy')
    run.advance(4_000)
    expect(call.press('2')).toMatchObject({ kind: 'greet', seconds: 1 })
    run.advance(1_000)
    expect(run.pilot.tick()).toEqual({ kind: 'end', stopAI: false })
  })

  it('limits the AI leg to 120 seconds even when no WebSocket event arrives', () => {
    const run = simulation()
    const call = run.forward('no-answer')
    const { token, seconds } = transfer(call)
    expect(seconds).toBe(120)
    expect(call.connect(token)).toEqual({ kind: 'accept-sip', createResponse: false, transcription: null, tracing: null })
    run.advance(119_999)
    expect(run.pilot.tick().kind).toBe('ignore')
    run.advance(1)
    expect(run.pilot.tick()).toEqual(stop)
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
  })
})

describe('ADR-0152 | usage and provider events', () => {
  it.each([null, -1, 0.25, 100_001])('halts the pilot on unusable or excess usage (%s)', async cost => {
    const run = simulation()
    const call = run.forward('busy')
    expect(await call.send(finish(await call.begin(), cost))).toEqual(stop)
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    expect(run.forward('busy').action).toEqual(manual)
  })

  it('reserves the next turn before reading back and never refunds a duplicate completion', async () => {
    const run = simulation({ aiMicros: 110_000 })
    const call = run.forward('busy')
    const turn = await call.begin()
    expect(await call.send(finish(turn, 10_001))).toEqual(stop)
    expect((await call.send(finish(turn, 0))).kind).toBe('ignore')
    expect(run.saved.length).toBe(0)
  })

  it('rejects extra fields, protected details, invalid callbacks and long text, then stops at eight turns', async () => {
    const run = simulation()
    const call = run.forward('busy')
    let turn = await call.begin()
    const invalid = [
      { transcript: 'Extra data' }, { action: 'createJob' }, { request: 'Gate code 1234' }, { callback: 'anonymous' },
      { name: '' }, { suburb: 'x'.repeat(81) }, { request: 'one\ntwo' }, { preferredTime: 'x'.repeat(81) },
    ]
    for (const [index, field] of invalid.entries()) {
      const next = await call.send({ ...finish(turn), candidate: { ...sampleMessage, ...field } })
      if (index === invalid.length - 1) expect(next).toEqual(stop)
      else {
        if (next.kind !== 'collect') throw Error('Invalid candidate reached the read-back')
        expect(next.maxTokens).toBeLessThanOrEqual(384)
        turn = next.turn
      }
    }
    expect(run.saved.length).toBe(0)
  })

  it.each(['incomplete', 'failed', 'cancelled'] as const)('never reads or saves a %s result', async status => {
    const run = simulation()
    const call = run.forward('busy')
    expect(await call.send({ ...finish(await call.begin()), status })).toEqual(stop)
    expect((await confirm(run, call)).kind).toBe('ignore')
    expect(run.saved.length).toBe(0)
  })

  it('requires the right socket, turn, event ID and playback order before 5 can send', async () => {
    const run = simulation()
    const call = run.forward('busy')
    const turn = await call.begin()
    expect((await run.pilot.control({ ...finish(turn), eventId: 'foreign', callId: 'other' })).kind).toBe('ignore')
    expect((await call.send(finish('unknown'))).kind).toBe('ignore')
    expect((await call.send(finish(turn), '')).kind).toBe('ignore')
    const read = await call.propose(turn)
    expect((await call.send(finish(turn))).kind).toBe('ignore')
    await call.send({ kind: 'playback.confirmed', turn: read }, 'early')
    await call.send({ kind: 'output_audio_buffer.started', turn: read })
    await call.send(finish(read))
    await call.send({ kind: 'output_audio_buffer.stopped', turn: read })
    await call.send({ kind: 'playback.confirmed', turn: read }, 'early')
    run.advance(1)
    expect((await confirm(run, call)).kind).toBe('ignore')
    await call.send({ kind: 'playback.confirmed', turn: read })
    expect((await confirm(run, call)).kind).toBe('ignore')
    expect((await call.send({ kind: 'key', digit: '5', receivedAt: run.now() + 1 })).kind).toBe('ignore')
    expect(run.saved.length).toBe(0)
  })

  it('stops on an interrupted, unsettled turn and blocks subsequent AI usage', async () => {
    const run = simulation()
    const call = run.forward('busy')
    const turn = await call.propose(await call.begin())
    expect(await call.send({ kind: 'interrupt', turn })).toEqual(stop)
    await call.play(turn)
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    expect(run.forward('busy').action).toEqual(manual)
    expect(run.saved.length).toBe(0)
  })
})

describe('ADR-0152 | final authority and teardown', () => {
  it('lets an accepted call finish after work ends but admits no further call', async () => {
    const run = simulation()
    const call = run.forward('busy')
    const turn = await call.begin()
    run.access.jobs[0].status = 'COMPLETED'
    expect(run.pilot.tick().kind).toBe('ignore')
    await call.play(await call.propose(turn))
    run.advance(1)
    expect((await confirm(run, call)).kind).toBe('end')
    expect(run.saved.length).toBe(1)
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    expect(run.forward('busy').action).toEqual(manual)
  })

  it('rechecks the active profile at key 5 and ends immediately on a revoked permission or switch', async () => {
    const run = simulation()
    const call = await played(run)
    run.access.activeScope.profileId = 'different-profile'
    expect(await confirm(run, call)).toEqual(stop)
    expect(run.saved.length).toBe(0)
    for (const field of ['enabled', 'permission'] as const) {
      const revoked = simulation()
      const active = await played(revoked)
      revoked.access[field] = false
      expect(revoked.pilot.tick()).toEqual(stop)
      expect((await confirm(revoked, active)).kind).toBe('ignore')
      expect(revoked.saved.length).toBe(0)
    }
  })

  it.each(['socket.lost', 'cancel', 'key'] as const)('ends on %s and holds the line until all legs close', async kind => {
    const run = simulation()
    const call = await played(run)
    expect(await call.send(kind === 'key' ? { kind, digit: '0', receivedAt: run.now() } : { kind })).toEqual(stop)
    expect((await confirm(run, call)).kind).toBe('ignore')
    expect(run.pilot.closed(call.inbound.legId)).toBe(false)
    expect(run.pilot.closed(call.inbound.legId, call.legB, 'other')).toBe(false)
    expect(run.forward('busy').action.kind).toBe('decline')
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    expect(run.forward('busy').action.kind).toBe('greet')
    expect(run.saved.length).toBe(0)
  })

  it.each(['deadline', 'kill', 'socket'] as const)('tears down on %s despite a stalled save and ignores a late success', async reason => {
    let resolve!: (id: string) => void
    const pending = new Promise<string>(done => { resolve = done })
    const run = simulation({ save: () => pending })
    const call = await played(run)
    const result = confirm(run, call)
    if (reason === 'deadline') run.advance(120_000)
    if (reason === 'kill') run.access.enabled = false
    expect(reason === 'socket' ? await call.send({ kind: 'socket.lost' }) : run.pilot.tick()).toEqual(stop)
    expect(run.pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
    run.access.enabled = true
    const next = run.forward('no-answer')
    expect(next.action.kind).toBe('greet')
    resolve('late')
    expect((await result).kind).toBe('ignore')
    expect(next.press('1').kind).toBe('transfer')
  })

  it('never acknowledges a failed write or retries it from a second confirmation', async () => {
    let attempts = 0
    const run = simulation({ save: async () => { attempts++; throw Error('Simulated outage') } })
    const call = await played(run)
    expect(await confirm(run, call)).toEqual(stop)
    expect((await confirm(run, call)).kind).toBe('ignore')
    expect(attempts).toBe(1)
  })
})
