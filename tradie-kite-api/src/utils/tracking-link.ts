import { customerWebOrigin } from '../config/integrations'

// Fragments stay out of HTTP paths, access logs and referrers.
export function customerUrl(path: '/track/live' | '/review', fragment: string): string {
  const url = new URL(path, customerWebOrigin())
  url.hash = fragment
  return url.href
}
