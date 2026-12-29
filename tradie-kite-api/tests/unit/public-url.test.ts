import { describe, expect, it } from 'vitest'
import { env } from '../../src/config/env'
import { customerUrl } from '../../src/utils/tracking-link'
import { configuredUrl, xeroCredentials, xeroRedirectUri } from '../../src/config/integrations'

describe('Public link configuration', () => {
  it('accepts a real HTTPS origin or explicit loopback in development', () => {
    expect(configuredUrl('https://web.example.test', true)?.origin).toBe('https://web.example.test')
    expect(configuredUrl('http://localhost:3001', false)?.port).toBe('3001')
    for (const value of [undefined, 'op://unresolved', 'https://u:p@site.example', 'http://site.example',
      'http://127.0.0.1', 'https://localhost', 'https://site.example/?from=a', 'https://site.example/#private']) {
      expect(configuredUrl(value, true)).toBeUndefined()
    }
  })

  it('never falls back to a different domain or sends tokens in the request path', () => {
    const previous = env.WEB_APP_URL
    try {
      env.WEB_APP_URL = undefined
      expect(() => customerUrl('/review', 'job/token')).toThrow('not configured')
      env.WEB_APP_URL = 'https://web.example.test'
      expect(customerUrl('/review', 'job/token')).toBe('https://web.example.test/review#job/token')
    } finally { env.WEB_APP_URL = previous }
  })

  it('only accepts the two registered Core callback paths and never guesses one', () => {
    const previous = env.XERO_REDIRECT_URI
    try {
      for (const path of ['/integrations/xero/callback', '/api/v1/integrations/xero/callback']) {
        env.XERO_REDIRECT_URI = 'https://api.example.test' + path
        expect(xeroRedirectUri(true)).toBe(env.XERO_REDIRECT_URI)
      }
      for (const invalid of [undefined, 'https://api.example.test/wrong', 'http://localhost:3032/integrations/xero/callback']) {
        env.XERO_REDIRECT_URI = invalid
        expect(() => xeroRedirectUri(true)).toThrow('callback is not configured')
      }
    } finally { env.XERO_REDIRECT_URI = previous }
  })

  it('refuses to exchange placeholder credentials', () => {
    const previous = env.XERO_CLIENT_SECRET
    try {
      env.XERO_CLIENT_SECRET = 'your-client-secret'
      expect(() => xeroCredentials()).toThrow('Xero is not configured')
    } finally { env.XERO_CLIENT_SECRET = previous }
  })
})
