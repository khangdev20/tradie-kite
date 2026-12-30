import type { FastifyInstance } from 'fastify'
import { registerVoicePosts } from './ingress'
import { openaiVoiceVerifier, telnyxVoiceVerifier } from './webhooks'

// ADR-0152: authenticate delivery only. No controller, provider API keys, call
// actions or storage. Revalidate even duplicate deliveries without retaining them.
export function registerDevVoiceIngress(app: FastifyInstance, runtime: NodeJS.ProcessEnv = process.env) {
  if (runtime.NODE_ENV !== 'development' || runtime.VOICE_VERIFY_WEBHOOKS !== '1') return

  const verify = {
    telnyx: telnyxVoiceVerifier(runtime.VOICE_TELNYX_PUBLIC_KEY, runtime.VOICE_TELNYX_CONNECTION_ID),
    openai: openaiVoiceVerifier(runtime.VOICE_OPENAI_WEBHOOK_SECRET),
  }
  registerVoicePosts(app, (provider, raw, headers) => {
    const authenticate = verify[provider]
    if (!authenticate) return 503
    return authenticate(raw, headers) ? 204 : 401
  })
}
