import { strictAppUrlSchema } from '../server/config/url-guard'

function resolveWebAppUrl(): string {
  const isLocal = process.env.NODE_ENV !== 'production'
  const raw = process.env.NEXT_PUBLIC_WEB_URL?.trim()
  if (raw) {
    const parsed = strictAppUrlSchema({ local: isLocal, requiredPath: '' }).safeParse(raw)
    if (!parsed.success) {
      throw new Error('Invalid NEXT_PUBLIC_WEB_URL')
    }
    return parsed.data
  }
  if (isLocal) return 'http://localhost:3001'
  throw new Error('NEXT_PUBLIC_WEB_URL is required in production')
}

export const webAppUrl = resolveWebAppUrl()
