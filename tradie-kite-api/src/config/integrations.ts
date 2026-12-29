import { z } from 'zod'
import { AppError } from '../utils/errors'
import { env } from './env'

// Never put a customer's private link or an OAuth code on a guessed host.
export function configuredUrl(value: string | undefined, production: boolean): URL | undefined {
  if (!value) return
  let url: URL
  try { url = new URL(value) } catch { return }
  if (url.username || url.password || url.search || url.hash) return
  const loopback = /^(?:localhost\.?|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)$/.test(url.hostname)
  if (production && loopback) return
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback && !production)) return
  return url
}

export function customerWebOrigin(production = env.NODE_ENV === 'production') {
  const url = configuredUrl(env.WEB_APP_URL, production)
  if (!url || url.pathname !== '/') {
    throw new AppError('Customer sharing is not configured.', 503, 'WEB_URL_REQUIRED')
  }
  return url.origin
}

export function xeroCredentials(allowTest = env.NODE_ENV === 'test') {
  const clientId = env.XERO_CLIENT_ID?.trim()
  const secret = env.XERO_CLIENT_SECRET?.trim()
  const placeholder = /^(?:op:\/\/|your[-_]|dummy|placeholder|changeme|mock|replace[-_]|example|<)/i
  if (!clientId || !secret || placeholder.test(clientId) || placeholder.test(secret) ||
    (!allowTest && [clientId, secret].some(value => /^test[-_]/i.test(value)))) {
    throw new AppError('Xero is not configured for this environment.', 503, 'XERO_NOT_CONFIGURED')
  }
  return { clientId, secret }
}

export function xeroRedirectUri(production = env.NODE_ENV === 'production') {
  const redirect = configuredUrl(env.XERO_REDIRECT_URI, production)
  if (!redirect || !['/integrations/xero/callback', '/api/v1/integrations/xero/callback'].includes(redirect.pathname)) {
    throw new AppError('Xero callback is not configured.', 503, 'XERO_CALLBACK_REQUIRED')
  }
  return redirect.href
}

const code = z.string().trim().min(1).max(32).refine(value => !value.startsWith('<'))
const mapping = z.object({ sales: code, expenses: code, bank: code })

export function accountCodes(tenantId: string) {
  // Never assume the same chart of accounts across customers.
  try {
    const configuration = JSON.parse(process.env.XERO_ACCOUNTS_JSON || '{}')
    return mapping.parse(configuration[tenantId])
  } catch {
    throw new AppError('Account mapping required.', 503, 'XERO_ACCOUNT_MAPPING')
  }
}
