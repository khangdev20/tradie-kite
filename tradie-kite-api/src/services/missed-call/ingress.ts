import { createHash } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'
import type { FastifyInstance, RawServerBase } from 'fastify'
import type { ForwardingEvidence, PilotWebhooks, VerifiedGather, VerifiedHangup, VerifiedInbound, VerifiedOutgoing, VerifiedSip } from './webhooks'

type PilotIngress = {
  webhooks: PilotWebhooks
  forwarding: () => ForwardingEvidence | undefined
  awaitingTeardown?: (sessionId: string) => boolean
  inbound: (event: VerifiedInbound) => void
  outgoing: (event: VerifiedOutgoing) => void
  gather?: (event: VerifiedGather) => void
  hangup?: (event: VerifiedHangup) => void
  sip: (event: VerifiedSip) => void
}

// Keep raw bytes and opaque errors local to voice. The general webhook inbox
// persists payloads and Core's development error handler exposes stack traces.
export function registerVoicePosts<Server extends RawServerBase>(
  app: FastifyInstance<Server>,
  receive: (provider: 'telnyx' | 'openai', body: Buffer, headers: IncomingHttpHeaders) => number | Promise<number>,
) {
  app.register(async scope => {
    scope.removeAllContentTypeParsers()
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_, body, done) => done(null, body))
    scope.setErrorHandler((err, _, reply) => {
      const code = err instanceof Error && 'statusCode' in err ? err.statusCode : null
      reply.code(code === 413 || code === 415 || code === 400 || code === 429 ? code : 500).send()
    })
    for (const provider of ['telnyx', 'openai'] as const) {
      scope.post<{ Body: Buffer }>('/webhooks/voice/' + provider, {
        bodyLimit: 65536, logLevel: 'silent', schema: { hide: true },
      }, async (req, reply) => {
        const { headers, body } = req
        if ('content-encoding' in headers || !Buffer.isBuffer(body)) return reply.code(415).send()
        return reply.code(await receive(provider, body, headers)).send()
      })
    }
  })
}

// Loopback harness only. Never install the pilot controller in Core.
export async function voiceIngress<Server extends RawServerBase>(app: FastifyInstance<Server>, opts: PilotIngress) {
  // Keep only an opaque receipt of each successfully dispatched signed envelope.
  // The verifier bounds accepted events per run and rejects re-signed event IDs.
  const receipts = new Set<string>()
  registerVoicePosts(app, async (provider, body, headers) => {
    const signature = provider === 'telnyx'
      ? [headers['telnyx-timestamp'], headers['telnyx-signature-ed25519']]
      : [headers['webhook-id'], headers['webhook-timestamp'], headers['webhook-signature']]
    const receipt = createHash('sha256').update(JSON.stringify([provider, ...signature])).update(body).digest('hex')
    if (receipts.has(receipt)) return 204
    const event = provider === 'telnyx'
      ? opts.webhooks.receiveTelnyx(body, headers, opts.forwarding, opts.awaitingTeardown)
      : opts.webhooks.openai(body, headers)
    if (!event) return 401
    if ('callId' in event) await opts.sip(event)
    else if ('reason' in event) await opts.inbound(event)
    else if ('token' in event) await opts.outgoing(event)
    else if ('digit' in event) {
      if (!opts.gather) return 401
      await opts.gather(event)
    } else {
      if (!opts.hangup) return 401
      await opts.hangup(event)
    }
    receipts.add(receipt)
    return 204
  })
}
