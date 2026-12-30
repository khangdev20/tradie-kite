import type { FastifyRequest } from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { env } from '../../src/config/env'
import { billingWebOrigin, webBillingContext } from '../../src/utils/billing-web'

const origin = 'https://app.example.test'
const request = {
  method: 'POST',
  headers: { origin, 'content-type': 'application/json', 'x-expected-profile-id': 'profile' },
  tradie: { id: 'account' },
  authProfileContext: { accountId: 'account', profileId: 'profile', role: 'owner' },
}

describe('ADR-0155 web billing guard', () => {
  const original = { WEB_APP_URL: env.WEB_APP_URL, STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY, NODE_ENV: env.NODE_ENV }
  afterEach(() => { Object.assign(env, original) })

  it('uses only a configured HTTPS origin, with an HTTP loopback exception outside production', () => {
    for (const base of ['https://user@app.example.test', origin + '/other', origin + '?to=elsewhere',
      origin + '#other', 'http://app.example.test', 'javascript:other', 'http://localhost.example.test']) {
      env.WEB_APP_URL = base
      expect(billingWebOrigin()).toBeUndefined()
    }
    env.WEB_APP_URL = 'http://localhost:3001'
    expect(billingWebOrigin()).toBe('http://localhost:3001')
    env.NODE_ENV = 'production'
    expect(billingWebOrigin()).toBeUndefined()
    env.WEB_APP_URL = undefined
    expect(billingWebOrigin()).toBeUndefined()
    env.WEB_APP_URL = origin + '/'
    expect(billingWebOrigin()).toBe(origin)
  })

  it('binds cookie requests to the Sandbox, authorised owner and expected profile', () => {
    env.WEB_APP_URL = origin
    const context = (overrides: Record<string, unknown>) => webBillingContext({ ...request, ...overrides } as FastifyRequest)
    expect(context({})).toEqual({
      profileId: 'profile', successUrl: origin + '/billing?return=success',
      cancelUrl: origin + '/billing?return=cancel', returnUrl: origin + '/billing?return=portal',
    })
    expect(context({ headers: { authorization: 'Bearer fixture' } })).toBeNull()
    for (const changed of [undefined, { role: 'manager' }, { role: 'tradie' }, { accountId: 'someone-else' }]) {
      const authProfileContext = changed && { ...request.authProfileContext, ...changed }
      expect(() => context({ authProfileContext })).toThrow(expect.objectContaining({ code: 'BILLING_OWNER_REQUIRED' }))
    }
    for (const changed of [{ origin: undefined }, { origin: 'https://business.example.test' },
      { 'content-type': 'text/plain' }, { 'x-expected-profile-id': undefined }, { 'x-expected-profile-id': 'other' }]) {
      expect(() => context({ headers: { ...request.headers, ...changed } })).toThrow()
    }
    env.STRIPE_SECRET_KEY = 'non-sandbox-fixture'
    expect(() => context({})).toThrow(expect.objectContaining({ code: 'WEB_BILLING_UNAVAILABLE' }))
  })
})
