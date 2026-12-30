import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createPilotController, type AiCommand, type PhoneCommand } from '../../src/services/missed-call/controller'
import { simulation } from '../fixtures/missed-call-flow'

function lab(ack: (command: PhoneCommand | AiCommand) => boolean = () => true) {
  const run = simulation()
  const { provider } = run
  const phone: PhoneCommand[] = []
  const ai: AiCommand[] = []
  const controller = createPilotController(run.pilot, {
    mode: 'simulation',
    telnyx(command) { phone.push(command); return ack(command) },
    openai(command) { ai.push(command); return ack(command) },
    costMicros: () => 1000,
  })!
  const inbound = () => provider.initiated(randomUUID(), 'busy')!
  const a = inbound()
  const digit = (value: string) => ({ ...a, eventId: randomUUID(), digit: value })
  function transfer() {
    controller.inbound(a)
    const consent = digit('1')
    controller.gather(consent)
    controller.gather(consent)
    const request = phone.find(c => c.kind === 'transfer')
    if (!request || request.kind !== 'transfer') throw Error('Expected a simulated transfer')
    expect(request.plan.command_id).toBe(request.id)
    const token = request.plan.custom_headers[0].value
    return { token, invite: provider.incoming(randomUUID(), token)! }
  }
  function connect() {
    const { token, invite } = transfer()
    const b = provider.outgoing(a.sessionId, token)!
    controller.outgoing(b)
    controller.sip(invite)
    return { b, id: invite.callId }
  }
  return { ...run, a, inbound, digit, transfer, connect, controller, phone, ai }
}

describe('Offline call controller · ADR-0152', () => {
  it('has no default device, no live mode and no link to the webhook verification flag', () => {
    const { pilot } = simulation()
    vi.stubEnv('VOICE_VERIFY_WEBHOOKS', '1')
    try {
      expect(createPilotController(pilot)).toBeUndefined()
      expect(createPilotController(pilot, { mode: 'off' })).toBeUndefined()
      // @ts-expect-error There is no live mode, even for a misconfigured caller.
      expect(createPilotController(pilot, { mode: 'live' })).toBeUndefined()
    } finally { vi.unstubAllEnvs() }
  })

  it('answers once, permits one requested replay and respects refusal without opening SIP', () => {
    const { controller, a, digit, phone, ai } = lab()
    controller.inbound(a)
    controller.inbound(a)
    const replay = digit('2')
    controller.gather(replay)
    controller.gather(replay)
    controller.gather(digit('0'))
    controller.gather(digit('1'))
    expect(phone.map(c => c.kind)).toEqual(['answer', 'gather', 'gather', 'fallback', 'hangup'])
    expect(new Set(phone.map(c => c.id)).size).toBe(phone.length)
    expect(phone.every(c => c.target === a.controlId)).toBe(true)
    expect(ai).toEqual([])
  })

  it('uses only the fixed callback prompt outside a job and declines concurrent attempts on their own leg', () => {
    const { controller, a, inbound, access, phone, ai } = lab()
    access.jobs = []
    controller.inbound(a)
    const other = inbound()
    controller.inbound(other)
    expect(phone.map(c => c.kind)).toEqual(['answer', 'fallback', 'hangup', 'decline'])
    expect(phone.at(-1)?.target).toBe(other.controlId)
    expect(ai).toEqual([])
  })

  it('rejects an expired invitation, closes a late outbound leg and never admits stale SIP', () => {
    const { controller, a, advance, transfer, provider, ai, phone } = lab()
    const { token, invite } = transfer()
    controller.sip(invite)
    advance(20_000)
    controller.tick()
    const b = provider.outgoing(a.sessionId, token)!
    controller.outgoing(b)
    controller.sip(invite)
    expect(ai.map(c => [c.kind, c.target])).toEqual([['reject-sip', invite.callId]])
    expect(phone.filter(c => c.kind === 'hangup').map(c => c.target)).toEqual([a.controlId, b.controlId])
    expect(phone.filter(c => c.kind === 'transfer')).toHaveLength(1)
  })

  it('tears down a signed leg with mismatched correlation instead of accepting the pending invitation', () => {
    const { controller, a, provider, ai, phone, transfer } = lab()
    const { invite } = transfer()
    controller.sip(invite)
    const b = provider.outgoing(a.sessionId, randomUUID())!
    controller.outgoing(b)
    expect(ai.map(c => c.kind)).toEqual(['reject-sip'])
    expect(phone.filter(c => c.kind === 'hangup').map(c => c.target).sort()).toEqual([a.controlId, b.controlId].sort())
  })

  it('stops at the independent leg B deadline even without socket events', async () => {
    const { controller, a, connect, advance, ai, phone } = lab()
    const { b, id } = connect()
    advance(120_000)
    controller.tick()
    controller.tick()
    expect(await controller.socket(id, true)).toEqual({ kind: 'ignore' })
    expect(ai.map(c => c.kind)).toEqual(['accept-sip', 'stop', 'hangup'])
    expect(phone.filter(c => c.kind === 'hangup').map(c => c.target)).toEqual([b.controlId, a.controlId])
  })

  it('keeps the line locked on socket loss until all three end confirmations arrive', async () => {
    const { controller, a, connect, inbound, ai, phone, saved } = lab()
    const { b, id } = connect()
    await controller.socket(randomUUID(), true)
    expect(ai.map(c => c.kind)).toEqual(['accept-sip'])
    await controller.socket(id, true)
    await controller.socket(id, false)
    expect(ai.map(c => c.kind)).toEqual(['accept-sip', 'collect', 'stop', 'hangup'])
    expect(controller.confirmAiEnded(randomUUID())).toBe(false)
    controller.hangup(a)
    expect(controller.confirmAiEnded(id)).toBe(false)
    controller.inbound(inbound())
    expect(phone.at(-1)?.kind).toBe('decline')
    controller.hangup(b)
    const next = inbound()
    controller.inbound(next)
    // The line is free but the interrupted turn has no settled usage. No more AI.
    expect(phone.filter(c => c.target === next.controlId).map(c => c.kind))
      .toEqual(['answer', 'fallback', 'hangup'])
    expect(saved).toEqual([])
  })

  it('does not wait for an already ended leg or hang it up a second time', () => {
    const { controller, a, connect, inbound, phone, ai } = lab()
    const { b, id } = connect()
    controller.hangup(b)
    controller.hangup(b)
    expect(phone.filter(c => c.kind === 'hangup').map(c => c.target)).toEqual([a.controlId])
    expect(ai.map(c => c.kind)).toEqual(['accept-sip', 'stop', 'hangup'])
    controller.hangup(a)
    expect(controller.confirmAiEnded(id)).toBe(true)
    controller.inbound(inbound())
    expect(phone.at(-1)?.kind).toBe('gather')
  })

  it('holds admission on an uncertain transfer even after the original leg ends', () => {
    const { controller, a, inbound, phone, transfer, advance } = lab()
    transfer()
    advance(20_000)
    controller.tick()
    controller.hangup(a)
    controller.inbound(inbound())
    expect(phone.at(-1)?.kind).toBe('decline')
  })

  it('uses a verified leg B delivered after hangup A only for cleanup, then unlocks', () => {
    const { controller, a, inbound, phone, ai, provider, transfer } = lab()
    const { token, invite } = transfer()
    const receive = ({ raw, headers }: ReturnType<typeof provider.request>) =>
      provider.webhooks.receiveTelnyx(raw, headers, () => undefined, controller.awaitingTeardown)
    function confirm(legId: string) {
      const event = receive(provider.hangup(a.sessionId, legId))
      if (!event || !('kind' in event)) throw Error('Expected hangup confirmation')
      controller.hangup(event)
    }
    controller.sip(invite)
    const leg = randomUUID()
    const signed = provider.transfer(a.sessionId, token, leg)
    confirm(a.legId)
    expect(controller.awaitingTeardown(a.sessionId)).toBe(true)
    expect(controller.awaitingTeardown(randomUUID())).toBe(false)
    expect(receive(provider.gather(a.sessionId, a.legId, '1'))).toBeNull()
    expect(receive({ ...signed, headers: {} })).toBeNull()
    const b = receive(signed)
    if (!b || !('token' in b)) throw Error('Expected a verified outgoing leg')
    controller.outgoing(b)
    expect(receive(signed)).toBeNull()
    expect(ai.map(c => c.kind)).toEqual(['reject-sip'])
    expect(phone.filter(c => c.kind === 'hangup').map(c => c.target)).toEqual([b.controlId])
    confirm(leg)
    controller.inbound(inbound())
    expect(phone.at(-1)?.kind).toBe('gather')
  })

  it('cannot start speech if the socket is lost before the ready handler resumes', async () => {
    const { controller, connect, ai, phone } = lab()
    const { id } = connect()
    const [ready] = await Promise.all([controller.socket(id, true), controller.socket(id, false)])
    expect(ready.kind).toBe('ignore')
    expect(ai.map(c => c.kind)).toEqual(['accept-sip', 'stop', 'hangup'])
    expect(phone.filter(c => c.kind === 'hangup')).toHaveLength(2)
  })

  it('attempts all hangups after an adapter error and retries only unacknowledged hangups once with the same id', async () => {
    const { controller, a, connect, ai, phone } = lab(command => {
      if (command.kind === 'stop') throw Error('simulated failure')
      return command.kind !== 'hangup'
    })
    const { b, id } = connect()
    await controller.socket(id, false)
    controller.hangup(a)
    controller.tick()
    controller.tick()
    const hangups = [...ai, ...phone].filter(c => c.kind === 'hangup')
    expect(hangups.map(c => c.target)).toEqual([id, id, b.controlId, a.controlId, b.controlId])
    expect(new Set(hangups.map(c => c.id)).size).toBe(3)
    expect(controller.confirmAiEnded(id)).toBe(false)
    controller.hangup(b)
  })

  it.each(['answer', 'gather', 'transfer'] as const)('fails closed on a failed %s without repeating it', kind => {
    const { controller, a, phone, ai, digit } = lab(command => command.kind !== kind)
    controller.inbound(a)
    controller.gather(digit('1'))
    controller.tick()
    expect(phone.filter(c => c.kind === kind)).toHaveLength(1)
    expect(phone.at(-1)).toMatchObject({ target: a.controlId, kind: 'hangup' })
    expect(ai).toEqual([])
  })

  it('aborts on failed AI delivery and ignores late socket events', async () => {
    const { controller, connect, ai, phone, saved } = lab(command => command.kind !== 'collect')
    const { id } = connect()
    expect(await controller.socket(id, true)).toEqual({ kind: 'ignore' })
    await controller.socket(id, true)
    expect(ai.map(c => c.kind)).toEqual(['accept-sip', 'collect', 'stop', 'hangup'])
    expect(phone.filter(c => c.kind === 'hangup')).toHaveLength(2)
    expect(saved).toEqual([])
  })
})
