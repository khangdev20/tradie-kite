import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Action, MissedCallPilot } from './session'
import type { VerifiedInbound, VerifiedOutgoing, VerifiedSip } from './webhooks'

// Build a command for inspection only. The target is never supplied by a caller.
// https://developers.telnyx.com/api-reference/call-commands/transfer-call
export function transferPlan(project: string, action: Extract<Action, { kind: 'transfer' }>) {
  if (!/^proj_[a-zA-Z0-9_-]+$/.test(project) || !Number.isInteger(action.seconds) || action.seconds < 5 || action.seconds > 120) {
    throw Error('Invalid SIP destination or time limit')
  }
  return {
    to: 'sip:' + project + '@sip.api.openai.com;transport=tls',
    command_id: randomUUID(),
    sip_transport_protocol: 'TLS',
    media_encryption: 'SRTP',
    timeout_secs: Math.min(15, action.seconds),
    time_limit_secs: action.seconds,
    target_leg_client_state: Buffer.from(action.token).toString('base64'),
    custom_headers: [{ name: 'X-Tradie-Session', value: action.token }],
  } as const
}

// Join signed events in either delivery order. Keep one transient capability,
// never a raw webhook, transcript or telephone number. One adapter per rehearsal.
export class PilotHandoff {
  private original?: VerifiedInbound
  private token?: string
  private outgoingLeg?: VerifiedOutgoing
  private invitation?: VerifiedSip
  private legs?: {
    root: string; a: string; controlA: string; b?: string; controlB?: string
    ai?: string; ended: Set<string>; aiEnded: boolean; awaitingOutgoing: boolean
  }

  constructor(
    private readonly pilot: MissedCallPilot,
    // A refusal targets the incoming attempt, never the line already in use.
    private readonly command: (value: Action, refusedId?: string) => void,
  ) {}

  get targets() {
    const legs = this.legs
    return {
      a: legs && !legs.ended.has(legs.a) ? legs.controlA : undefined,
      b: legs?.b && !legs.ended.has(legs.b) ? legs.controlB : undefined,
      ai: legs && !legs.aiEnded ? legs.ai : undefined,
    }
  }

  // Only a transfer we actually attempted can still need leg B cleanup
  // after A hung up. The expired invitation is never reinstated.
  awaitingTeardown = (sessionId: string) => {
    const legs = this.legs
    return !!legs && legs.root === sessionId && legs.awaitingOutgoing && legs.ended.has(legs.a) && !this.token
  }

  inbound = (event: VerifiedInbound) => {
    const result = this.pilot.start(event)
    if (result.kind === 'greet' || result.kind === 'end') {
      this.original = event
      this.legs = { root: event.sessionId, a: event.legId, controlA: event.controlId,
        ended: new Set(), aiEnded: false, awaitingOutgoing: false }
    }
    this.command(result, result.kind === 'decline' ? event.controlId : undefined)
  }

  gather = (event: { sessionId: string; legId: string; eventId: string; digit: string | null }) => {
    if (this.original?.sessionId !== event.sessionId || this.original.legId !== event.legId) return
    const action = this.pilot.consent(event.legId, event.eventId, event.digit)
    if (action.kind === 'transfer' && this.legs) {
      this.token = action.token
      this.legs.awaitingOutgoing = true
    }
    this.command(action)
  }

  outgoing = (event: VerifiedOutgoing) => {
    const legs = this.legs
    if (!legs?.awaitingOutgoing || event.sessionId !== legs.root) return
    // If timeout raced the signed second leg, close it without reviving SIP.
    const late = !this.token
    if (late || !this.pilot.bindOutgoing(event)) {
      if (!late) this.failTransfer()
      if (this.pilot.bindClosingLeg(event)) {
        this.bindLeg(event)
        this.command({ kind: 'end', stopAI: false })
      }
      return
    }
    this.bindLeg(event)
    this.outgoingLeg = event
    this.match()
  }

  private bindLeg(event: VerifiedOutgoing) {
    const legs = this.legs
    if (!legs) return
    legs.b = event.legId
    legs.controlB = event.controlId
    legs.awaitingOutgoing = false
  }

  sip = (event: VerifiedSip) => {
    if (!this.token || event.token !== this.token || this.invitation) {
      this.command({ kind: 'reject-sip' }, event.callId)
      if (this.token) this.failTransfer()
      return
    }
    this.invitation = event
    this.match()
  }

  private failTransfer() {
    if (this.original) {
      const end = this.pilot.disconnect(this.original.sessionId, 'transfer-failed')
      this.clear()
      this.command(end)
    }
  }

  abort() {
    if (!this.legs) return
    const action = this.pilot.disconnect(this.legs.root, 'hangup')
    this.clear()
    if (action.kind === 'end') this.command(action)
  }

  private match() {
    if (!this.outgoingLeg || !this.invitation) return
    const result = this.pilot.accept(this.outgoingLeg, this.invitation)
    if (result.kind === 'accept-sip' && this.legs) {
      this.legs.ai = this.invitation.callId
      this.invitation = undefined
    }
    this.clear()
    this.command(result)
  }

  hangup = (event: { sessionId: string; legId: string }) => {
    const legs = this.legs
    if (!legs || event.sessionId !== legs.root || (event.legId !== legs.a && event.legId !== legs.b)) return
    legs.ended.add(event.legId)
    const action = this.pilot.disconnect(legs.root, 'hangup')
    if (action.kind === 'end') this.command(action)
    this.clear()
    this.release()
  }

  // A socket close is not end-of-call evidence. In the lab the simulated
  // provider supplies this separate confirmation after telephone teardown.
  confirmAiEnded(callId: string) {
    if (!this.legs || callId !== this.legs.ai) return false
    this.legs.aiEnded = true
    const action = this.pilot.disconnect(this.legs.root, 'hangup')
    if (action.kind === 'end') this.command(action)
    return this.release()
  }

  private release() {
    const legs = this.legs
    if (!legs || legs.awaitingOutgoing || !legs.ended.has(legs.a) ||
        (legs.b && !legs.ended.has(legs.b)) || (legs.ai && !legs.aiEnded)) return false
    if (!this.pilot.closed(legs.a, legs.b, legs.ai)) return false
    this.legs = undefined
    return true
  }

  tick() {
    const action = this.pilot.tick()
    if (action.kind === 'end') {
      this.clear()
      this.command(action)
    }
  }

  private clear() {
    if (this.invitation) this.command({ kind: 'reject-sip' }, this.invitation.callId)
    this.original = this.token = this.outgoingLeg = this.invitation = undefined
  }
}

const id = z.string().min(1).max(128)
const response = z.object({ id, metadata: z.object({ turn: id }) })
const event = z.discriminatedUnion('type', [
  z.object({ type: z.literal('response.created'), event_id: id, response }),
  z.object({ type: z.literal('response.done'), event_id: id, response: response.extend({
    status: z.enum(['completed', 'cancelled', 'incomplete', 'failed']),
    usage: z.unknown(), output: z.array(z.unknown()).max(8),
  }) }),
  z.object({ type: z.literal('output_audio_buffer.started'), event_id: id, response_id: id }),
  z.object({ type: z.literal('output_audio_buffer.stopped'), event_id: id, response_id: id }),
  z.object({ type: z.literal('output_audio_buffer.cleared'), event_id: id, response_id: id }),
  z.object({ type: z.literal('input_audio_buffer.speech_started'), event_id: id }),
  z.object({ type: z.literal('input_audio_buffer.dtmf_event_received'),
    event: z.enum(['0','5']), received_at: z.number().int().positive() }),
])

const proposal = z.object({
  type: z.literal('function_call'), name: z.literal('propose_message'),
  status: z.literal('completed'), arguments: z.string().max(2048),
})

function proposedMessage(output: unknown[]) {
  if (output.length !== 1) return
  const item = proposal.safeParse(output[0])
  if (!item.success) return
  try { return JSON.parse(item.data.arguments) as unknown } catch { return }
}

// Adapt a single authenticated Realtime sideband. Only the controller can
// attest playback. AI output and server buffer events cannot do so.
// https://developers.openai.com/api/reference/resources/realtime/server-events
export class PilotSideband {
  private turn?: string
  private responseId?: string
  private reading = false

  constructor(
    private readonly pilot: MissedCallPilot,
    private readonly callId: string,
    private readonly costMicros: (usage: unknown) => number | null,
  ) {}

  private async track(pending: Promise<Action>) {
    const action = await pending
    if (action.kind === 'collect' || action.kind === 'read-back') {
      this.turn = action.turn
      this.responseId = undefined
      this.reading = action.kind === 'read-back'
    }
    return action
  }

  socket(ready: boolean) {
    return this.track(this.pilot.control({ callId: this.callId, eventId: randomUUID(), kind: ready ? 'socket.ready' : 'socket.lost' }))
  }

  async receive(raw: unknown): Promise<Action> {
    const parsed = event.safeParse(raw)
    const ignore = { kind: 'ignore' } as const
    if (!parsed.success || !this.turn) return ignore
    const data = parsed.data
    const callId = this.callId
    const turn = this.turn
    if (data.type === 'input_audio_buffer.dtmf_event_received') {
      // The SIP event has second precision. A same-second 5 is ambiguous.
      const receivedAt = data.received_at * 1000
      return this.pilot.control({ callId, eventId: 'dtmf-' + data.event + '-' + receivedAt,
        kind: 'key', digit: data.event, receivedAt })
    }
    const envelope = { callId, eventId: data.event_id, turn }
    if (data.type === 'response.created') {
      if (!this.responseId && data.response.metadata.turn === turn) this.responseId = data.response.id
      return ignore
    }
    if (data.type === 'input_audio_buffer.speech_started') {
      return this.reading ? this.track(this.pilot.control({ ...envelope, kind: 'interrupt' })) : ignore
    }
    if (data.type === 'response.done') {
      const result = data.response
      if (result.id !== this.responseId || result.metadata.turn !== turn) return ignore
      return this.track(this.pilot.control({ ...envelope, kind: data.type, status: result.status,
        candidate: this.reading ? undefined : proposedMessage(result.output), costMicros: this.costMicros(result.usage) }))
    }
    if (data.response_id !== this.responseId) return ignore
    return this.track(this.pilot.control({ ...envelope,
      kind: data.type === 'output_audio_buffer.cleared' ? 'interrupt' : data.type }))
  }
}
