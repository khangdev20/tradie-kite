import type { FastifyInstance } from 'fastify'
import { directLine } from './direct-line'
import { registerVoicePosts } from './ingress'
import { openaiVoiceVerifier, telnyxVoiceVerifier } from './webhooks'

// Authentication only unless Dev also has a short-lived ADR-0170 grant.
export function registerDevVoiceIngress(app: FastifyInstance, runtime: NodeJS.ProcessEnv = process.env) {
  if (runtime.NODE_ENV !== 'development' || runtime.VOICE_VERIFY_WEBHOOKS !== '1') return

  const verify = {
    telnyx: telnyxVoiceVerifier(runtime.VOICE_TELNYX_PUBLIC_KEY, runtime.VOICE_TELNYX_CONNECTION_ID),
    openai: openaiVoiceVerifier(runtime.VOICE_OPENAI_WEBHOOK_SECRET),
  }
  const line = verify.telnyx && directLine(app, runtime)
  registerVoicePosts(app, async (provider, raw, headers) => {
    if (provider === 'openai') {
      if (!verify.openai) return 503
      return verify.openai(raw, headers) ? 204 : 401
    }
    if (!verify.telnyx) return 503
    const event = verify.telnyx(raw, headers)
    if (!event) return 401
    if (line) await line(event)
    return 204
  })
}
