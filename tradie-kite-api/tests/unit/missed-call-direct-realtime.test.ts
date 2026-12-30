import { afterEach, describe, expect, it, vi } from 'vitest'
import { runDirectRealtime } from '../../src/services/missed-call/direct-realtime'
import { directGreeting, replyStyle } from '../../src/services/missed-call/voice-copy'

const options = {
  projectId: 'proj_synthetic',
  apiKey: 'sk-proj-synthetic-not-a-credential',
  input: { text: 'Our garden tap is leaking.' },
}
const model = 'gpt-realtime-2.1-mini'
const usage = { input_tokens: 162, output_tokens: 123, total_tokens: 285 }
const samples = Buffer.from([0, 1, 255, 0])

class FakeSocket extends EventTarget {
  readonly messages: { type: string; session?: Record<string, unknown> }[] = []
  send(data: string) { this.messages.push(JSON.parse(data)) }
  close = vi.fn()
  receive(type: string, fields: object = {}) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type, ...fields }) }))
  }
  configure(overrides: object = {}) {
    this.receive('session.created', { session: { model, tracing: null } })
    this.receive('session.updated', { session: { model, ...this.messages[0].session, ...overrides } })
  }
  speak() {
    this.receive('response.created', { response: { id: 'reply' } })
    this.receive('response.output_audio_transcript.delta', { delta: 'transient words' })
    for (const sample of [samples, samples]) {
      this.receive('response.output_audio.delta', { response_id: 'reply', delta: sample.toString('base64') })
    }
    this.receive('response.output_audio.done', { response_id: 'reply' })
  }
  done(overrides: object = {}) {
    this.receive('response.done', { response: { id: 'reply', status: 'completed', usage, ...overrides } })
  }
}

function trial(input: { text: string } | { pcm: Buffer } = options.input) {
  const socket = new FakeSocket()
  const connect = vi.fn(() => socket)
  const result = runDirectRealtime({ ...options, input }, connect)
  return { socket, connect, result }
}

describe('AI-05 direct Realtime voice check, synthetic data and mock sockets only', () => {
  afterEach(() => vi.useRealTimers())

  it('uses only the dedicated project over WSS, waits for configuration and sends a single text turn', async () => {
    const { socket, connect, result } = trial()
    expect(connect).toHaveBeenCalledWith('wss://api.openai.com/v1/realtime?model=' + model, {
      Authorization: 'Bearer ' + options.apiKey, 'OpenAI-Project': options.projectId,
    })
    expect(socket.messages).toEqual([])
    socket.receive('session.created', { session: { model, tracing: null } })
    expect(socket.messages).toEqual([{ type: 'session.update', session: expect.objectContaining({
      output_modalities: ['audio'], tools: [], tool_choice: 'none', tracing: null, max_output_tokens: 768,
      instructions: expect.stringContaining('Australian English'),
      audio: {
        input: { format: { type: 'audio/pcm', rate: 24000 }, transcription: null, turn_detection: null },
        output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'marin' },
      },
    }) }])
    const instructions = socket.messages[0].session?.instructions
    expect(instructions).toContain(replyStyle)
    expect(instructions).not.toContain(directGreeting)
    expect(instructions).toContain('Never ask for a street address')
    expect(instructions).toContain('which suburb')
    expect(instructions).toContain('tradie must confirm')
    expect(instructions).not.toContain('callback number')
    socket.receive('session.updated', { session: { model, ...socket.messages[0].session } })
    expect(socket.messages.slice(1)).toEqual([
      { type: 'conversation.item.create', item: {
        type: 'message', role: 'user', content: [{ type: 'input_text', text: options.input.text }],
      } },
      { type: 'response.create' },
    ])
    socket.speak()
    socket.done()
    socket.receive('session.created')
    await expect(result).resolves.toEqual({
      pcm: Buffer.concat([samples, samples]), inputTokens: 162, outputTokens: 123, costMicros: 4080,
    })
    expect(socket.messages).toHaveLength(3)
    expect(socket.close).toHaveBeenCalledOnce()
  })

  it.each([4800, 384000])('commits a single bounded PCM buffer of %i bytes before requesting audio', async (length) => {
    const pcm = Buffer.alloc(length, 7)
    const { socket, result } = trial({ pcm })
    socket.configure()
    expect(socket.messages.slice(1)).toEqual([
      { type: 'input_audio_buffer.append', audio: pcm.toString('base64') },
      { type: 'input_audio_buffer.commit' },
      { type: 'response.create' },
    ])
    socket.speak()
    socket.done()
    await expect(result).resolves.toHaveProperty('costMicros', 4080)
  })

  it.each([
    { apiKey: 'op://fake/Voice/key' }, { apiKey: 'sk-shared' }, { projectId: 'proj_id\r\nHeader: x' },
    { input: { text: '   ' } }, { input: { text: 'á'.repeat(151) } }, { input: { pcm: Buffer.alloc(4798) } },
    { input: { pcm: Buffer.alloc(4801) } }, { input: { pcm: Buffer.alloc(384002) } },
    { input: { pcm: Buffer.alloc(4800), text: 'ambiguous' } },
  ])('rejects invalid input or credentials before connecting (%#)', async (overrides) => {
    const open = vi.fn()
    await expect(runDirectRealtime({ ...options, ...overrides }, open)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
  })

  it.each([
    { model: 'other' }, { tracing: 'auto' }, { max_output_tokens: 'inf' }, { tools: [{ type: 'function' }] },
    { audio: { input: { turn_detection: { create_response: true } } } },
    { audio: { input: { transcription: { model: 'other' } } } },
  ])('sends no user input on unsafe session settings (%#)', async (settings) => {
    const { socket, result } = trial()
    socket.configure(settings)
    await expect(result).rejects.toThrow('Unsafe Realtime configuration')
    expect(socket.messages).toHaveLength(1)
    expect(socket.close).toHaveBeenCalledOnce()
  })

  it.each([
    { usage: null }, { usage: { ...usage, input_tokens: -1 } }, { usage: { ...usage, total_tokens: 284 } },
    { usage: { input_tokens: 9800, output_tokens: 100, total_tokens: 9900 } },
    { usage: { input_tokens: 1, output_tokens: 769, total_tokens: 770 } },
    { status: 'incomplete' }, { status: 'cancelled' }, { id: 'another' },
  ])('discards all audio on incomplete replies or unreliable or excessive usage (%#)', async (overrides) => {
    const { socket, result } = trial()
    socket.configure()
    socket.speak()
    socket.done(overrides)
    await expect(result).rejects.toThrow()
    expect(socket.close).toHaveBeenCalledOnce()
  })

  it('joins PCM chunks with or without base64 padding, ignoring empty deltas', async () => {
    const { socket, result } = trial()
    socket.configure()
    socket.receive('response.created', { response: { id: 'reply' } })
    for (const delta of ['AAE=', '', 'AgM']) {
      socket.receive('response.output_audio.delta', { response_id: 'reply', delta })
    }
    socket.receive('response.output_audio.done', { response_id: 'reply' })
    socket.done()
    await expect(result).resolves.toMatchObject({ pcm: Buffer.from([0, 1, 2, 3]) })
  })

  it.each(['duplicate', 'empty', 'foreign', 'malformed', 'oversize', 'early', 'partial'])(
    'fails closed on %s audio or unexpected ordering', async (error) => {
      const { socket, result } = trial()
      socket.configure()
      socket.receive('response.created', { response: { id: 'reply' } })
      if (error === 'duplicate') socket.receive('response.created', { response: { id: 'reply' } })
      if (error === 'empty') socket.receive('response.output_audio.done', { response_id: 'reply' })
      if (error === 'early') socket.done()
      if (error === 'foreign') socket.receive('response.output_audio.delta', { response_id: 'other', delta: 'AAAA' })
      if (error === 'malformed') socket.receive('response.output_audio.delta', { response_id: 'reply', delta: '!bad' })
      if (error === 'oversize') socket.receive('response.output_audio.delta', {
        response_id: 'reply', delta: Buffer.alloc(768002).toString('base64'),
      })
      if (error === 'partial') {
        socket.receive('response.output_audio.delta', { response_id: 'reply', delta: 'AA==' })
        socket.receive('response.output_audio.done', { response_id: 'reply' })
      }
      await expect(result).rejects.toThrow()
      expect(socket.close).toHaveBeenCalledOnce()
    },
  )

  it('reports only known error codes for both protocol and response failures', async () => {
    const protocol = trial()
    protocol.socket.receive('error', { error: { code: options.apiKey, type: 'invalid_request_error', message: options.input.text } })
    await expect(protocol.result).rejects.toThrow(/^Realtime request failed \(invalid_request_error\)$/)
    const response = trial()
    response.socket.configure()
    response.socket.receive('response.created', { response: { id: 'reply' } })
    response.socket.done({ status: 'failed', status_details: {
      error: { code: 'insufficient_quota', message: options.apiKey },
    } })
    await expect(response.result).rejects.toThrow(/^Realtime request failed \(insufficient_quota\)$/)
  })

  it.each(['provider', 'network', 'close', 'malformed', 'timeout'])(
    'stops after %s failure without echoing input or errors or reconnecting', async (error) => {
      vi.useFakeTimers()
      const { socket, connect, result } = trial()
      socket.configure()
      if (error === 'provider') socket.receive('error', { error: { message: options.input.text } })
      if (error === 'network') socket.dispatchEvent(new Event('error'))
      if (error === 'close') socket.dispatchEvent(new Event('close'))
      if (error === 'malformed') socket.dispatchEvent(new MessageEvent('message', { data: options.input.text }))
      if (error === 'timeout') vi.advanceTimersByTime(25_000)
      await expect(result).rejects.toThrow(/^(Invalid Realtime exchange|Realtime (request failed|timed out|closed early|connection failed))$/)
      expect(connect).toHaveBeenCalledOnce()
      expect(socket.close).toHaveBeenCalledOnce()
      expect(vi.getTimerCount()).toBe(0)
    },
  )
})
