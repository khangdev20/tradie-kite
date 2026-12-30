import { WebSocket, type RawData } from 'ws'
import { directReplyInstructions } from './voice-copy'

type Config = { controlId: string; sessionId: string; state: string; apiKey: string; projectId: string }
const model = 'gpt-realtime-2.1-mini'
const format = { type: 'audio/pcmu' }
const maxTokens = 768
const session = {
  type: 'realtime', tracing: null, tools: [], tool_choice: 'none',
  instructions: directReplyInstructions.replaceAll('TradieKite', "Dave's Plumbing"),
  audio: {
    input: { format, transcription: null, turn_detection: {
      type: 'server_vad', create_response: false, interrupt_response: true, silence_duration_ms: 550,
    } },
    output: { format, voice: 'marin' },
  },
  output_modalities: ['audio'], max_output_tokens: maxTokens,
}

function samples(value: unknown, limit: number) {
  if (typeof value !== 'string' || !value) throw Error('Missing audio')
  const bytes = Buffer.from(value, 'base64')
  const canonical = bytes.toString('base64')
  if (!bytes.length || bytes.length > limit || (canonical !== value && canonical.replace(/=+$/, '') !== value)) {
    throw Error('Invalid audio')
  }
  return bytes
}

// ADR-0170 only. The caller has already authenticated the Telnyx upgrade and
// consumed the one-time consent grant. Never open Realtime before binding start.
export function bridgeMedia(phone: WebSocket, config: Config, stop: () => void): void {
  let ended = false
  let ai: WebSocket | undefined
  let stream = ''
  let phase: 'connecting' | 'configuring' | 'ready' = 'connecting'
  let inputBytes = 0
  let chunk = -1
  let turns = 0
  let spentMicros = 0
  let pending = false
  let generating = false
  let interrupted = false
  let responseId = ''
  let playback: { item: string; index: number; sent: number; played: number } | undefined
  let tail: Buffer = Buffer.alloc(0)
  const commits = new Set<string>()
  const timeout = setTimeout(end, 60_000)
  const setup = setTimeout(end, 10_000)

  function end() {
    if (ended) return
    ended = true
    clearTimeout(timeout)
    clearTimeout(setup)
    tail = Buffer.alloc(0)
    ai?.terminate()
    if (phone.readyState === WebSocket.OPEN) phone.close(1000)
    stop()
  }

  function send(socket: WebSocket, event: object) {
    if (ended || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 64 * 1024) return end()
    socket.send(JSON.stringify(event), err => { if (err) end() })
  }

  function listen(socket: WebSocket, maxBytes: number, receive: (frame: string) => void) {
    socket.on('error', end)
    socket.on('close', end)
    socket.on('message', (data: RawData, binary: boolean) => {
      if (ended) return
      if (binary || !Buffer.isBuffer(data) || data.length > maxBytes) return end()
      try { receive(data.toString('utf8')) } catch { end() }
    })
  }

  function reply() {
    if (!ai || generating) return
    if (turns >= 8 || spentMicros + 100_000 > 1_000_000) return end()
    pending = false
    generating = true
    interrupted = false
    responseId = ''
    turns++
    send(ai, turns === 1 ? { type: 'response.create', response: {
      instructions: 'Say only this short question in warm Australian English: “What can I help you with today?”',
    } } : { type: 'response.create' })
  }

  // Headerless 8 kHz G.711 μ-law, 160 samples per 20 ms. Keep at most one
  // partial packet. Marks bound how much audio was played before a barge-in.
  // https://developers.telnyx.com/docs/voice/programmable-voice/media-streaming
  function play(audio: Buffer) {
    if (!playback) return end()
    const bytes = Buffer.concat([tail, audio])
    const whole = bytes.length - bytes.length % 160
    tail = Buffer.from(bytes.subarray(whole))
    if (!whole) return
    playback.sent += whole
    if (playback.sent > 16 * 8000) return end()
    send(phone, { event: 'media', media: { payload: bytes.subarray(0, whole).toString('base64') } })
    send(phone, { event: 'mark', mark: { name: turns + ':' + playback.sent } })
  }

  function interrupt() {
    interrupted = generating
    tail = Buffer.alloc(0)
    send(phone, { event: 'clear' })
    // Telnyx also echoes pending marks on clear. Invalidate them immediately.
    const previous = playback
    playback = undefined
    if (ai && previous && (generating || previous.played < previous.sent)) {
      send(ai, { type: 'conversation.item.truncate', item_id: previous.item,
        content_index: previous.index, audio_end_ms: previous.played / 8 })
    }
  }

  // https://developers.openai.com/api/docs/guides/realtime-conversations
  function fromAi(frame: string) {
    if (!ai) return end()
    const event = JSON.parse(frame)
    if (event.type === 'error') return end()
    if (event.type === 'session.created') {
      if (phase !== 'connecting' || event.session?.tracing != null) return end()
      phase = 'configuring'
      return send(ai, { type: 'session.update', session })
    }
    if (event.type === 'session.updated') {
      const value = event.session
      const { input, output } = value.audio
      const vad = input.turn_detection
      if (phase !== 'configuring' || value.type !== 'realtime' || value.model !== model ||
          value.tracing !== null || input.transcription !== null || !Array.isArray(value.tools) ||
          value.tools.length || value.max_output_tokens !== maxTokens || input.format.type !== format.type ||
          output.format.type !== format.type || vad.type !== 'server_vad' ||
          vad.create_response !== false || vad.interrupt_response !== true) return end()
      phase = 'ready'
      clearTimeout(setup)
      return reply()
    }
    if (phase !== 'ready') return
    switch (event.type) {
      case 'input_audio_buffer.speech_started':
        return interrupt()
      case 'input_audio_buffer.committed':
        if (typeof event.item_id !== 'string' || !event.item_id || commits.size >= 8) return end()
        if (commits.has(event.item_id)) return
        commits.add(event.item_id)
        pending = true
        return reply()
      case 'response.created':
        if (!generating || responseId || typeof event.response.id !== 'string' || !event.response.id) return end()
        responseId = event.response.id
        return
      case 'response.output_audio.delta':
        if (interrupted || event.delta === '') return
        if (!generating || !responseId || event.response_id !== responseId || typeof event.item_id !== 'string' ||
            !event.item_id || !Number.isSafeInteger(event.content_index) || event.content_index < 0) return end()
        playback ??= { item: event.item_id, index: event.content_index, sent: 0, played: 0 }
        if (playback.item !== event.item_id || playback.index !== event.content_index) return end()
        return play(samples(event.delta, 32_000))
      case 'response.done': {
        const { id, status, usage } = event.response
        if (!generating || !responseId || responseId !== id ||
            (status !== 'completed' && !(interrupted && status === 'cancelled'))) return end()
        const { input_tokens: input, output_tokens: output, total_tokens: total } = usage
        if (!Number.isSafeInteger(input) || !Number.isSafeInteger(output) || input < 0 || output < 0 ||
            output > maxTokens || input + output !== total) return end()
        // Conservative estimate at full audio prices even for cached/text tokens.
        spentMicros += input * 10 + output * 20
        if (spentMicros >= 1_000_000) return end()
        if (tail.length) play(Buffer.alloc(160 - tail.length, 0xff))
        generating = false
        if (pending) reply()
      }
    }
    // Never capture output transcripts or store any audio.
  }

  listen(phone, 16_384, frame => {
    const event = JSON.parse(frame)
    if (event.event === 'connected' && !stream) return
    if (event.event === 'start') {
      const start = event.start
      const media = start.media_format
      if (stream || typeof event.stream_id !== 'string' || !event.stream_id || !config.controlId || !config.sessionId ||
          !config.state || start.client_state !== config.state ||
          start.call_control_id !== config.controlId || start.call_session_id !== config.sessionId ||
          media.encoding !== 'PCMU' || media.sample_rate !== 8000 || media.channels !== 1 ||
          !/^proj_[\w-]{1,128}$/.test(config.projectId) || !/^sk-(proj|svcacct)-[\w-]{16,512}$/.test(config.apiKey)) return end()
      stream = event.stream_id
      ai = new WebSocket('wss://api.openai.com/v1/realtime?model=' + model, {
        headers: { Authorization: 'Bearer ' + config.apiKey, 'OpenAI-Project': config.projectId },
        handshakeTimeout: 8000, maxPayload: 131072, perMessageDeflate: false, followRedirects: false,
      })
      return listen(ai, 131072, fromAi)
    }
    if (!stream || event.stream_id !== stream || event.event === 'stop' || event.event === 'error') return end()
    if (event.event === 'mark' && playback) {
      const [turn, count] = event.mark.name.split(':').map(Number)
      if (turn === turns && count > playback.played && count <= playback.sent && count % 160 === 0) playback.played = count
      return
    }
    if (event.event !== 'media' || event.media.track !== 'inbound') return
    const next = Number(event.media.chunk ?? event.sequence_number)
    if (!Number.isSafeInteger(next) || next < 0) return end()
    if (next <= chunk) return // Drop late packets instead of replaying speech.
    chunk = next
    const audio = samples(event.media.payload, 8000)
    inputBytes += audio.length
    if (inputBytes > 60 * 8000) return end()
    if (phase === 'ready' && ai) send(ai, { type: 'input_audio_buffer.append', audio: audio.toString('base64') })
  })
}
