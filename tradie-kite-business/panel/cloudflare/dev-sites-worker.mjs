/**
 * Cloudflare Worker proxy for Business Panel (ADR-0177).
 *
 * Security boundaries:
 * 1. Accepts ONLY HTTPS requests on the exact configured EXPECTED_HOST.
 * 2. Builds the upstream URL strictly from fixed env.PANEL_ORIGIN_URL + pathname + search.
 * 3. Strips client-supplied forwarded & origin-secret headers, injects X-Forwarded-Host,
 *    X-Forwarded-Proto=https, and X-Panel-Origin-Secret from Cloudflare Secrets.
 * 4. Never follows redirects automatically; validates Location headers so neither
 *    *.run.app nor localhost can leak to the browser.
 * 5. Forces no-store caching on HTML, /v1/*, /health, redirects, and responses setting cookies.
 */

const STRIP_REQUEST_HEADERS = [
  'x-panel-origin-secret',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-for',
  'forwarded',
  'host',
]

const FORBIDDEN_REDIRECT_HOSTS = /(?:^|\.)(?:run\.app|localhost|tradiemate\.com\.au)$/i

function parseOrigin(raw, label) {
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error(`Invalid ${label}`)
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error(`${label} must be a bare HTTPS origin`)
  }
  return url
}

function isAllowedLocation(location, allowedOrigins) {
  if (location.startsWith('/') && !location.startsWith('//')) return true
  try {
    const target = new URL(location)
    if (target.protocol !== 'https:') return false
    if (FORBIDDEN_REDIRECT_HOSTS.test(target.hostname)) return false
    return allowedOrigins.has(target.origin)
  } catch {
    return false
  }
}

function shouldBypassCache(pathname, status, headers) {
  if (pathname.startsWith('/v1/') || pathname === '/health' || pathname.startsWith('/public/panel/')) return true
  if (status >= 300 && status < 400) return true
  if (headers.has('set-cookie')) return true
  const contentType = (headers.get('content-type') || '').toLowerCase()
  return contentType.includes('text/html') || contentType.includes('application/json')
}

function maintenanceResponse(expectedHost, status = 503) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TradieKite Business temporarily unavailable</title></head><body><main><h1>TradieKite Business is temporarily unavailable</h1><p>We could not reach the Business Panel service on ${expectedHost}. Please try again shortly.</p><p><a href="/dashboard">Try again</a></p></main></body></html>`
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store, max-age=0',
    },
  })
}

export function createDevSitesHandler(fetcher = fetch) {
  return async function handle(request, env) {
    const expectedHost = (env.EXPECTED_HOST || '').trim().toLowerCase()
    const originSecret = (env.PANEL_ORIGIN_SECRET || '').trim()
    if (!expectedHost || !env.PANEL_ORIGIN_URL || originSecret.length < 32) {
      return maintenanceResponse(expectedHost || 'dev-sites.tradiekite.com.au', 503)
    }

    let originUrl
    try {
      originUrl = parseOrigin(env.PANEL_ORIGIN_URL, 'PANEL_ORIGIN_URL')
    } catch {
      return maintenanceResponse(expectedHost, 503)
    }

    const incoming = new URL(request.url)
    if (incoming.protocol !== 'https:' || incoming.hostname.toLowerCase() !== expectedHost) {
      return new Response(JSON.stringify({ error: 'Not found', code: 'NOT_FOUND' }), {
        status: 404,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      })
    }

    const allowedRedirectOrigins = new Set([
      `https://${expectedHost}`,
      ...(env.ALLOWED_REDIRECT_ORIGINS
        ? String(env.ALLOWED_REDIRECT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean)
        : []),
    ])

    // Construct upstream URL strictly from fixed origin + path + search (never trust client host).
    const upstreamUrl = new URL(incoming.pathname + incoming.search, originUrl)
    const upstreamHeaders = new Headers(request.headers)
    for (const h of STRIP_REQUEST_HEADERS) upstreamHeaders.delete(h)
    upstreamHeaders.set('x-forwarded-host', expectedHost)
    upstreamHeaders.set('x-forwarded-proto', 'https')
    upstreamHeaders.set('x-panel-origin-secret', originSecret)

    let upstream
    try {
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
      upstream = await fetcher(upstreamUrl.toString(), {
        method: request.method,
        headers: upstreamHeaders,
        body: hasBody ? request.body : undefined,
        redirect: 'manual',
      })
    } catch {
      return maintenanceResponse(expectedHost, 503)
    }

    const responseHeaders = new Headers(upstream.headers)
    // Never leak internal origin secrets or upstream server hints.
    responseHeaders.delete('x-panel-origin-secret')

    const location = responseHeaders.get('location')
    if (location && !isAllowedLocation(location, allowedRedirectOrigins)) {
      return maintenanceResponse(expectedHost, 502)
    }

    if (shouldBypassCache(incoming.pathname, upstream.status, responseHeaders)) {
      responseHeaders.set('cache-control', 'private, no-store, max-age=0')
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    })
  }
}

const worker = {
  fetch: createDevSitesHandler(),
}

export default worker
