import { EventEmitter } from 'node:events'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createDevSitesHandler } from '../../cloudflare/dev-sites-worker.mjs'
import { businessEnvSchema } from '../config/schema'
import { createRequestHandler, ORIGIN_SECRET_HEADER } from '../request-handler'

const VALID_PROD_ENV = {
  BUSINESS_DATABASE_URL: 'postgresql://tm_business_api:pass@ep-dev.neon.tech/biz?sslmode=require',
  ENABLE_WEBSITE_ADDON: 'false',
  CORE_API_URL: 'https://dev-api.tradiekite.com.au',
  CORE_AUTH_URL: 'https://dev-api.tradiekite.com.au/api/auth',
  PANEL_URL: 'https://dev-sites.tradiekite.com.au',
  NEXT_PUBLIC_WEB_URL: 'https://dev.tradiekite.com.au',
  INTERNAL_SERVICE_TOKEN: 'core-internal-service-token-32-chars-minimum',
  PANEL_ORIGIN_SECRET: 'panel-worker-origin-secret-32-chars-minimum',
}

function fakeReqRes(opts: {
  url: string
  host?: string
  forwardedHost?: string
  originSecret?: string
  remoteAddress?: string
}) {
  const req = new EventEmitter() as IncomingMessage
  req.url = opts.url
  req.method = 'GET'
  req.headers = {
    ...(opts.host ? { host: opts.host } : {}),
    ...(opts.forwardedHost ? { 'x-forwarded-host': opts.forwardedHost } : {}),
    ...(opts.originSecret ? { [ORIGIN_SECRET_HEADER]: opts.originSecret } : {}),
  }
  req.socket = { remoteAddress: opts.remoteAddress ?? '127.0.0.1' } as IncomingMessage['socket']

  let statusCode = 0
  let headers: Record<string, string | string[]> = {}
  let body = ''
  const rawRes = {
    headersSent: false,
    writeHead(code: number, h?: Record<string, string | string[]>) {
      statusCode = code
      if (h) headers = h
      rawRes.headersSent = true
      return rawRes
    },
    end(chunk?: string) {
      if (chunk) body += chunk
      return rawRes
    },
  }
  const res = rawRes as unknown as ServerResponse

  return { req, res, read: () => ({ statusCode, headers, body }) }
}

describe('ADR-0177 · Strict production URL & secret validation', () => {
  it('accepts valid standalone GCP Dev production URLs without Website Add-on or Redis vars', () => {
    const parsed = businessEnvSchema(false).safeParse(VALID_PROD_ENV)
    expect(parsed.success, parsed.success ? '' : JSON.stringify(parsed.error.issues)).toBe(true)
  })

  it.each([
    ['PANEL_URL', 'http://localhost:4200'],
    ['PANEL_URL', 'https://tm-business-temp-abc.a.run.app'],
    ['PANEL_URL', 'https://tradiemate.com.au'],
    ['PANEL_URL', 'https://127.0.0.1'],
    ['PANEL_URL', 'https://10.0.0.5'],
    ['NEXT_PUBLIC_WEB_URL', 'http://dev.tradiekite.com.au'],
    ['CORE_API_URL', 'https://dev-api.tradiekite.com.au/api/auth'],
    ['CORE_AUTH_URL', 'https://dev-api.tradiekite.com.au'],
    ['CORE_AUTH_URL', 'https://other.tradiekite.com.au/api/auth'],
    ['PANEL_ORIGIN_SECRET', VALID_PROD_ENV.INTERNAL_SERVICE_TOKEN],
    ['PANEL_INTAKE_RATE_SECRET', VALID_PROD_ENV.INTERNAL_SERVICE_TOKEN],
  ])('rejects invalid production %s = %s', (field, value) => {
    const parsed = businessEnvSchema(false).safeParse({ ...VALID_PROD_ENV, [field]: value })
    expect(parsed.success).toBe(false)
  })
})

describe('ADR-0177 · Cloud Run origin secret & host boundary', () => {
  const SECRET = 'panel-worker-origin-secret-32-chars-minimum'

  it('rejects direct requests without a valid origin secret before reaching /health, /v1/me, or UI', () => {
    const panelApi = vi.fn()
    const renderPanel = vi.fn(async () => {})
    const handler = createRequestHandler({
      panelHostname: 'dev-sites.tradiekite.com.au',
      trustedProxies: ['loopback'],
      originSecret: SECRET,
      websiteAddon: false,
      panelApi,
      renderPanel,
    })

    for (const url of ['/health', '/v1/me', '/dashboard']) {
      const missing = fakeReqRes({ url, host: 'tm-business-temp.a.run.app', forwardedHost: 'dev-sites.tradiekite.com.au' })
      handler(missing.req, missing.res)
      expect(missing.read().statusCode).toBe(403)

      const wrong = fakeReqRes({
        url,
        host: 'tm-business-temp.a.run.app',
        forwardedHost: 'dev-sites.tradiekite.com.au',
        originSecret: 'wrong-secret-0000000000000000000000000000000',
      })
      handler(wrong.req, wrong.res)
      expect(wrong.read().statusCode).toBe(403)
    }
    expect(panelApi).not.toHaveBeenCalled()
    expect(renderPanel).not.toHaveBeenCalled()
  })

  it('strips the origin secret header on valid Worker requests and blocks unrecognized hosts', () => {
    let seenHeader: unknown = 'untouched'
    const panelApi = vi.fn((req: IncomingMessage) => {
      seenHeader = req.headers[ORIGIN_SECRET_HEADER]
    })
    const renderPanel = vi.fn(async () => {})
    const handler = createRequestHandler({
      panelHostname: 'dev-sites.tradiekite.com.au',
      trustedProxies: ['loopback'],
      originSecret: SECRET,
      websiteAddon: false,
      panelApi,
      renderPanel,
    })

    const ok = fakeReqRes({
      url: '/health',
      host: 'tm-business-temp.a.run.app',
      forwardedHost: 'dev-sites.tradiekite.com.au',
      originSecret: SECRET,
    })
    handler(ok.req, ok.res)
    expect(panelApi).toHaveBeenCalledTimes(1)
    expect(seenHeader).toBeUndefined()

    // Unrecognized host must be rejected, never routed to storefront.
    const badHost = fakeReqRes({
      url: '/dashboard',
      host: 'tm-business-temp.a.run.app',
      forwardedHost: 'untrusted.example.com',
      originSecret: SECRET,
    })
    handler(badHost.req, badHost.res)
    expect(badHost.read().statusCode).toBe(403)
    expect(renderPanel).not.toHaveBeenCalled()
  })
})

describe('ADR-0177 · Cloudflare Worker dev-sites proxy', () => {
  const env = {
    EXPECTED_HOST: 'dev-sites.tradiekite.com.au',
    PANEL_ORIGIN_URL: 'https://tm-business-temp-abc.australia-southeast1.run.app',
    PANEL_ORIGIN_SECRET: 'worker-origin-secret-32-chars-minimum-value',
    ALLOWED_REDIRECT_ORIGINS: 'https://dev.tradiekite.com.au,https://dev-api.tradiekite.com.au',
  }

  it('strips client forwarded/secret headers, injects trusted headers, and bypasses cache on HTML/API', async () => {
    let forwardedUrl = ''
    let forwardedHeaders: Headers | undefined
    const handle = createDevSitesHandler(async (input: RequestInfo | URL, init?: RequestInit) => {
      forwardedUrl = String(input)
      forwardedHeaders = new Headers(init?.headers)
      return new Response('<html><h1>Overview</h1></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    })

    const req = new Request('https://dev-sites.tradiekite.com.au/dashboard?tab=today', {
      headers: {
        'x-panel-origin-secret': 'attacker-secret',
        'x-forwarded-host': 'evil.example.com',
        cookie: 'better-auth.session_token=demo',
      },
    })
    const res = await handle(req, env)
    expect(res.status).toBe(200)
    expect(forwardedUrl).toBe('https://tm-business-temp-abc.australia-southeast1.run.app/dashboard?tab=today')
    expect(forwardedHeaders?.get('x-panel-origin-secret')).toBe(env.PANEL_ORIGIN_SECRET)
    expect(forwardedHeaders?.get('x-forwarded-host')).toBe('dev-sites.tradiekite.com.au')
    expect(forwardedHeaders?.get('x-forwarded-proto')).toBe('https')
    expect(forwardedHeaders?.get('cookie')).toBe('better-auth.session_token=demo')
    expect(res.headers.get('cache-control')).toContain('no-store')
  })

  it('rejects non-matching hosts with 404 and blocks leaked *.run.app / localhost Location headers with 502', async () => {
    const handle = createDevSitesHandler(async () => new Response(null, {
      status: 307,
      headers: { location: 'https://tm-business-temp-abc.australia-southeast1.run.app/dashboard' },
    }))

    const wrongHost = await handle(new Request('https://other.workers.dev/dashboard'), env)
    expect(wrongHost.status).toBe(404)

    const leaked = await handle(new Request('https://dev-sites.tradiekite.com.au/sign-in'), env)
    expect(leaked.status).toBe(502)

    const allowedRedirect = createDevSitesHandler(async () => new Response(null, {
      status: 307,
      headers: { location: 'https://dev.tradiekite.com.au/sign-in?return_to=https%3A%2F%2Fdev-sites.tradiekite.com.au%2Fdashboard' },
    }))
    const okRedirect = await allowedRedirect(new Request('https://dev-sites.tradiekite.com.au/sign-in'), env)
    expect(okRedirect.status).toBe(307)
    expect(okRedirect.headers.get('location')).toContain('https://dev.tradiekite.com.au/sign-in')
  })
})
