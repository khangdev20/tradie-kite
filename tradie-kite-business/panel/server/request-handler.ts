import { compile } from '@fastify/proxy-addr'
import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'

export const ORIGIN_SECRET_HEADER = 'x-panel-origin-secret'

type RequestHandlerOptions = {
  panelHostname: string
  trustedProxies: string[]
  originSecret?: string
  websiteAddon?: boolean
  panelApi: RequestListener
  storefront?: RequestListener
  renderPanel: (request: IncomingMessage, response: ServerResponse) => Promise<void>
}

export function businessSurface(path: string, hostname: string | undefined, panelHostname: string) {
  if (path === '/health' || path === '/events/core') return 'panel'
  if (hostname !== panelHostname) return 'storefront'
  if (/^\/(?:v1|docs|public\/panel)(?:\/|$)/.test(path)) return 'panel'
  return 'ui'
}

function secretsMatch(presented: string | string[] | undefined, expected: string): boolean {
  if (typeof presented !== 'string' || !presented) return false
  const a = Buffer.from(presented)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function sendForbidden(response: ServerResponse, message: string) {
  response.writeHead(403, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  }).end(JSON.stringify({ error: message, code: 'FORBIDDEN_ORIGIN' }))
}

export function createRequestHandler({
  panelHostname, trustedProxies, originSecret, websiteAddon = false, panelApi, storefront, renderPanel,
}: RequestHandlerOptions): RequestListener {
  const isTrustedProxy = compile(trustedProxies)
  return (request, response) => {
    // ADR-0177: verify Worker origin secret before ANY route (health, UI, API, static assets)
    // and strip the header immediately so it never reaches Next.js, Fastify, or logs.
    const presentedSecret = request.headers[ORIGIN_SECRET_HEADER]
    delete request.headers[ORIGIN_SECRET_HEADER]
    if (originSecret && !secretsMatch(presentedSecret, originSecret)) {
      sendForbidden(response, 'Direct origin access is forbidden')
      return
    }

    const path = request.url?.split('?', 1)[0] ?? '/'

    const peer = request.socket.remoteAddress
    const forwardedHost = request.headers['x-forwarded-host']
    const host = peer && isTrustedProxy(peer, 0) && typeof forwardedHost === 'string'
      ? forwardedHost.slice(forwardedHost.lastIndexOf(',') + 1).trim()
      : request.headers.host
    const hostname = host?.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')

    // In standalone Panel mode, reject any unrecognized host (never fall back to storefront).
    if (!websiteAddon && hostname !== panelHostname) {
      sendForbidden(response, 'Unrecognized host')
      return
    }

    const surface = businessSurface(path, hostname, panelHostname)
    if (surface === 'storefront') {
      if (storefront) {
        storefront(request, response)
      } else {
        response.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          .end(JSON.stringify({ error: 'Not found', code: 'NOT_FOUND' }))
      }
      return
    }
    if (surface === 'panel') {
      panelApi(request, response)
      return
    }

    void renderPanel(request, response).catch((error) => {
      console.error('Panel request failed', error)
      if (response.headersSent) {
        response.destroy()
        return
      }
      response.writeHead(500).end('Internal Server Error')
    })
  }
}
