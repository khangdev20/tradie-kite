'use client'

import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ShieldAlert } from 'lucide-react'
import { AccountMenu } from '../components/shell/AccountMenu'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '../components/ui/card'
import { Skeleton } from '../components/ui/skeleton'
import { getPanelSession, onPanelSessionChange, PanelApiError, type PanelSession } from '../lib/api'
import { panelWorkspace } from '../lib/workspace'

const SessionContext = createContext<PanelSession | null>(null)
const SessionActionsContext = createContext<{
  signOut: () => Promise<void>
  signingOut: boolean
  notice: string
} | null>(null)

const ownerRoutes = ['/dashboard/reports', '/dashboard/digest', '/dashboard/plan', '/dashboard/templates/buy']
const ownerExactRoutes = ['/dashboard/insights', '/dashboard/settings']
const websiteAddonRoutes = ['/sites', '/edit-site', '/dashboard/domain', '/dashboard/templates', '/dashboard/traffic']

export function usePanelSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('Panel session is unavailable')
  return session
}

export function usePanelSessionActions() {
  const actions = useContext(SessionActionsContext)
  if (!actions) throw new Error('Panel session actions are unavailable')
  return actions
}

type AuthUrls = { coreAuthUrl: string; webOrigin: string; panelOrigin: string }
type GateStatus = 'loading' | 'ready' | 'unavailable' | 'forbidden'

function signInUrl(urls: AuthUrls) {
  const url = new URL('/sign-in', urls.webOrigin)
  const rawPath = window.location.pathname
  const isDeferredWebsitePath = websiteAddonRoutes.some((route) => rawPath === route || rawPath.startsWith(`${route}/`))
    || rawPath === '/site-preview'
  const safePath = !isDeferredWebsitePath && /^\/dashboard(?:\/[a-z0-9-]+)*\/?$/.test(rawPath)
    ? rawPath
    : '/dashboard'
  const target = new URL(safePath, urls.panelOrigin)
  const incoming = new URLSearchParams(window.location.search)
  incoming.delete('return_to')
  const qs = incoming.toString()
  if (qs && safePath === rawPath) target.search = `?${qs}`
  url.searchParams.set('return_to', target.href)
  return url.href
}

export function PanelSessionGate({ children, urls }: { children: ReactNode; urls: AuthUrls }) {
  const path = usePathname()
  if (!path || path === '/' || path === '/sign-in' || path === '/sms/unsubscribe' || path === '/request' || path.startsWith('/request/')) return children
  return <ProtectedPanel path={path} urls={urls}>{children}</ProtectedPanel>
}

function ProtectedPanel({ children, path, urls }: { children: ReactNode; path: string; urls: AuthUrls }) {
  const { coreAuthUrl, webOrigin, panelOrigin } = urls
  const queries = useQueryClient()
  const [session, setSession] = useState<PanelSession | null>(null)
  const [status, setStatus] = useState<GateStatus>('loading')
  const [notice, setNotice] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const lastIdentity = useRef('')
  const requestId = useRef(0)
  const container = useRef<HTMLDivElement>(null)
  const stateHeading = useRef<HTMLHeadingElement>(null)
  const standalonePreview = path === '/site-preview'

  const refresh = useCallback(async (blocking = false, conflict = false) => {
    const id = ++requestId.current
    if (blocking) {
      setSession(null)
      setStatus('loading')
    }
    if (conflict) setNotice('Your active profile changed. Check the current business before trying again.')

    try {
      const renewal = await fetch(coreAuthUrl + '/get-session', {
        credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(8_000),
      })
      if (!renewal.ok) throw new PanelApiError('Session check unavailable', renewal.status)
      const next = await getPanelSession()
      if (requestId.current !== id) return
      const identity = `${next.accountId}:${next.orgId}:${next.profileId}:${next.role}`
      if (lastIdentity.current && lastIdentity.current !== identity) queries.clear()
      lastIdentity.current = identity
      setSession(next)
      setStatus('ready')
    } catch (error) {
      if (requestId.current !== id) return
      queries.clear()
      lastIdentity.current = ''
      setSession(null)
      if (error instanceof PanelApiError && error.status === 401) {
        window.location.replace(signInUrl({ coreAuthUrl, webOrigin, panelOrigin }))
      } else {
        setStatus(error instanceof PanelApiError && error.code === 'FORBIDDEN_ROLE' ? 'forbidden' : 'unavailable')
      }
    }
  }, [coreAuthUrl, panelOrigin, queries, webOrigin])

  useEffect(() => {
    let cancelled = false
    const requests = requestId
    queueMicrotask(() => {
      if (!cancelled) void refresh(true)
    })
    const restore = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', restore)
    const timer = window.setInterval(restore, 15 * 60 * 1000)
    const unsubscribe = onPanelSessionChange((conflict) => { void refresh(true, conflict) })
    return () => {
      cancelled = true
      requests.current += 1
      document.removeEventListener('visibilitychange', restore)
      window.clearInterval(timer)
      unsubscribe()
    }
  }, [refresh])

  const restricted = !!session && session.role === 'manager'
    && (ownerRoutes.some((route) => path === route || path.startsWith(`${route}/`))
      || ownerExactRoutes.includes(path))
  const websiteDeferred = !!session && session.websiteAddonEnabled === false
    && websiteAddonRoutes.some((route) => path === route || path.startsWith(`${route}/`))
  const identityKey = session && `${session.accountId}:${session.orgId}:${session.profileId}:${session.role}`

  useEffect(() => {
    if (!identityKey || restricted || websiteDeferred || status !== 'ready') {
      if (status !== 'loading' || restricted || websiteDeferred) stateHeading.current?.focus()
      return
    }
    const heading = container.current?.querySelector('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus()
    }
  }, [identityKey, path, restricted, status, websiteDeferred])

  const signOut = useCallback(async () => {
    setSigningOut(true)
    setNotice('')
    try {
      const response = await fetch(coreAuthUrl + '/sign-out', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: '{}', signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok && response.status !== 401) throw new Error('Sign-out unavailable')
      ++requestId.current
      queries.clear()
      lastIdentity.current = ''
      setSession(null)
      setStatus('loading')
      window.location.replace(signInUrl(urls))
    } catch {
      setNotice('Couldn’t sign out. Try again.')
      setSigningOut(false)
    }
  }, [coreAuthUrl, queries, urls])

  const actions = useMemo(
    () => ({ signOut, signingOut, notice }),
    [notice, signOut, signingOut],
  )

  if (!session || status !== 'ready' || restricted || websiteDeferred) {
    const forbidden = status === 'forbidden' || restricted
    const headingText = websiteDeferred
      ? 'Website Add-on is not enabled'
      : forbidden
        ? 'You don’t have access'
        : status === 'unavailable'
          ? 'Can’t check your session'
          : 'Checking your session'

    return (
      <main className="flex min-h-dvh items-center justify-center bg-muted/30 px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              {forbidden && <ShieldAlert className="size-5 shrink-0 text-destructive" aria-hidden="true" />}
              {!forbidden && status === 'unavailable' && <AlertCircle className="size-5 shrink-0 text-destructive" aria-hidden="true" />}
              <h1 ref={stateHeading} tabIndex={-1} className="text-xl font-semibold tracking-tight leading-none">
                {headingText}
              </h1>
            </div>
            {websiteDeferred && (
              <CardDescription>
                Your Business Panel runs independently without a website. Use Enquiries, Customers, Schedule, Quotes, and Payments from your dashboard.
              </CardDescription>
            )}
            {!websiteDeferred && forbidden && (
              <CardDescription>
                {restricted ? 'Only the business owner can open this page.' : 'Ask your business owner for manager access.'}
              </CardDescription>
            )}
            {!websiteDeferred && status === 'unavailable' && (
              <CardDescription>
                TradieKite couldn’t confirm your access. Check your connection and try again.
              </CardDescription>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {!websiteDeferred && status === 'loading' && !restricted && (
              <div role="status" className="space-y-3">
                <p className="text-sm text-muted-foreground">Checking whether you can open the Business panel…</p>
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            )}
            {notice && (
              <Alert variant="destructive">
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap gap-2">
            {websiteDeferred && (
              <Button variant="outline" asChild>
                <Link href="/dashboard">Back to overview</Link>
              </Button>
            )}
            {!websiteDeferred && forbidden && (
              restricted ? (
                <Button variant="outline" asChild>
                  <Link href="/dashboard">Back to overview</Link>
                </Button>
              ) : (
                <Button variant="outline" type="button" disabled={signingOut} onClick={() => void signOut()}>
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </Button>
              )
            )}
            {!websiteDeferred && status === 'unavailable' && (
              <Button type="button" onClick={() => void refresh(true)}>
                Try again
              </Button>
            )}
          </CardFooter>
        </Card>
      </main>
    )
  }

  const { name, initials, meta } = panelWorkspace(session)
  const account = { name, initials, meta }

  return (
    <SessionContext.Provider value={session} key={identityKey}>
      <SessionActionsContext.Provider value={actions}>
        <div className="min-h-dvh">
          {standalonePreview && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-b bg-background px-4 py-2">
              {notice ? <p role="alert" className="mr-auto text-sm text-destructive">{notice}</p> : null}
              <AccountMenu
                account={account}
                align="end"
                side="bottom"
                fullWidth={false}
                options={[{ name: 'Business overview', initials, href: '/dashboard' }]}
                onSignOut={() => { void signOut() }}
                signingOut={signingOut}
              />
            </div>
          )}
          <div ref={container} className="min-w-0">{children}</div>
        </div>
      </SessionActionsContext.Provider>
    </SessionContext.Provider>
  )
}
