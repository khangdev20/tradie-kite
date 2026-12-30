import { randomUUID } from 'node:crypto'

// ADR-0170. The exact URL is also part of Telnyx's signed WebSocket handshake.
export const directStreamUrl = 'wss://tm-core-temp-461926091537.australia-southeast1.run.app/webhooks/voice/media'

const greeting = "Hi, I'm the AI assistant for Dave's Plumbing. This is a test. " +
  'OpenAI will process your voice overseas. To agree, enter your six digit test PIN. Otherwise, hang up.'

export function telnyxActions(apiKey: string, controlId: string) {
  async function command(
    action: 'answer' | 'gather_using_speak' | 'streaming_start' | 'hangup',
    fields: Record<string, unknown> = {},
  ): Promise<void> {
    if (!apiKey || !/^[A-Za-z0-9_:-]{1,256}$/.test(controlId)) throw new Error('Invalid voice configuration')
    const body = JSON.stringify({ command_id: randomUUID(), ...fields })
    const url = 'https://api.telnyx.com/v2/calls/' + encodeURIComponent(controlId) + '/actions/' + action
    // A lost reply may follow a successful command. Only retry termination, with
    // the same command ID so Telnyx can deduplicate it.
    const attempts = action === 'hangup' ? 2 : 1
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await fetch(url, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3000),
          headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
          body,
        })
        if (!response.ok) {
          await response.body?.cancel()
          continue
        }
        const receipt = await response.json() as { data?: { result?: string } }
        if (receipt?.data?.result === 'ok') return
      } catch {
        // Transport errors and provider responses can contain sensitive call data.
      }
    }
    throw new Error('Voice command failed')
  }

  return {
    answer: () => command('answer'),
    gather: (state: string) => command('gather_using_speak', {
      client_state: state, payload: greeting, payload_type: 'text',
      // Telnyx's basic tier is en-US only. Nicole is a standard Australian voice.
      voice: 'AWS.Polly.Nicole', language: 'en-AU',
      minimum_digits: 6, maximum_digits: 6, maximum_tries: 1,
      valid_digits: '0123456789', terminating_digit: '',
      timeout_millis: 14000, inter_digit_timeout_millis: 6000,
    }),
    stream: (state: string, token: string) => command('streaming_start', {
      client_state: state, stream_url: directStreamUrl, enable_reconnect: false,
      stream_auth_token: token, custom_parameters: [{ name: 'ticket', value: token }],
      stream_track: 'inbound_track', stream_codec: 'PCMU',
      stream_bidirectional_mode: 'rtp', stream_bidirectional_codec: 'PCMU',
      stream_bidirectional_sampling_rate: 8000, stream_bidirectional_target_legs: 'self',
    }),
    hangup: () => command('hangup'),
  }
}
