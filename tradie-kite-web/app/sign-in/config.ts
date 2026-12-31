const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

function isLoopback(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '0.0.0.0' || h.startsWith('127.')
}

function isPrivateIp(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const m = IPV4_RE.exec(h)
  if (!m) return h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

function isForbiddenNonDevHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '')
  return (
    isLoopback(h)
    || isPrivateIp(h)
    || h === 'tradiemate.com.au'
    || h.endsWith('.tradiemate.com.au')
    || h.endsWith('.run.app')
  )
}

function httpUrl(value: string, dev: boolean): URL | null {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.hash || url.search) return null
    if (dev) {
      return url.protocol === 'https:' || (isLoopback(url.hostname) && url.protocol === 'http:') ? url : null
    }
    if (url.protocol !== 'https:') return null
    if (url.port && url.port !== '443') return null
    if (isForbiddenNonDevHost(url.hostname)) return null
    return url
  } catch {
    return null
  }
}

export function signInConfig() {
  const dev = process.env.NODE_ENV === 'development'
  const core = httpUrl(process.env.CORE_AUTH_URL ?? (dev ? 'http://localhost:3032/api/auth' : ''), dev)
  const web = httpUrl(process.env.WEB_APP_URL ?? (dev ? 'http://localhost:3001' : ''), dev)
  const panel = httpUrl(process.env.BUSINESS_PANEL_URL ?? (dev ? 'http://localhost:4200' : ''), dev)
  if (!core || !web || !panel || core.pathname.replace(/\/$/, '') !== '/api/auth') return null
  if (web.pathname !== '/' || panel.pathname !== '/') return null
  return {
    coreAuthUrl: `${core.origin}/api/auth`,
    coreApiUrl: core.origin,
    webOrigin: web.origin,
    panelOrigin: panel.origin,
  }
}

const DEFERRED_WEBSITE_PATHS = [
  '/sites',
  '/edit-site',
  '/site-preview',
  '/dashboard/domain',
  '/dashboard/templates',
  '/dashboard/traffic',
]

export function panelDestination(
  raw: string | string[] | undefined,
  panelOrigin: string,
  opts?: { websiteAddonEnabled?: boolean },
) {
  const fallback = new URL('/dashboard', panelOrigin).href
  if (typeof raw !== 'string' || !raw) return fallback
  try {
    const url = new URL(raw)
    if (url.origin !== panelOrigin || url.username || url.password) return fallback

    const path = url.pathname
    const websiteAddonEnabled = opts?.websiteAddonEnabled ?? (process.env.ENABLE_WEBSITE_ADDON === 'true')
    const isDeferredWebsite = DEFERRED_WEBSITE_PATHS.some((p) => path === p || path.startsWith(`${p}/`))
    if (!websiteAddonEnabled && isDeferredWebsite) return fallback

    const allowedPath = websiteAddonEnabled
      ? (/^\/(?:sites|edit-site|site-preview)\/?$/.test(path) || /^\/dashboard(?:\/[a-z0-9-]+)*\/?$/.test(path))
      : /^\/dashboard(?:\/[a-z0-9-]+)*\/?$/.test(path)
    if (!allowedPath) return fallback

    // Strip fragment and any nested return_to parameters (ADR-0177).
    const clean = new URL(path, panelOrigin)
    for (const [k, v] of url.searchParams.entries()) {
      if (k.toLowerCase() === 'return_to') continue
      clean.searchParams.append(k, v)
    }
    return clean.href
  } catch {
    return fallback
  }
}
