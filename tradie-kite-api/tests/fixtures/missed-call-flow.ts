import { randomUUID } from 'node:crypto'
import type { ConfirmedMessage, VoiceMessage } from '../../src/services/missed-call/message'
import { MissedCallPilot, type ControlEvent } from '../../src/services/missed-call/session'
import type { VerifiedInbound } from '../../src/services/missed-call/webhooks'
import { pilotEvents } from './missed-call-events'
import { voiceAccess } from './missed-call-scope'

export const sampleMessage: VoiceMessage = {
  name: 'Taylor Example', callback: '+61491570006', suburb: 'Test Hill',
  request: 'A leaking kitchen tap', preferredTime: 'Friday afternoon',
}

type Options = ConstructorParameters<typeof MissedCallPilot>[0]
type WithoutEnvelope<T> = T extends unknown ? Omit<T, 'callId' | 'eventId'> : never

export function simulation(options: Partial<Omit<Options, 'now'>> = {}, start = Date.now()) {
  const access = voiceAccess(start)
  const saved: ConfirmedMessage[] = []
  const provider = pilotEvents()
  let clock = start
  const now = () => clock
  const pilot = new MissedCallPilot({
    business: 'Example Plumbing', access: () => access, now, legASeconds: 150, phoneAttempts: 5, aiMicros: 1_000_000,
    save: async input => { saved.push(input); return randomUUID() },
    ...options,
  })

  function forward(reason: VerifiedInbound['reason'], root: string = randomUUID()) {
    const inbound = provider.initiated(root, reason)
    if (!inbound) throw Error('Signed inbound fixture rejected')
    const action = pilot.start(inbound)
    const legB = randomUUID()
    const callId = randomUUID()
    const press = (digit: string | null, event: string = randomUUID()) => pilot.consent(inbound.legId, event, digit)
    const connect = (token: string, outgoingToken = token) => {
      const outgoing = provider.outgoing(root, outgoingToken, legB)
      const event = provider.incoming(callId, token)
      if (!event || !outgoing) throw Error('Signed incoming fixture rejected')
      return pilot.accept(outgoing, event)
    }
    const send = (event: WithoutEnvelope<ControlEvent>, id: string = randomUUID()) =>
      pilot.control({ ...event, callId, eventId: id })
    async function begin() {
      const transfer = press('1')
      if (transfer.kind !== 'transfer' || connect(transfer.token).kind !== 'accept-sip') throw Error('No admission')
      const collect = await send({ kind: 'socket.ready' })
      if (collect.kind !== 'collect') throw Error('No collection')
      return collect.turn
    }
    async function propose(turn: string, candidate: unknown = sampleMessage) {
      const result = await send({ kind: 'response.done', turn, status: 'completed', candidate, costMicros: 13000 })
      if (result.kind !== 'read-back') throw Error('Candidate rejected')
      return result.turn
    }
    async function play(turn: string) {
      await send({ kind: 'output_audio_buffer.started', turn })
      await send({ kind: 'response.done', turn, status: 'completed', costMicros: 19000 })
      await send({ kind: 'output_audio_buffer.stopped', turn })
      await send({ kind: 'playback.confirmed', turn })
    }
    return { action, inbound, legB, callId, press, connect, send, begin, propose, play }
  }
  return { pilot, access, saved, provider, forward, now, advance: (ms: number) => { clock += ms } }
}

// Exercise the complete signed path with a real test database sink. No sockets,
// carrier account, SIP credentials, microphone or calls to external services.
export async function simulateConfirmedCall(input: ConfirmedMessage, save: Options['save'],
  reason: VerifiedInbound['reason'] = 'busy') {
  const start = input.confirmedAt - 1000
  const access = voiceAccess(start, input.scope)
  const run = simulation({ access: () => access, save }, start)
  const call = run.forward(reason, input.providerCallId)
  const turn = await call.begin()
  const read = await call.propose(turn, input.message)
  await call.play(read)
  run.advance(1000)
  const result = await call.send({ kind: 'key', digit: '5', receivedAt: run.now() })
  if (result.kind !== 'end' || !result.messageId) throw Error('Message was not saved')
  if (!run.pilot.closed(call.inbound.legId, call.legB, call.callId)) throw Error('Missing teardown confirmation')
  return result.messageId
}
