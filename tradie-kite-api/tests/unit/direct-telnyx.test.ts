import { afterEach, describe, expect, it, vi } from 'vitest'
import { directStreamUrl, telnyxActions } from '../../src/services/missed-call/direct-telnyx'

const ok = () => Response.json({ data: { result: 'ok' } })
const state = Buffer.from('synthetic state').toString('base64')

function harness() {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => ok())
  vi.stubGlobal('fetch', fetch)
  const actions = telnyxActions('test-key', 'v3:test-leg')
  const requests = () => fetch.mock.calls.map(([url, options]) => ({
    url, options, body: JSON.parse(String(options?.body)),
  }))
  return { fetch, actions, requests }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ADR-0170 Telnyx direct test commands', () => {
  it('answers without media and requests one fixed six-digit consent PIN before a separate stream command', async () => {
    const { actions, requests } = harness()
    const deadline = vi.spyOn(AbortSignal, 'timeout')
    await actions.answer()
    await actions.gather(state)
    const [answer, gather] = requests()
    expect(Object.keys(answer.body)).toEqual(['command_id'])
    expect(gather.body).toMatchObject({
      client_state: state, payload_type: 'text', voice: 'AWS.Polly.Nicole', language: 'en-AU',
      minimum_digits: 6, maximum_digits: 6, maximum_tries: 1, terminating_digit: '',
      valid_digits: '0123456789', timeout_millis: 14000, inter_digit_timeout_millis: 6000,
    })
    expect(gather.body.payload).toMatch(/AI assistant.*Dave's Plumbing.*test.*OpenAI.*overseas.*agree.*six digit test PIN.*hang up/)
    expect(gather.body).not.toHaveProperty('stream_url')
    await actions.stream(state, 'synthetic-ticket')
    await actions.hangup()
    expect(requests().map(r => r.url)).toEqual(['answer', 'gather_using_speak', 'streaming_start', 'hangup']
      .map(action => 'https://api.telnyx.com/v2/calls/v3%3Atest-leg/actions/' + action))
    expect(requests()[2].body).toEqual({
      command_id: expect.any(String), client_state: state,
      stream_url: directStreamUrl, stream_auth_token: 'synthetic-ticket', enable_reconnect: false,
      custom_parameters: [{ name: 'ticket', value: 'synthetic-ticket' }],
      stream_track: 'inbound_track', stream_codec: 'PCMU', stream_bidirectional_mode: 'rtp',
      stream_bidirectional_codec: 'PCMU', stream_bidirectional_sampling_rate: 8000,
      stream_bidirectional_target_legs: 'self',
    })
    expect(new URL(directStreamUrl).protocol).toBe('wss:')
    expect(new URL(directStreamUrl).search).toBe('')
    expect(new Set(requests().map(r => r.body.command_id)).size).toBe(4)
    expect(deadline.mock.calls).toEqual([[3000], [3000], [3000], [3000]])
    for (const { options } of requests()) {
      expect(options).toMatchObject({
        method: 'POST', redirect: 'error',
        headers: { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' },
      })
      expect(options?.signal).toBeInstanceOf(AbortSignal)
    }
  })

  it('sanitises invalid receipts, transport errors and refused commands without replaying them', async () => {
    const { actions, fetch } = harness()
    fetch.mockResolvedValueOnce(new Response('private details', { status: 403 }))
      .mockRejectedValueOnce(new Error('private transport error'))
      .mockResolvedValueOnce(Response.json({ data: { result: 'unexpected' } }))
    await expect(actions.answer()).rejects.toThrow(/^Voice command failed$/)
    await expect(actions.gather(state)).rejects.toThrow(/^Voice command failed$/)
    await expect(actions.stream(state, 'synthetic-ticket')).rejects.toThrow(/^Voice command failed$/)
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('retries hangup just once with the same command ID and a fresh timeout', async () => {
    const { fetch, actions, requests } = harness()
    fetch.mockRejectedValueOnce(new Error('timeout'))
    await actions.hangup()
    expect(requests()).toHaveLength(2)
    expect(requests()[0].body.command_id).toEqual(expect.any(String))
    expect(requests()[1].body).toEqual(requests()[0].body)
    expect(requests()[1].options?.signal).not.toBe(requests()[0].options?.signal)
    fetch.mockImplementation(async () => new Response('private details', { status: 503 }))
    await expect(actions.hangup()).rejects.toThrow(/^Voice command failed$/)
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('rejects invalid call IDs and missing credentials before contacting Telnyx', async () => {
    const { fetch } = harness()
    await expect(telnyxActions('test-key', '../other').answer()).rejects.toThrow('Invalid voice configuration')
    await expect(telnyxActions('', 'test-leg').answer()).rejects.toThrow('Invalid voice configuration')
    expect(fetch).not.toHaveBeenCalled()
  })
})
