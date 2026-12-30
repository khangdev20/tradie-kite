'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import {
  DashboardLinksProvider,
  DashboardShellHeader,
  AccountMenu,
  Sidebar,
  type SidebarGroup,
  DashLayout,
  isOsPanelRoute,
} from '@tradiemate/ui'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { panelWorkspace } from '../../lib/workspace'
import { editorHref, webHomeHref } from './_links'

// Only offer actions backed by business data. The server independently enforces access.
function panelNavigation(owner: boolean): SidebarGroup[] {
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
  groups.push({ label: 'Website', items: [
    { label: 'Sites', href: '/sites', icon: 'globe' },
    { label: 'Edit site', href: editorHref, icon: 'pen' },
    { label: 'Templates', href: '/dashboard/templates/store', icon: 'window' },
    { label: 'Domain', href: '/dashboard/domain', icon: 'globe' },
    { label: 'Traffic', href: '/dashboard/traffic', icon: 'chart' },
  ] })
  return groups
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const density = isOsPanelRoute(pathname) ? 'os' : 'comfortable'
  const groups = panelNavigation(session.role === 'owner')
  const isWork = groups.some(group => group.label !== 'Website' && group.items.some(item => item.href === pathname))
  const workspace = panelWorkspace(session)
  const account = { name: workspace.name, initials: workspace.initials, meta: workspace.meta }

  return (
    <DashboardLinksProvider editorHref={editorHref} backHref={webHomeHref}>
      <div className={isWork ? 'panel-work h-full' : 'h-full'}>
        <DashLayout
          density={density}
          header={
            <DashboardShellHeader
              account={account}
              onSignOut={() => { void signOut() }}
              signingOut={signingOut}
              notice={notice || undefined}
              density={density}
            />
          }
          sidebar={
            <Sidebar
              groups={groups}
              backHref={webHomeHref}
              density={density}
              workspace={workspace}
              accountMenu={
                <AccountMenu
                  account={account} align="start" className="[&>button]:w-full"
                  onSignOut={() => { void signOut() }} signingOut={signingOut}
                />
              }
            />
          }
        >
          {children}
        </DashLayout>
      </div>
    </DashboardLinksProvider>
  )
}