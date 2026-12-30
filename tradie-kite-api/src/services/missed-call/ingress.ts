import { createHash } from 'node:crypto'
import type { FastifyInstance, RawServerBase } from 'fastify'
import type { ForwardingEvidence, PilotWebhooks, VerifiedGather, VerifiedHangup, VerifiedInbound, VerifiedOutgoing, VerifiedSip } from './webhooks'

type PilotIngress = {
  webhooks: PilotWebhooks
  forwarding: () => ForwardingEvidence | undefined
  inbound: (event: VerifiedInbound) => void
  outgoing: (event: VerifiedOutgoing) => void
  gather?: (event: VerifiedGather) => void
  hangup?: (event: VerifiedHangup) => void
  sip: (event: VerifiedSip) => void
}

// Loopback harness only. Do not register in the application or use the webhook inbox:
// it persists request bodies. Scope the raw parser and opaque errors to these routes.
export async function voiceIngress<Server extends RawServerBase>(app: FastifyInstance<Server>, opts: PilotIngress) {
  app.register(async scope => {
    scope.removeAllContentTypeParsers()
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_, body, done) => done(null, body))
    scope.setErrorHandler((err, _, reply) => {
      const code = err instanceof Error && 'statusCode' in err ? err.statusCode : null
      reply.code(code === 413 || code === 415 || code === 400 ? code : 500).send()
    })
    // Keep only an opaque receipt of each successfully dispatched signed envelope.
    // The verifier bounds accepted events per run and rejects re-signed event IDs.
    const receipts = new Set<string>()
    for (const provider of ['telnyx', 'openai'] as const) {
      scope.post<{ Body: Buffer }>('/webhooks/voice/' + provider, { bodyLimit: 65536, logLevel: 'silent' }, async (req, reply) => {
        const { headers, body } = req
        if (headers['content-encoding'] || !Buffer.isBuffer(body)) return reply.code(415).send()
        const signature = provider === 'telnyx'
          ? [headers['telnyx-timestamp'], headers['telnyx-signature-ed25519']]
          : [headers['webhook-id'], headers['webhook-timestamp'], headers['webhook-signature']]
        const receipt = createHash('sha256').update(JSON.stringify([provider, ...signature])).update(body).digest('hex')
        if (receipts.has(receipt)) return reply.code(204).send()
        const event = provider === 'telnyx'
          ? opts.webhooks.receiveTelnyx(body, headers, opts.forwarding)
          : opts.webhooks.openai(body, headers)
        if (!event) return reply.code(401).send()
        if ('callId' in event) await opts.sip(event)
        else if ('reason' in event) await opts.inbound(event)
        else if ('token' in event) await opts.outgoing(event)
        else if ('digit' in event) {
          if (!opts.gather) return reply.code(401).send()
          await opts.gather(event)
        } else {
          if (!opts.hangup) return reply.code(401).send()
          await opts.hangup(event)
        }
        receipts.add(receipt)
        return reply.code(204).send()
      })
    }
  })
}
