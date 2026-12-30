import { randomUUID } from 'node:crypto'
import type { Action, MissedCallPilot } from './session'
import { PilotHandoff, PilotSideband, transferPlan } from './transport'

type Address = { id: string; target: string }
export type PhoneCommand = Address & (
  | { kind: 'answer' | 'decline' | 'hangup' }
  | { kind: 'gather'; text: string; seconds: number }
  | { kind: 'fallback'; text: string }
  | { kind: 'transfer'; plan: ReturnType<typeof transferPlan> }
)
export type AiCommand = Address & (
  | { kind: 'accept-sip'; settings: Extract<Action, { kind: 'accept-sip' }> }
  | { kind: 'reject-sip' | 'stop' | 'hangup' }
  | Extract<Action, { kind: 'collect' | 'read-back' }>
)

// Synchronous lab devices only. No live mode, provider clients, environment
// switches or default side effects. Success means the device handled the
// command, never that a leg ended or a read-back was heard.
type Devices = {
  mode: 'simulation'
  telnyx: (command: PhoneCommand) => boolean
  openai: (command: AiCommand) => boolean
  costMicros: (usage: unknown) => number | null
}

const ignored = { kind: 'ignore' } as const

export function createPilotController(pilot: MissedCallPilot, devices?: Devices | { mode: 'off' }) {
  if (devices?.mode !== 'simulation') return undefined
  const { telnyx, openai, costMicros } = devices
  const handoff = new PilotHandoff(pilot, execute)
  const answered = new Set<string>()
  const rejected = new Set<string>()
  const hangupRequested = new Set<string>()
  const retry = new Map<string, () => void>()
  let sideband: { id: string; socket: PilotSideband } | undefined

  function send<T>(device: (command: T) => boolean, command: T): boolean {
    try { return device(command) === true } catch { return false }
  }

  function answer(target: string) {
    if (answered.has(target)) return true
    if (!send<PhoneCommand>(telnyx, { kind: 'answer', id: randomUUID(), target })) return false
    answered.add(target)
    return true
  }

  // A failure on one device must not prevent either other hangup. Retry only
  // an unacknowledged hangup, once, with the original id and a still-open leg.
  function hangup(leg: 'a' | 'b' | 'ai', target?: string) {
    if (!target) return
    const key = leg + ':' + target
    if (hangupRequested.has(key)) return
    hangupRequested.add(key)
    const command = { kind: 'hangup', target, id: randomUUID() } as const
    const dispatch = () => leg === 'ai' ? send(openai, command) : send(telnyx, command)
    if (!dispatch()) retry.set(key, () => {
      if (handoff.targets[leg] === target) dispatch()
    })
  }

  function execute(action: Action, refusedId?: string) {
    const { a, b, ai } = handoff.targets
    switch (action.kind) {
      case 'ignore': return
      case 'decline':
      case 'reject-sip': {
        if (!refusedId) return
        const key = action.kind + ':' + refusedId
        if (rejected.has(key)) return
        rejected.add(key)
        const address = { id: randomUUID(), target: refusedId }
        if (action.kind === 'decline') send(telnyx, { ...address, kind: 'decline' })
        else send(openai, { ...address, kind: 'reject-sip' })
        return
      }
      case 'greet':
        if (a && answer(a) && send(telnyx, {
          id: randomUUID(), target: a, kind: 'gather', text: action.text, seconds: action.seconds,
        })) return
        break
      case 'transfer': {
        const plan = transferPlan('proj_pilot', action)
        if (a && send(telnyx, { id: plan.command_id, target: a, kind: 'transfer', plan })) return
        break
      }
      case 'accept-sip':
        if (ai && send(openai, { id: randomUUID(), target: ai, kind: 'accept-sip', settings: action })) {
          sideband = { id: ai, socket: new PilotSideband(pilot, ai, costMicros) }
          return
        }
        break
      case 'collect':
      case 'read-back':
        if (ai && send(openai, { ...action, id: action.turn, target: ai })) return
        break
      case 'end':
        sideband = undefined
        if (ai && action.stopAI) send(openai, { id: randomUUID(), target: ai, kind: 'stop' })
        hangup('ai', ai)
        hangup('b', b)
        if (a && action.fallback && answer(a)) {
          send(telnyx, { id: randomUUID(), target: a, kind: 'fallback', text: action.fallback })
        }
        hangup('a', a)
        return
    }
    // Do not retry speech, transfers or admissions with uncertain outcomes.
    handoff.abort()
  }

  async function control(callId: string, request: (socket: PilotSideband) => Promise<Action>) {
    const active = sideband
    if (!active || active.id !== callId) return ignored
    try {
      const action = await request(active.socket)
      handoff.tick()
      if (active !== sideband) return ignored
      if ((action.kind === 'collect' || action.kind === 'read-back') &&
          !pilot.pendingResponse(callId, action.turn)) return ignored
      execute(action)
      return active === sideband || action.kind === 'end' ? action : ignored
    } catch {
      if (active === sideband) handoff.abort()
      return ignored
    }
  }

  return {
    inbound: handoff.inbound, gather: handoff.gather, outgoing: handoff.outgoing,
    sip: handoff.sip, hangup: handoff.hangup, awaitingTeardown: handoff.awaitingTeardown,
    tick() {
      for (const [key, dispatch] of retry) {
        retry.delete(key)
        dispatch()
      }
      handoff.tick()
    },
    socket: (callId: string, ready: boolean) => control(callId, socket => socket.socket(ready)),
    receive: (callId: string, raw: unknown) => control(callId, socket => socket.receive(raw)),
    // Independent simulator witnesses, never exposed through the socket parser.
    playbackConfirmed: (callId: string, turn: string) => control(callId, () =>
      pilot.control({ kind: 'playback.confirmed', callId, turn, eventId: randomUUID() })),
    confirmAiEnded: (callId: string) => handoff.confirmAiEnded(callId),
  }
}
