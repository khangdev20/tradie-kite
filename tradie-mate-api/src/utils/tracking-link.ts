import { env } from '../config/env'

// Fragments stay out of HTTP paths, access logs and referrers.
export function customerUrl(path: '/track/live' | '/review', fragment: string): string {
  const url = new URL(path, env.WEB_APP_URL || 'https://tradiemate.com.au')
  url.hash = fragment
  return url.href
}
