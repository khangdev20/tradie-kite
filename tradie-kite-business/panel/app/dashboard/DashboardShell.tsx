'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { AccountMenu } from '../../components/shell/AccountMenu'
import { PanelSidebar, type PanelNavGroup } from '../../components/shell/PanelSidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../../components/ui/breadcrumb'
import { Separator } from '../../components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '../../components/ui/sidebar'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { panelWorkspace } from '../../lib/workspace'
import { editorHref, webHomeHref } from './_links'

// Only offer actions backed by business data. The server independently enforces access.
// Per ADR-0173, the standalone Business Panel omits the Website Add-on group unless
// the add-on is explicitly enabled for this deployment and entitled for the organisation.
function panelNavigation(owner: boolean, showWebsite: boolean): PanelNavGroup[] {
  const groups: PanelNavGroup[] = [
    {
      label: 'Work',
      items: [
        { label: 'Overview', href: '/dashboard', icon: 'home' },
        { label: 'Enquiries', href: '/dashboard/enquiries', icon: 'message' },
        { label: 'Customers', href: '/dashboard/customers', icon: 'users' },
        { label: 'Schedule', href: '/dashboard/schedule', icon: 'calendar' },
        { label: 'Quotes', href: '/dashboard/quotes', icon: 'document' },
        { label: 'Repeat work', href: '/dashboard/insights/repeat', icon: 'repeat' },
        { label: 'Compliance', href: '/dashboard/compliance', icon: 'shield' },
        { label: 'Reviews', href: '/dashboard/reviews', icon: 'star' },
      ],
    },
  ]
  if (owner) {
    groups.push({
      label: 'Money',
      items: [
        { label: 'Payments', href: '/dashboard/payments', icon: 'receipt' },
        { label: 'Reports', href: '/dashboard/reports', icon: 'chart' },
      ],
    })
  } else {
    groups.push({ label: 'Money', items: [{ label: 'Receivables', href: '/dashboard/payments', icon: 'receipt' }] })
  }
  groups.push({ label: 'Settings', items: [
    { label: 'SMS & Automations', href: '/dashboard/settings/sms', icon: 'message' },
  ] })
  if (showWebsite) {
    groups.push({
      label: 'Website',
      items: [
        { label: 'Sites', href: '/sites', icon: 'globe' },
        { label: 'Edit site', href: editorHref, icon: 'pen' },
        { label: 'Templates', href: '/dashboard/templates/store', icon: 'window' },
        ...(owner ? [{ label: 'Domain', href: '/dashboard/domain', icon: 'globe' as const }] : []),
        { label: 'Traffic', href: '/dashboard/traffic', icon: 'chart' },
      ],
    })
  }
  return groups
}

const routeTitles: Record<string, { label: string; group?: string }> = {
  '/dashboard': { label: 'Overview', group: 'Work' },
  '/dashboard/enquiries': { label: 'Enquiries', group: 'Work' },
  '/dashboard/customers': { label: 'Customers', group: 'Work' },
  '/dashboard/schedule': { label: 'Schedule', group: 'Work' },
  '/dashboard/quotes': { label: 'Quotes', group: 'Work' },
  '/dashboard/compliance': { label: 'Compliance', group: 'Work' },
  '/dashboard/reviews': { label: 'Reviews', group: 'Work' },
  '/dashboard/payments': { label: 'Payments', group: 'Money' },
  '/dashboard/reports': { label: 'Reports', group: 'Money' },
  '/dashboard/digest': { label: 'Daily digest', group: 'Sample' },
  '/dashboard/insights': { label: 'Insights', group: 'Sample' },
  '/dashboard/insights/crew': { label: 'Crew insights', group: 'Sample' },
  '/dashboard/insights/leads': { label: 'Lead insights', group: 'Sample' },
  '/dashboard/insights/repeat': { label: 'Repeat work', group: 'Work' },
  '/dashboard/integrations': { label: 'Integrations', group: 'Sample' },
  '/dashboard/plan': { label: 'Plan', group: 'Sample' },
  '/dashboard/settings/sms': { label: 'SMS & Automations', group: 'Settings' },
  '/dashboard/settings': { label: 'Settings', group: 'Sample' },
  '/dashboard/sms': { label: 'SMS', group: 'Sample' },
  '/dashboard/team': { label: 'Team', group: 'Sample' },
  '/sites': { label: 'Sites', group: 'Website' },
  '/edit-site': { label: 'Edit site', group: 'Website' },
  '/dashboard/domain': { label: 'Domain', group: 'Website' },
  '/dashboard/traffic': { label: 'Traffic', group: 'Website' },
  '/dashboard/templates': { label: 'Templates', group: 'Website' },
  '/dashboard/templates/store': { label: 'Templates', group: 'Website' },
  '/dashboard/templates/preview': { label: 'Template preview', group: 'Website' },
  '/dashboard/templates/buy': { label: 'Template purchase', group: 'Website' },
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const showWebsite = session.websiteAddonEnabled === true && session.hasWebsitePlan === true
  const groups = panelNavigation(session.role === 'owner', showWebsite)
  const workspace = panelWorkspace(session)
  const current = session.role === 'manager' && pathname === '/dashboard/payments'
    ? { label: 'Receivables', group: 'Money' }
    : routeTitles[pathname] ?? { label: 'Business Panel' }

  const accountMenu = (
    <AccountMenu
      account={workspace}
      align="start"
      side="top"
      onSignOut={() => { void signOut() }}
      signingOut={signingOut}
    />
  )

  return (
    <SidebarProvider className="min-h-dvh">
      <a
        href="#panel-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>

      <PanelSidebar
        groups={groups}
        pathname={pathname}
        backHref={webHomeHref}
        accountMenu={accountMenu}
      />

      <SidebarInset className="min-w-0 flex-1 overflow-x-clip">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <SidebarTrigger className="-ml-1" aria-label="Menu" />
          <Separator orientation="vertical" className="mr-1 h-4" />
          <Breadcrumb>
            <BreadcrumbList>
              {pathname !== '/dashboard' && (
                <>
                  <BreadcrumbItem className="hidden sm:inline-flex">
                    <BreadcrumbLink asChild>
                      <Link href="/dashboard">Overview</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden sm:inline-flex" />
                </>
              )}
              <BreadcrumbItem>
                <BreadcrumbPage>{current.label}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>

        {notice && (
          <div
            role="alert"
            className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-6"
          >
            {notice}
          </div>
        )}

        <div id="panel-main" className="flex min-w-0 flex-1 flex-col">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
