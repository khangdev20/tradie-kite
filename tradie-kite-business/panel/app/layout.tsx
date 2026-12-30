import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { Providers } from './providers'
import { PanelSessionGate } from './panel-session'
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
  themeColor: '#104B38',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <PanelSessionGate urls={{
            coreAuthUrl: env.CORE_AUTH_URL.replace(/\/$/, ''),
            webOrigin: new URL(webAppUrl).origin,
            panelOrigin: new URL(env.PANEL_URL ?? 'http://localhost:4200').origin,
          }}>
            {children}
          </PanelSessionGate>
        </Providers>
      </body>
    </html>
  )
}
