import { fromNodeHeaders } from 'better-auth/node'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { env } from '../config/env'

export const AUTH_CLIENT_IP_HEADER = 'x-tradiemate-client-ip'

export function betterAuthRequest(request: FastifyRequest, path: string, body: unknown, headers = fromNodeHeaders(request.headers)) {
  headers.set(AUTH_CLIENT_IP_HEADER, request.ip)
  const formEncoded = typeof body === 'string' && headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')
  if (body !== undefined && !formEncoded) headers.set('content-type', 'application/json')
  return new Request(new URL(path, `${request.protocol}://${request.host}`), {
    method: request.method,
    headers,
    body: formEncoded ? body : body === undefined ? undefined : JSON.stringify(body),
  })
}

const sessionName = '__Secure-better-auth.session_token'
const sharedDomain = env.AUTH_COOKIE_DOMAIN?.trim().replace(/^\./, '').toLowerCase()
const coreHost = env.BETTER_AUTH_URL && new URL(env.BETTER_AUTH_URL).hostname

export function forwardAuthCookies(reply: FastifyReply, headers: Headers) {
  const cookies = headers.getSetCookie()
  if (!cookies.length) return

  // A pre-Panel host cookie can precede the new shared one. Better Auth then
  // reads the stale session and clears the fresh one on the first session check.
  if (sharedDomain && coreHost?.endsWith(`.${sharedDomain}`) && cookies.some(cookie =>
    cookie.startsWith(`${sessionName}=`) &&
    /;\s*Domain=\.?([^;]+)/i.exec(cookie)?.[1].trim().toLowerCase() === sharedDomain
  )) {
    // Omitting Domain expires only the Core host's copy, including on logout.
    cookies.push(`${sessionName}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`)
  }
  reply.header('set-cookie', cookies)
}
