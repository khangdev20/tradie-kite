'use client'

import { AccountMenu } from '../components/shell/AccountMenu'
import { Button } from '../components/ui/button'
import { useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getPanelSession, onPanelSessionChange, PanelApiError, type PanelSession } from '../lib/api'
import { panelWorkspace } from '../lib/workspace'

const SessionContext = createContext<PanelSession | null>(null)
const SessionActionsContext = createContext<{
  signOut: () => Promise<void>
  signingOut: boolean
  notice: string
} | null>(null)

const ownerRoutes = ['/dashboard/payments', '/dashboard/reports', '/dashboard/plan', '/dashboard/templates/buy']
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
  if (!path || path === '/' || path === '/sign-in' || path === '/request' || path.startsWith('/request/')) return children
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
      // Only the browser-facing Core endpoint can renew the browser cookie.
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

  // Resolve session once on mount / auth events — not on every route change.
  // Defer the first refresh so setState is not called synchronously inside the effect
  // (react-hooks/set-state-in-effect) while keeping the same refresh + clear behaviour.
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
    && ownerRoutes.some((route) => path === route || path.startsWith(`${route}/`))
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

  const signOutButton = (
    <Button variant="panelSecondary" type="button" disabled={signingOut}
      onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</Button>
  )

  if (!session || status !== 'ready' || restricted || websiteDeferred) {
    const forbidden = status === 'forbidden' || restricted
    return (
      <main className="panel-main panel-auth-state">
        <h1 ref={stateHeading} tabIndex={-1} className="panel-h1">
          {websiteDeferred
            ? 'Website Add-on is not enabled'
            : forbidden
              ? 'You don’t have access'
              : status === 'unavailable'
                ? 'Can’t check your session'
                : 'Checking your session'}
        </h1>
        {websiteDeferred && (
          <>
            <p className="panel-sub">
              Your Business Panel runs independently without a website. Use Enquiries, Customers, Schedule, Quotes, and Payments from your dashboard.
            </p>
            <Button variant="panelSecondary" className="panel-auth-link" asChild>
              <a href="/dashboard">Back to overview</a>
            </Button>
          </>
        )}
        {!websiteDeferred && forbidden && (
          <>
            <p className="panel-sub">{restricted ? 'Only the business owner can open this page.' : 'Ask your business owner for manager access.'}</p>
            {restricted ? <Button variant="panelSecondary" className="panel-auth-link" asChild><a href="/dashboard">Back to overview</a></Button> : signOutButton}
          </>
        )}
        {!websiteDeferred && status === 'unavailable' && (
          <>
            <p className="panel-sub">TradieKite couldn’t confirm your access. Check your connection and try again.</p>
            <Button variant="panel" type="button" onClick={() => void refresh(true)}>Try again</Button>
          </>
        )}
        {!websiteDeferred && status === 'loading' && !restricted && <p role="status" className="panel-sub">Checking whether you can open the Business panel…</p>}
        {notice && <p role="alert" className="panel-sub">{notice}</p>}
      </main>
    )
  }

  const { name, initials, meta } = panelWorkspace(session)
  const account = { name, initials, meta }

  return (
    <SessionContext.Provider value={session} key={identityKey}>
      <SessionActionsContext.Provider value={actions}>
        <div className="flex h-dvh flex-col overflow-hidden">
          {standalonePreview && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-b border-[var(--border)] bg-[var(--base)] px-4 py-2">
              {notice ? <p role="alert" className="mr-auto text-[13px] text-[var(--warning-text)]">{notice}</p> : null}
              <AccountMenu
                account={account}
                options={[{ name: "Business overview", initials, href: "/dashboard" }]}
                onSignOut={() => { void signOut() }}
                signingOut={signingOut}
              />
            </div>
          )}
          <div ref={container} className="min-h-0 flex-1 overflow-hidden">{children}</div>
        </div>
      </SessionActionsContext.Provider>
    </SessionContext.Provider>
  )
}
