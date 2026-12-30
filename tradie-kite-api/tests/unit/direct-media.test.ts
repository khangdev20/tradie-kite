import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WebSocket } from 'ws'
import { bridgeMedia } from '../../src/services/missed-call/direct-media'

// No network, real credentials, microphones or customer data.
const open = vi.hoisted(() => vi.fn())
vi.mock('ws', () => ({ WebSocket: class {
  static OPEN = 1
  constructor(url: string, options: object) { return open(url, options) }
} }))

class Peer extends EventEmitter {
  readyState = 1
  bufferedAmount = 0
  sent: string[] = []
  send(frame: string) { this.sent.push(frame) }
  frames() { return this.sent.map(frame => JSON.parse(frame)) }
  receive(event: object) { this.emit('message', Buffer.from(JSON.stringify(event)), false) }
  close = vi.fn()
  terminate = vi.fn()
}

const config = {
  controlId: 'leg', sessionId: 'session', state: 'c3ludGhldGlj',
  apiKey: 'sk-proj-synthetic-no-credential', projectId: 'proj_synthetic',
}
const model = 'gpt-realtime-2.1-mini'
const stream_id = 'stream'
const start = {
  call_control_id: 'leg', call_session_id: 'session', client_state: config.state,
  media_format: { encoding: 'PCMU', sample_rate: 8000, channels: 1 },
}
const payload = Buffer.alloc(160, 0xff).toString('base64')
const media = { event: 'media', stream_id, media: { track: 'inbound', payload, chunk: '1' } }
const usage = { input_tokens: 30, output_tokens: 9, total_tokens: 39 }
const delta = {
  type: 'response.output_audio.delta', response_id: 'first', item_id: 'voice', content_index: 0, delta: payload,
}

function lab() {
  const phone = new Peer()
  const ai = new Peer()
  const stop = vi.fn()
  open.mockReturnValue(ai)
  bridgeMedia(phone as unknown as WebSocket, config, stop)
  const begin = () => phone.receive({ event: 'start', stream_id, start })
  function ready(overrides = {}) {
    begin()
    ai.receive({ type: 'session.created', session: { tracing: null } })
    ai.receive({ type: 'session.updated', session: { model, ...ai.frames()[0].session, ...overrides } })
  }
  function speaking() {
    ready()
    ai.receive({ type: 'response.created', response: { id: 'first' } })
    ai.receive(delta)
  }
  return { phone, ai, stop, begin, ready, speaking }
}

describe('ADR-0170 authenticated PCMU stream, simulated endpoints', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

  it.each([
    { call_control_id: 'wrong' }, { call_session_id: 'wrong' }, { client_state: null }, { client_state: 'other' },
    { media_format: { ...start.media_format, encoding: 'PCMA' } },
    { media_format: { ...start.media_format, sample_rate: 16000 } },
    { media_format: { ...start.media_format, channels: 2 } },
  ])('refuses invalid stream binding or format before contacting AI (%#)', overrides => {
    const { phone, stop } = lab()
    phone.receive({ event: 'start', stream_id, start: { ...start, ...overrides } })
    expect(open).not.toHaveBeenCalled()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('requires configuration before forwarding, greets once and accepts only fresh inbound PCMU', () => {
    const { phone, ai, begin, stop } = lab()
    phone.receive({ event: 'connected', version: '1.0.0' })
    expect(open).not.toHaveBeenCalled()
    begin()
    expect(open).toHaveBeenCalledWith('wss://api.openai.com/v1/realtime?model=' + model, expect.objectContaining({
      headers: { Authorization: 'Bearer ' + config.apiKey, 'OpenAI-Project': config.projectId },
      followRedirects: false,
    }))
    phone.receive(media)
    expect(ai.sent).toEqual([])
    ai.receive({ type: 'session.created', session: { tracing: null } })
    const { session } = ai.frames()[0]
    expect(session).toMatchObject({
      instructions: expect.stringContaining("Dave's Plumbing"), tools: [], tracing: null, tool_choice: 'none',
      audio: {
        input: { format: { type: 'audio/pcmu' }, transcription: null,
          turn_detection: { type: 'server_vad', create_response: false, interrupt_response: true } },
        output: { format: { type: 'audio/pcmu' } },
      },
    })
    ai.receive({ type: 'session.updated', session: { model, ...session } })
    expect(ai.frames()[1].response.instructions).toContain('What can I help you with today?')
    phone.receive({ ...media, media: { ...media.media, track: 'outbound', chunk: '2' } })
    phone.receive({ ...media, media: { ...media.media, chunk: '2' } })
    phone.receive(media)
    expect(ai.frames().slice(2)).toEqual([{ type: 'input_audio_buffer.append', audio: payload }])
    expect(stop).not.toHaveBeenCalled()
  })

  it('clears playback on interruption, truncates only to echoed audio and gates the next reply', () => {
    const { phone, ai, speaking, stop } = lab()
    speaking()
    expect(phone.frames()[0]).toEqual({ event: 'media', media: { payload } })
    phone.receive({ ...phone.frames()[1], stream_id })
    ai.receive(delta)
    ai.receive({ type: 'input_audio_buffer.speech_started' })
    expect(phone.frames().at(-1)).toEqual({ event: 'clear' })
    expect(ai.frames().at(-1)).toEqual({
      type: 'conversation.item.truncate', item_id: 'voice', content_index: 0, audio_end_ms: 20,
    })
    ai.receive(delta)
    expect(phone.sent).toHaveLength(5)
    const commit = { type: 'input_audio_buffer.committed', item_id: 'input' }
    ai.receive(commit)
    expect(ai.frames().filter(x => x.type === 'response.create')).toHaveLength(1)
    ai.receive({ type: 'response.done', response: { id: 'first', status: 'cancelled', usage } })
    ai.receive(commit)
    expect(ai.frames().slice(-1)).toEqual([{ type: 'response.create' }])
    expect(ai.frames().filter(x => x.type === 'response.create')).toHaveLength(2)
    expect(stop).not.toHaveBeenCalled()
  })

  it('coalesces sub-20ms audio and pads only the last partial packet with μ-law silence', () => {
    const { ai, phone, ready } = lab()
    ready()
    ai.receive({ type: 'response.created', response: { id: 'first' } })
    ai.receive({ ...delta, delta: Buffer.alloc(80, 3).toString('base64') })
    expect(phone.sent).toEqual([])
    ai.receive({ type: 'response.done', response: { id: 'first', status: 'completed', usage } })
    expect(Buffer.from(phone.frames()[0].media.payload, 'base64')).toEqual(
      Buffer.concat([Buffer.alloc(80, 3), Buffer.alloc(80, 255)]))
  })

  it('reserves a bounded turn before replying and never requests a ninth response', () => {
    const { ai, phone, ready, stop } = lab()
    ready()
    for (let turn = 0; turn < 8; turn++) {
      const id = 'reply' + turn
      ai.receive({ type: 'response.created', response: { id } })
      ai.receive({ ...delta, response_id: id, item_id: 'output' + turn })
      ai.receive({ type: 'response.done', response: { id, status: 'completed', usage } })
      phone.receive({ ...phone.frames().at(-1), stream_id })
      expect(stop).not.toHaveBeenCalled()
      ai.receive({ type: 'input_audio_buffer.speech_started' })
      ai.receive({ type: 'input_audio_buffer.committed', item_id: 'user' + turn })
    }
    expect(ai.frames().filter(x => x.type === 'response.create')).toHaveLength(8)
    expect(ai.frames().filter(x => x.type === 'conversation.item.truncate')).toHaveLength(0)
    expect(stop).toHaveBeenCalledOnce()
  })

  it.each([{ tracing: 'auto' }, { tools: [{}] }, { model: 'other' }, { max_output_tokens: 'inf' }])(
    'does not forward to an unsafe session (%#)', overrides => {
      const { ai, phone, ready, stop } = lab()
      ready(overrides)
      phone.receive(media)
      expect(ai.sent).toHaveLength(1)
      expect(stop).toHaveBeenCalledOnce()
    },
  )

  it.each(['disconnect', 'stop', 'duplicate', 'mismatch', 'encoding', 'oversize', 'binary', 'backpressure',
    'ai-close', 'ai-error', 'provider', 'usage', 'budget', 'timeout'])('stops both ends once on %s', reason => {
    const { phone, ai, stop, begin, speaking } = lab()
    speaking()
    if (reason === 'disconnect') phone.emit('close')
    if (reason === 'stop') phone.receive({ event: 'stop', stream_id })
    if (reason === 'duplicate') begin()
    if (reason === 'mismatch') phone.receive({ ...media, stream_id: 'wrong' })
    if (reason === 'encoding') ai.receive({ ...delta, delta: '!bad' })
    if (reason === 'oversize') phone.emit('message', Buffer.alloc(16385), false)
    if (reason === 'binary') phone.emit('message', Buffer.alloc(80), true)
    if (reason === 'backpressure') { phone.bufferedAmount = 65537; ai.receive(delta) }
    if (reason === 'ai-close') ai.emit('close')
    if (reason === 'ai-error') ai.emit('error', Error('mock'))
    if (reason === 'provider') ai.receive({ type: 'error' })
    if (reason === 'usage' || reason === 'budget') {
      ai.receive({ type: 'response.done', response: { id: 'first', status: 'completed',
        usage: reason === 'usage' ? undefined : { input_tokens: 100000, output_tokens: 3, total_tokens: 100003 } } })
    }
    if (reason === 'timeout') {
      vi.advanceTimersByTime(59_999)
      expect(stop).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
    }
    expect(stop).toHaveBeenCalledOnce()
    expect(ai.terminate).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledOnce()
    phone.emit('close')
    ai.emit('close')
    expect(stop).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drops stalled handshakes without opening a second connection', () => {
    const { begin, stop } = lab()
    begin()
    vi.advanceTimersByTime(10_000)
    expect(stop).toHaveBeenCalledOnce()
    expect(open).toHaveBeenCalledOnce()
  })
})
