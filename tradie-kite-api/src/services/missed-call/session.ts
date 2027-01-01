import { randomBytes, randomUUID } from 'node:crypto'
import { eligibleJob, sameScope, scopeAllowed, type VoiceAccess, type VoiceScope } from './eligibility'
import { readBack, voiceMessage, type ConfirmedMessage, type VoiceMessage } from './message'
import { replyStyle } from './voice-copy'
import type { VerifiedInbound, VerifiedOutgoing, VerifiedSip } from './webhooks'

// One isolated, single-line rehearsal. There is deliberately no network transport,
// route, credential or dependency on the production Voice Agent configuration.
type PilotOptions = {
  access: () => VoiceAccess
  save?: (input: ConfirmedMessage) => Promise<string>
  now: () => number
  business: string
  legASeconds: number
  phoneAttempts: number
  aiMicros: number
}

export const fallback = 'Please call back or text the number you originally dialled. Goodbye.'
export const instructions = [
  replyStyle,
  'For a message, collect the name, callback number, suburb, request and preferred time, one at a time.',
  'Ask for the callback number explicitly. Allow corrections or cancellation.',
  'Do not collect payment or access details, give emergency advice, quote, promise arrival times or book work.',
  'Only propose a message. Never claim it was sent. The caller must confirm after the read-back.',
].join('\n')

export type Action =
  | { kind: 'ignore' | 'decline' | 'reject-sip' }
  | { kind: 'greet'; text: string; seconds: number }
  | { kind: 'transfer'; token: string; seconds: number }
  | { kind: 'accept-sip'; createResponse: false; transcription: null; tracing: null }
  | { kind: 'collect' | 'read-back'; turn: string; text: string; maxTokens: number }
  | { kind: 'end'; stopAI: boolean; fallback?: string; messageId?: string }

type TurnResult = {
  kind: 'response.done'
  turn: string
  status: 'completed' | 'cancelled' | 'failed' | 'incomplete'
  // Trusted total incl. audio, text and history, never a value from the caller.
  costMicros: number | null
  candidate?: unknown
}

export type ControlEvent = { callId: string; eventId: string } & (
  | { kind: 'socket.ready' | 'socket.lost' | 'cancel' }
  | TurnResult
  | { kind: 'output_audio_buffer.started' | 'output_audio_buffer.stopped' | 'interrupt' | 'playback.confirmed'; turn: string }
  | { kind: 'key'; digit: string; receivedAt: number }
)

type Stage = 'greeting' | 'transfer' | 'socket' | 'collect' | 'reading' | 'confirm' | 'saving' | 'closing'
type Call = {
  inbound: VerifiedInbound
  scope: VoiceScope
  jobId: string | null
  endAt: number
  stage: Stage
  repeated: boolean
  token?: string
  tokenUntil?: number
  legB?: string
  callId?: string
  events: Set<string>
  turns: number
  turn?: string
  candidate?: VoiceMessage
  started?: boolean
  completed?: boolean
  drained?: boolean
  heardAt?: number
}

const ignore = { kind: 'ignore' } as const
// Simulation units only. An unknown charge halts the pilot. No automatic top-up.
const turnReserve = 100_000
const maxTurns = 8
const seconds = 1000

export class MissedCallPilot {
  private current?: Call
  private readonly roots = new Set<string>()
  private readonly sipCalls = new Set<string>()
  private readonly binding: VoiceScope
  private remaining: number

  constructor(private readonly options: PilotOptions) {
    this.binding = { ...options.access().scope }
    this.remaining = Number.isSafeInteger(options.aiMicros) ? Math.min(1_000_000, options.aiMicros) : 0
  }

  private authorised(call: Call, now: number, requireWork: boolean) {
    const access = this.options.access()
    return now < call.endAt && sameScope(call.scope, access.scope) && scopeAllowed(access, now) &&
      (!requireWork || (!!call.jobId && eligibleJob(access, now) === call.jobId))
  }

  private greet(call: Call): Action {
    const text = 'Hi, thanks for calling ' + this.options.business + '. Press 1 to chat with our AI assistant. ' +
      'Your voice may be processed overseas. You can check the summary before you send it to the tradie. ' +
      'Press 2 to hear this again, or 0 to decline.'
    return { kind: 'greet', text, seconds: Math.ceil((call.endAt - this.options.now()) / seconds) }
  }

  start(inbound: VerifiedInbound): Action {
    const now = this.options.now()
    const { phoneAttempts, legASeconds } = this.options
    if (this.roots.has(inbound.sessionId)) return ignore
    if (!Number.isSafeInteger(phoneAttempts) || this.roots.size >= Math.min(5, phoneAttempts) ||
        !Number.isSafeInteger(legASeconds) || legASeconds < 1 || !Number.isSafeInteger(now + legASeconds * seconds)) {
      return { kind: 'decline' }
    }
    // Every verified forward consumes an attempt, including a busy pilot or a refusal.
    this.roots.add(inbound.sessionId)
    const access = this.options.access()
    if (this.current || !sameScope(this.binding, access.scope) || !scopeAllowed(access, now)) return { kind: 'decline' }
    const call: Call = {
      inbound: { ...inbound }, scope: { ...this.binding }, jobId: eligibleJob(access, now),
      stage: 'greeting', repeated: false, endAt: Math.min(now + legASeconds * seconds, access.windowEnd),
      events: new Set(), turns: 0,
    }
    this.current = call
    if (!call.jobId || this.remaining < turnReserve) return this.end(call, true)
    return this.greet(call)
  }

  // Only a keypad event on the original leg can grant permission to start SIP.
  consent(legId: string, eventId: string, digit: string | null): Action {
    const call = this.current
    if (!call || call.inbound.legId !== legId || call.stage !== 'greeting' || !eventId || call.events.has(eventId)) return ignore
    call.events.add(eventId)
    const now = this.options.now()
    if (!this.authorised(call, now, true) || digit === '0') return this.end(call, true)
    if (digit !== '1') {
      if (call.repeated) return this.end(call, true)
      call.repeated = true
      return this.greet(call)
    }
    if (call.endAt - now < 5 * seconds) return this.end(call, false)
    call.stage = 'transfer'
    call.token = randomBytes(24).toString('base64url')
    call.tokenUntil = now + 20 * seconds
    call.endAt = Math.min(call.endAt, now + 120 * seconds)
    return { kind: 'transfer', token: call.token, seconds: Math.floor((call.endAt - now) / seconds) }
  }

  // The provider adapter must independently correlate the outgoing leg, then
  // present the signed Realtime event. Neither the caller nor SIP From is trusted.
  bindOutgoing(outgoing: VerifiedOutgoing): boolean {
    const call = this.current
    if (!call || call.stage !== 'transfer' || call.inbound.sessionId !== outgoing.sessionId ||
        outgoing.legId === call.inbound.legId || outgoing.controlId === call.inbound.controlId ||
        (call.legB && call.legB !== outgoing.legId) || !call.token || outgoing.token !== call.token) return false
    call.legB = outgoing.legId
    return true
  }

  // A verified leg on this same root may arrive after a failed handoff. Its
  // only remaining purpose is teardown. It cannot authorise a SIP admission.
  bindClosingLeg(outgoing: VerifiedOutgoing): boolean {
    const call = this.current
    if (!call || call.stage !== 'closing' || call.legB || call.callId ||
        call.inbound.sessionId !== outgoing.sessionId || call.inbound.legId === outgoing.legId ||
        call.inbound.controlId === outgoing.controlId) return false
    call.legB = outgoing.legId
    return true
  }

  accept(outgoing: VerifiedOutgoing, incoming: VerifiedSip): Action {
    const call = this.current
    if (this.sipCalls.has(incoming.callId)) return ignore
    if (!call || !this.bindOutgoing(outgoing)) return { kind: 'reject-sip' }
    if (incoming.token !== call.token) {
      call.token = undefined
      call.tokenUntil = undefined
      return { kind: 'reject-sip' }
    }
    const now = this.options.now()
    call.token = undefined
    if (!call.tokenUntil || now >= call.tokenUntil || !this.authorised(call, now, true)) return this.end(call, true)
    this.sipCalls.add(incoming.callId)
    call.callId = incoming.callId
    call.stage = 'socket'
    return { kind: 'accept-sip', createResponse: false, transcription: null, tracing: null }
  }

  private respond(call: Call, candidate?: VoiceMessage): Action {
    if (call.turns >= maxTurns || this.remaining < turnReserve) return this.end(call, false)
    this.remaining -= turnReserve
    call.turns++
    call.candidate = candidate
    call.heardAt = undefined
    call.turn = randomUUID()
    call.completed = call.started = call.drained = false
    call.stage = candidate ? 'reading' : 'collect'
    return {
      kind: candidate ? 'read-back' : 'collect', turn: call.turn, maxTokens: 384,
      text: candidate ? readBack(candidate) : instructions,
    }
  }

  // A turn may have been revoked or interrupted while the sideband yielded.
  pendingResponse(callId: string, turn: string) {
    const call = this.current
    return call?.callId === callId && call.turn === turn && !call.completed &&
      (call.stage === 'collect' || call.stage === 'reading')
  }

  private result(call: Call, event: TurnResult): Action {
    if (call.completed) return ignore
    call.completed = true
    const cost = event.costMicros
    if (cost === null || !Number.isSafeInteger(cost) || cost < 0 || cost > turnReserve) {
      this.remaining = 0
      return this.end(call, false)
    }
    this.remaining += turnReserve - cost
    if (event.status !== 'completed') return this.end(call, false)
    if (call.stage === 'reading') return ignore
    const candidate = voiceMessage.safeParse(event.candidate)
    return this.respond(call, candidate.success ? candidate.data : undefined)
  }

  async control(event: ControlEvent): Promise<Action> {
    const call = this.current
    if (!call?.callId || call.callId !== event.callId || call.stage === 'closing' ||
        !event.eventId || call.events.has(event.eventId)) return ignore
    const now = this.options.now()
    if (!this.authorised(call, now, false) || call.events.size >= 256) return this.end(call, false)
    if (call.stage === 'saving' && event.kind !== 'socket.lost') return ignore
    call.events.add(event.eventId)
    switch (event.kind) {
      case 'cancel':
      case 'socket.lost':
        return this.end(call, false)
      case 'socket.ready':
        return call.stage === 'socket' ? this.respond(call) : ignore
      case 'key':
        if (event.digit === '0') return this.end(call, false)
        if (event.digit !== '5' || call.stage !== 'confirm' || !call.candidate ||
            !Number.isSafeInteger(event.receivedAt) || call.heardAt === undefined || event.receivedAt <= call.heardAt || event.receivedAt > now) return ignore
        // Reserve before yielding. Duplicate keys cannot race another write.
        call.stage = 'saving'
        try {
          const save = this.options.save ?? (await import('./inbox.js')).saveConfirmedMessage
          const messageId = await save({
            scope: { ...call.scope }, providerCallId: call.inbound.sessionId, confirmedAt: now, message: call.candidate,
          })
          if (this.current !== call || call.stage !== 'saving') return ignore
          return this.end(call, false, this.authorised(call, this.options.now(), false) ? messageId : undefined)
        } catch {
          return this.current === call && call.stage === 'saving' ? this.end(call, false) : ignore
        }
      default:
        if (!call.turn || event.turn !== call.turn) return ignore
        if (event.kind === 'interrupt') {
          // Discard the proposal immediately. Without final usage we cannot start another turn.
          return call.completed ? this.respond(call) : this.end(call, false)
        }
        if (event.kind === 'response.done') return this.result(call, event)
        if (call.stage !== 'reading') return ignore
        if (event.kind === 'output_audio_buffer.started' && !call.completed) call.started = true
        if (event.kind === 'output_audio_buffer.stopped' && call.started && call.completed) call.drained = true
        // A drained server buffer alone cannot prove playback on the telephone.
        // Only the simulation supplies this independent witness.
        if (event.kind === 'playback.confirmed' && call.drained) {
          call.stage = 'confirm'
          call.heardAt = now
        }
        return ignore
    }
  }

  // Driven by the independent Core clock in the rehearsal, even when no events arrive.
  tick(): Action {
    const call = this.current
    if (!call || call.stage === 'closing') return ignore
    const now = this.options.now()
    if (!this.authorised(call, now, !call.callId) || (call.stage === 'transfer' && now >= (call.tokenUntil ?? 0))) {
      return this.end(call, !call.callId)
    }
    return ignore
  }

  disconnect(root: string, reason: 'hangup' | 'transfer-failed'): Action {
    const call = this.current
    if (!call || call.inbound.sessionId !== root || call.stage === 'closing') return ignore
    return this.end(call, reason === 'transfer-failed' && call.stage === 'transfer')
  }

  private end(call: Call, canPlay: boolean, messageId?: string): Action {
    // An incomplete turn has no settled usage. Do not risk a second charge.
    if (call.turn && !call.completed) this.remaining = 0
    call.candidate = undefined
    call.token = undefined
    call.stage = 'closing'
    return { kind: 'end', stopAI: !!call.callId,
      ...(canPlay && this.options.now() < call.endAt ? { fallback } : {}),
      ...(messageId ? { messageId } : {}) }
  }

  // A dropped control socket is not proof of hangup. Keep the line locked
  // until the simulator acknowledges teardown of every linked leg.
  closed(legA: string, legB?: string, callId?: string) {
    const call = this.current
    if (call?.stage !== 'closing' || legA !== call.inbound.legId || call.legB !== legB || call.callId !== callId) return false
    this.current = undefined
    return true
  }
}
