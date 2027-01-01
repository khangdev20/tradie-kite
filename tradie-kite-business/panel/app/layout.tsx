import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { Providers } from './providers'
import { PanelSessionGate } from './panel-session'
import { TooltipProvider } from '../components/ui/tooltip'
import { env } from '../config/env'
import { webAppUrl } from '../config/web-url'

export const metadata: Metadata = {
  title: 'TradieKite Business',
  description: 'Manage customers, schedule jobs, and keep track of quotes and invoices.',
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16.png', sizes: '16x16', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
}

export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: ReactNode }) {
  const panelBase = env.PANEL_URL ?? (process.env.NODE_ENV !== 'production' ? 'http://localhost:4200' : '')
  if (!panelBase) throw new Error('PANEL_URL is required in production')
  return (
    <html lang="en">
      <body>
        <Providers>
          <TooltipProvider>
            <PanelSessionGate urls={{
              coreAuthUrl: env.CORE_AUTH_URL.replace(/\/$/, ''),
              webOrigin: new URL(webAppUrl).origin,
              panelOrigin: new URL(panelBase).origin,
            }}>
              {children}
            </PanelSessionGate>
          </TooltipProvider>
        </Providers>
      </body>
    </html>
  )
}
