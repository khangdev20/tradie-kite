import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { forwardAuthCookies } from '../../src/utils/auth-request'

vi.mock('../../src/config/env', () => ({
  env: { AUTH_COOKIE_DOMAIN: '.example.test', BETTER_AUTH_URL: 'https://api.example.test' },
}))

const name = '__Secure-better-auth.session_token'
const attributes = 'Path=/; HttpOnly; Secure; SameSite=Lax'
const shared = `${name}=new; Domain=example.test; ${attributes}`
const clearHost = `${name}=; Max-Age=0; ${attributes}`

async function forwarded(...values: string[]) {
  const api = Fastify()
  api.get('/', async (_, reply) => {
    const headers = new Headers()
    for (const value of values) headers.append('set-cookie', value)
    forwardAuthCookies(reply, headers)
    return { ok: true }
  })
  try {
    const response = await api.inject({ url: '/' })
    const cookies = response.headers['set-cookie']
    return Array.isArray(cookies) ? cookies : cookies ? [cookies] : []
  } finally {
    await api.close()
  }
}

describe('shared browser session migration (ADR-0177)', () => {
  it('expires the older host-only session while preserving the new parent cookie and other headers', async () => {
    const state = '__Secure-better-auth.state=other; Path=/; Secure'
    expect(await forwarded(state, shared)).toEqual([state, shared, clearHost])
  })

  it('clears both scopes when the shared session ends', async () => {
    const logout = `${name}=; Max-Age=0; Domain=.example.test; ${attributes}`
    expect(await forwarded(logout)).toEqual([logout, clearHost])
  })

  it('leaves host-only sessions, unrelated domains and non-session responses alone', async () => {
    const other = [`${name}=local; ${attributes}`, 'better-auth.session_token=dev; Path=/',
      shared.replace('example.test', 'other.test'), shared.replace('session_token', 'state')]
    expect(await forwarded(...other)).toEqual(other)
    expect(await forwarded()).toEqual([])
  })
})
