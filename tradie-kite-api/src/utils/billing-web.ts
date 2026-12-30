import type { FastifyRequest } from 'fastify'
import { env } from '../config/env'
import { AppError } from './errors'

/** Never derive a Stripe redirect from Host, forwarded headers, or a client-supplied URL. */
export function billingWebOrigin() {
  const base = env.WEB_APP_URL ?? (env.NODE_ENV !== 'production' ? 'http://localhost:3001' : undefined)
  if (!base) return undefined
  const url = new URL(base)
  const local = env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) return undefined
  return url.origin
}

/** Cookie requests are bound to the first-party site. Bearer clients keep the app contract. */
export function webBillingContext(request: FastifyRequest) {
  if (request.headers.authorization) return null
  const origin = billingWebOrigin()
  if (!origin || !env.STRIPE_SECRET_KEY.startsWith('sk_test_')) {
    throw new AppError('Web billing is unavailable.', 503, 'WEB_BILLING_UNAVAILABLE')
  }

  // Same-origin GETs can omit Origin. Writes require an exact origin and a
  // non-simple request tied to the profile shown on the confirmation page.
  const write = request.method === 'POST'
  if ((write || request.headers.origin !== undefined) && request.headers.origin !== origin) {
    throw new AppError('Origin not allowed.', 403, 'FORBIDDEN_ORIGIN')
  }
  const profile = request.authProfileContext
  if (!profile || profile.accountId !== request.tradie.id || profile.role !== 'owner') {
    throw new AppError('Only the owner can manage billing.', 403, 'BILLING_OWNER_REQUIRED')
  }
  if (write && request.headers['x-expected-profile-id'] !== profile.profileId) {
    throw new AppError('Review your profile and retry.', 409, 'PROFILE_ENDED')
  }
  if (write && request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new AppError('Use a JSON request.', 415, 'INVALID_CONTENT_TYPE')
  }
  return {
    profileId: profile.profileId,
    successUrl: origin + '/billing?return=success',
    cancelUrl: origin + '/billing?return=cancel',
    returnUrl: origin + '/billing?return=portal',
  }
}
