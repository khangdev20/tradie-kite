import { redirect } from 'next/navigation'
import { env } from '../../../config/env'
import { webAppUrl } from '../../../config/web-url'

export const dynamic = 'force-dynamic'

export default function SignInPage() {
  const panelBase = env.PANEL_URL ?? (process.env.NODE_ENV !== 'production' ? 'http://localhost:4200' : '')
  if (!panelBase) throw new Error('PANEL_URL is required in production')
  const target = new URL('/sign-in', webAppUrl)
  target.searchParams.set('return_to', new URL('/dashboard', panelBase).href)
  redirect(target.href)
}
