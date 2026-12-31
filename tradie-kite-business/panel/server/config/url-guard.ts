import { z } from 'zod'

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

export function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '0.0.0.0' || h.startsWith('127.')
}

export function isPrivateIpHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const match = IPV4_RE.exec(h)
  if (!match) return h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')
  const [a, b] = [Number(match[1]), Number(match[2])]
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

export function isForbiddenProductionHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '')
  return (
    isLoopbackHost(h)
    || isPrivateIpHost(h)
    || h === 'tradiemate.com.au'
    || h.endsWith('.tradiemate.com.au')
    || h.endsWith('.run.app')
  )
}

export function strictAppUrlSchema(opts: { local: boolean; requiredPath?: string }) {
  return z.string().trim().url().superRefine((raw, ctx) => {
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid URL' })
      return
    }
    if (url.username || url.password) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'URL must not contain credentials' })
    }
    if (url.search || url.hash) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'URL must not contain query or fragment' })
    }
    const normalizedPath = url.pathname.replace(/\/$/, '')
    if (opts.requiredPath !== undefined && normalizedPath !== opts.requiredPath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: opts.requiredPath ? `URL path must be ${opts.requiredPath}` : 'URL must not include a path',
      })
    }
    if (opts.local) {
      const ok = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopbackHost(url.hostname))
      if (!ok) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected HTTPS or a loopback development URL' })
      }
      return
    }
    if (url.protocol !== 'https:') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected an HTTPS URL in production' })
    }
    if (url.port && url.port !== '443') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Unexpected non-standard port in production URL' })
    }
    if (isForbiddenProductionHost(url.hostname)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Forbidden host in production URL (loopback, private IP, legacy domain, or *.run.app)',
      })
    }
  })
}
