import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { fallback } from '../../src/services/missed-call/session'
import { simulation, sampleMessage } from '../fixtures/missed-call-flow'

// One pilot, one line, one ledger. A human answer generates no forwarded event.
// No production credentials, telephony, database or billable API required.
describe.sequential('ADR-0152 | five simulated forwards on one pilot line', () => {
  const run = simulation()
  const { pilot, access, saved, forward } = run

  it('1 | off job: fallback only, no AI', () => {
    access.jobs[0].status = 'ARRIVED'
    const call = forward('no-answer')
    expect(call.action).toEqual({ kind: 'end', stopAI: false, fallback })
    expect(call.press('1').kind).toBe('ignore')
    expect(saved).toHaveLength(0)
    expect(pilot.closed(call.inbound.legId)).toBe(true)
  })

  it('2 | repeat then decline: no transfer, no message', () => {
    access.jobs[0].status = 'IN_PROGRESS'
    const call = forward('busy')
    expect(call.action).toMatchObject({ kind: 'greet', text: expect.stringMatching(/Example Plumbing.*AI.*overseas/) })
    expect(call.press('2')).toEqual(call.action)
    expect(call.press('0')).toEqual({ kind: 'end', stopAI: false, fallback })
    expect(saved).toHaveLength(0)
    expect(pilot.closed(call.inbound.legId)).toBe(true)
  })

  it('3 | busy: signed handoff, playback, concurrent 5s save once', async () => {
    const call = forward('busy')
    const turn = await call.begin()
    const read = await call.propose(turn)
    expect(saved).toHaveLength(0)
    await call.play(read)
    run.advance(1000)
    const key = () => call.send({ kind: 'key', digit: '5', receivedAt: run.now() })
    const results = await Promise.all([key(), key()])
    expect(results).toEqual([{ kind: 'end', stopAI: true, messageId: expect.any(String) }, { kind: 'ignore' }])
    expect(saved).toHaveLength(1)
    expect(saved[0].providerCallId).toBe(call.inbound.sessionId)
    expect(pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
  })

  it('4 | no answer: early 5 ignored, corrected callback only', async () => {
    const call = forward('no-answer')
    const first = await call.propose(await call.begin())
    const early = { kind: 'key', digit: '5', receivedAt: run.now() } as const
    expect((await call.send(early, 'early')).kind).toBe('ignore')
    await call.play(first)
    const correction = await call.send({ kind: 'interrupt', turn: first })
    if (correction.kind !== 'collect') throw Error('Expected a fresh turn')
    const updated = await call.propose(correction.turn, { ...sampleMessage, callback: '0491 570 007' })
    await call.play(first) // Out-of-order completion of the former version cannot re-arm submission.
    run.advance(1000)
    expect((await call.send({ ...early, receivedAt: run.now() })).kind).toBe('ignore')
    await call.play(updated)
    run.advance(1000)
    expect((await call.send(early)).kind).toBe('ignore')
    expect((await call.send({ ...early, receivedAt: run.now() }, 'early')).kind).toBe('ignore')
    expect(saved).toHaveLength(1)
    expect(await call.send({ ...early, receivedAt: run.now() })).toMatchObject({ kind: 'end', messageId: expect.any(String) })
    expect(saved).toHaveLength(2)
    expect(saved[1].message.callback === '+61491570007').toBe(true)
    expect(pilot.closed(call.inbound.legId, call.legB, call.callId)).toBe(true)
  })

  it('5 | wrong SIP token: reject, end both legs, no sixth attempt', () => {
    const call = forward('busy')
    const transfer = call.press('1')
    if (transfer.kind !== 'transfer') throw Error('Missing transfer')
    expect(call.connect(randomBytes(24).toString('base64url'), transfer.token).kind).toBe('reject-sip')
    expect(pilot.disconnect(call.inbound.sessionId, 'transfer-failed')).toEqual({ kind: 'end', stopAI: false, fallback })
    expect(pilot.closed(call.inbound.legId)).toBe(false)
    expect(pilot.closed(call.inbound.legId, call.legB)).toBe(true)
    expect(saved).toHaveLength(2)
    expect(forward('busy').action.kind).toBe('decline')
  })
})
