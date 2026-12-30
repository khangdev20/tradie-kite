import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { WebSocketServer, type WebSocket } from 'ws'
import { z } from 'zod'
import { bridgeMedia } from './direct-media'
import { directStreamUrl, telnyxActions } from './direct-telnyx'
import type { telnyxVoiceVerifier } from './webhooks'

type Event = NonNullable<ReturnType<NonNullable<ReturnType<typeof telnyxVoiceVerifier>>>>
const grant = z.object({
  watch: z.string().regex(/^[\w-]{43}$/),
  connectionId: z.string().min(1), did: z.string().regex(/^\+61\d{9}$/),
  pin: z.string().regex(/^\d{6}$/), telnyx: z.string().min(20).max(512),
  apiKey: z.string().regex(/^sk-(proj|svcacct)-[\w-]{16,512}$/),
  projectId: z.string().regex(/^proj_[\w-]{1,128}$/),
}).strict()
type Grant = z.infer<typeof grant>
const digest = (value: string) => createHash('sha256').update(value).digest()
const nonce = () => randomBytes(32).toString('base64')

// Only one operator grant is sent, once, to one process. An empty instance (including
// after a restart) has neither the grant nor any provider keys. Never restore or retry.
export function directLine(app: FastifyInstance, runtime: NodeJS.ProcessEnv) {
  const hash = runtime.VOICE_DIRECT_ARM_SHA256 ?? ''
  const cutoff = Number(runtime.VOICE_DIRECT_ARM_UNTIL)
  if (runtime.NODE_ENV !== 'development' || runtime.K_SERVICE !== 'tm-core-temp' ||
      !/^[a-f0-9]{64}$/.test(hash) || !Number.isSafeInteger(cutoff) || cutoff <= Date.now() ||
      cutoff > Date.now() + 3600000 || !runtime.VOICE_TELNYX_PUBLIC_KEY) return

  const key = createPublicKey({ key: {
    kty: 'OKP', crv: 'Ed25519', x: Buffer.from(runtime.VOICE_TELNYX_PUBLIC_KEY, 'base64').toString('base64url'),
  }, format: 'jwk' })
  let phase: 'closed' | 'armed' | 'claimed' | 'answer' | 'pin' | 'stream' | 'talk' | 'ended' = 'closed'
  let credentials: Grant | undefined
  let watchHash: Buffer | undefined
  let armedAt = 0, started = 0, deadline = 0
  let inbound: Event['payload'] | undefined
  let actions: ReturnType<typeof telnyxActions> | undefined
  let phone: WebSocket | undefined
  let timer: NodeJS.Timeout | undefined
  let wake: (() => void) | undefined
  let finish: (() => void) | undefined
  let outcome = 'closed'
  const gatherState = nonce(), streamState = nonce()

  function limit(ms: number, reason: string) {
    clearTimeout(timer)
    timer = setTimeout(() => { void end(reason) }, ms)
    timer.unref()
  }

  async function end(reason: string) {
    if (phase === 'ended') return
    phase = 'ended'
    clearTimeout(timer)
    phone?.terminate()
    phone = undefined
    credentials = undefined
    inbound = undefined
    wake?.()
    const active = actions
    actions = undefined
    outcome = reason
    if (active && reason !== 'caller') {
      try { await active.hangup() } catch { outcome = 'uncertain' }
    }
    finish?.()
  }

  // Keep the operator's authenticated HTTP request open while handling this call.
  // Cloud Run allocates CPU for the deadline timers. A separate watchdog outside
  // the instance must acknowledge this exact leg before any billable answer.
  async function run() {
    const call = inbound!
    const client = actions = telnyxActions(credentials!.telnyx, call.call_control_id)
    phase = 'answer'
    limit(34000, 'pin-timeout')
    try {
      await client.answer()
      if (phase !== 'answer') return
      phase = 'pin'
      await client.gather(gatherState)
    } catch { await end('command') }
  }

  const server = new WebSocketServer({ noServer: true, maxPayload: 32768, perMessageDeflate: false })
  app.server.on('upgrade', (req, socket, head) => {
    const stamp = req.headers['telnyx-timestamp']
    const signature = req.headers['telnyx-signature-ed25519']
    if (phase !== 'stream' || !credentials || !inbound || Date.now() >= deadline ||
        req.url !== '/webhooks/voice/media' || typeof stamp !== 'string' || !/^\d{10}$/.test(stamp) ||
        Math.abs(Date.now() - Number(stamp) * 1000) > 15000 ||
        typeof signature !== 'string' || signature.length !== 88 ||
        !verify(null, Buffer.from(stamp + '|' + directStreamUrl), key, Buffer.from(signature, 'base64'))) {
      socket.destroy()
      return
    }
    server.handleUpgrade(req, socket, head, ws => {
      if (phase !== 'stream' || !credentials || !inbound) return ws.terminate()
      phase = 'talk'
      phone = ws
      bridgeMedia(ws, {
        controlId: inbound.call_control_id, sessionId: inbound.call_session_id, state: streamState,
        apiKey: credentials.apiKey, projectId: credentials.projectId,
      }, () => { void end('media') })
    })
  })
  app.addHook('preClose', async () => { await end('shutdown'); server.close() })

  app.register(async scope => {
    scope.setErrorHandler((_, __, reply) => { reply.code(400).send() })
    scope.post<{ Params: { action: string } }>('/webhooks/voice/dev/:action', {
      bodyLimit: 4096, logLevel: 'silent', schema: { hide: true },
    }, async (req, reply) => {
      reply.header('cache-control', 'no-store')
      const auth = req.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1]
      if (!auth) return reply.code(404).send()
      const { action } = req.params
      if (action === 'arm') {
        if (phase !== 'closed' || Date.now() >= cutoff ||
            !timingSafeEqual(digest(auth), Buffer.from(hash, 'hex'))) return reply.code(404).send()
        const parsed = grant.safeParse(req.body)
        if (!parsed.success || parsed.data.connectionId !== runtime.VOICE_TELNYX_CONNECTION_ID ||
            parsed.data.watch === auth) return reply.code(400).send()
        credentials = parsed.data
        watchHash = digest(credentials.watch)
        phase = 'armed'
        armedAt = Date.now()
        limit(900000, 'expired')
        return reply.send({ data: { expires: armedAt + 900000 } })
      }
      if (!watchHash || !timingSafeEqual(digest(auth), watchHash)) return reply.code(404).send()
      if (action === 'stop') await end('stopped')
      else if (action === 'watch') {
        if (wake) return reply.code(409).send()
        if (phase === 'armed') {
          await new Promise<void>(resolve => {
            const timeout = setTimeout(() => wake?.(), Math.min(110000, Math.max(1, armedAt + 900000 - Date.now())))
            wake = () => { clearTimeout(timeout); wake = undefined; resolve() }
          })
        }
        if (phase === 'claimed') return reply.send({ data: { phase, id: inbound!.call_control_id } })
      } else if (action === 'run') {
        if (phase !== 'claimed' || !inbound || Date.now() - started > 5000 ||
            (req.body as { id?: string } | undefined)?.id !== inbound.call_control_id) return reply.code(409).send()
        const lost = () => { void end('disconnected') }
        reply.raw.once('close', lost)
        await new Promise<void>(resolve => { finish = resolve; void run() })
        reply.raw.off('close', lost)
      } else if (action !== 'status') return reply.code(404).send()
      return reply.send({ data: { phase, outcome, watching: !!wake } })
    })
  })

  return async (event: Event) => {
    const p = event.payload
    if (!credentials || p.to !== credentials.did) return
    const now = Date.now()
    if (event.event_type === 'call.initiated') {
      const occurred = Date.parse(event.occurred_at)
      if (phase !== 'armed' || !wake || p.direction !== 'incoming' || now >= armedAt + 900000 ||
          occurred < armedAt || now - occurred > 10000) return
      // No await between checking and consuming the single grant.
      inbound = p
      started = now
      phase = 'claimed'
      limit(5000, 'no-watchdog')
      wake()
      return
    }
    if (!inbound || p.call_session_id !== inbound.call_session_id || p.call_leg_id !== inbound.call_leg_id ||
        p.call_control_id !== inbound.call_control_id) return
    if (event.event_type === 'call.hangup') return end('caller')
    if (phase !== 'pin' || event.event_type !== 'call.gather.ended' || !actions || p.client_state !== gatherState) return
    if (now - started > 39000 || p.status !== 'valid' || !p.digits ||
        !timingSafeEqual(digest(p.digits), digest(credentials.pin))) return end('denied')
    phase = 'stream'
    deadline = Math.min(started + 83000, now + 59000)
    limit(deadline - now, 'limit')
    try { await actions.stream(streamState, randomBytes(32).toString('base64url')) }
    catch { await end('stream-failed') }
  }
}
