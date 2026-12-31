'use client'

import { useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import {
  DashboardLinksProvider,
  type SidebarGroup,
  DashLayout,
  isOsPanelRoute,
} from '@tradiemate/ui'
import { AccountMenu } from '../../components/shell/AccountMenu'
import { PanelSidebar } from '../../components/shell/PanelSidebar'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { panelWorkspace } from '../../lib/workspace'
import { editorHref, webHomeHref } from './_links'

// Only offer actions backed by business data. The server independently enforces access.
// Per ADR-0173, the standalone Business Panel omits the Website Add-on group unless
// the add-on is explicitly enabled for this deployment and entitled for the organisation.
function panelNavigation(owner: boolean, showWebsite: boolean): SidebarGroup[] {
  const groups: SidebarGroup[] = [
    { label: 'Work', items: [
      { label: 'Overview', href: '/dashboard', icon: 'home' },
      { label: 'Enquiries', href: '/dashboard/enquiries', icon: 'message' },
      { label: 'Customers', href: '/dashboard/customers', icon: 'users' },
      { label: 'Schedule', href: '/dashboard/schedule', icon: 'calendar' },
      { label: 'Quotes', href: '/dashboard/quotes', icon: 'document' },
      { label: 'Reviews', href: '/dashboard/reviews', icon: 'star' },
    ] },
  ]
  if (owner) groups.push({ label: 'Money', items: [
    { label: 'Payments', href: '/dashboard/payments', icon: 'receipt' },
    { label: 'Reports', href: '/dashboard/reports', icon: 'chart' },
  ] })
  if (showWebsite) {
    groups.push({ label: 'Website', items: [
      { label: 'Sites', href: '/sites', icon: 'globe' },
      { label: 'Edit site', href: editorHref, icon: 'pen' },
      { label: 'Templates', href: '/dashboard/templates/store', icon: 'window' },
      ...(owner ? [{ label: 'Domain', href: '/dashboard/domain', icon: 'globe' as const }] : []),
      { label: 'Traffic', href: '/dashboard/traffic', icon: 'chart' },
    ] })
  }
  return groups
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const [portalHost, setPortalHost] = useState<HTMLDivElement | null>(null)
  const showWebsite = session.websiteAddonEnabled === true && session.hasWebsitePlan === true
  const groups = panelNavigation(session.role === 'owner', showWebsite)
  // Every administrative destination in the sidebar shares one shell.
  // Keep the comfortable density for standalone samples and template previews.
  const inNavigation = groups.some(group => group.items.some(item => item.href === pathname))
  const density = inNavigation || isOsPanelRoute(pathname) ? 'os' : 'comfortable'
  const workspace = panelWorkspace(session)
  const accountMenu = (
    <AccountMenu
      account={workspace}
      align={density === 'os' ? 'start' : 'end'}
      onSignOut={() => { void signOut() }}
      signingOut={signingOut}
    />
  )

  return (
    <DashboardLinksProvider editorHref={editorHref} backHref={webHomeHref}>
      <div className={inNavigation ? 'panel-work h-full' : 'h-full'} data-editor={pathname === editorHref || undefined}>
        <DashLayout
          density={density}
          header={
            <>
              {/* Keep the sheet in the route's density and colour scope. */}
              <div className="contents" ref={setPortalHost} />
              {density === 'comfortable' && (
                <header className="flex min-h-12 shrink-0 items-center justify-end border-b border-tm-hairline-strong bg-tm-surface px-4 py-1.5 sm:px-6">
                  {accountMenu}
                </header>
              )}
              {notice && (
                <p role="alert" className={density === 'os'
                  ? 'shrink-0 border-b border-tm-os-line bg-tm-warn-tint px-5 py-2 text-[13px] text-tm-warn-text'
                  : 'shrink-0 border-b border-tm-hairline bg-tm-warn-tint px-4 py-2 text-tm-small text-tm-warn-text sm:px-6'}
                >
                  {notice}
                </p>
              )}
            </>
          }
          sidebar={
            <PanelSidebar
              groups={groups}
              pathname={pathname}
              backHref={webHomeHref}
              density={density}
              container={portalHost}
              accountMenu={accountMenu}
            />
          }
        >
          {children}
        </DashLayout>
      </div>
    </DashboardLinksProvider>
  )
}
