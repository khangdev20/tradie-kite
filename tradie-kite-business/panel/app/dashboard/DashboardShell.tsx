'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { Bell, Clock, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NewJobForm } from '../../components/new-job'
import { AccountMenu } from '../../components/shell/AccountMenu'
import { CommandSearch, type CommandSearchItem } from '../../components/shell/CommandSearch'
import { PanelSidebar, type PanelNavGroup } from '../../components/shell/PanelSidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../../components/ui/breadcrumb'
import { SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '../../components/ui/sidebar'
import { usePanelSession, usePanelSessionActions } from '../panel-session'
import { panelWorkspace } from '../../lib/workspace'
import { editorHref, webHomeHref } from './_links'

// Only offer actions backed by business data. The server independently enforces access.
// Per ADR-0173 and ADR-0182, the standalone Business Panel omits the Website Add-on group unless
// the add-on is explicitly enabled for this deployment and entitled for the organisation.
function panelNavigation(owner: boolean, showWebsite: boolean): PanelNavGroup[] {
  const groups: PanelNavGroup[] = [
    {
      label: 'Operations',
      items: [
        { label: 'Overview', href: '/dashboard', icon: 'home' },
        { label: 'Enquiries', href: '/dashboard/enquiries', icon: 'message' },
        {
          label: 'Customers',
          href: '/dashboard/customers',
          icon: 'users',
          children: [
            { label: 'Directory', href: '/dashboard/customers' },
            { label: 'Reviews', href: '/dashboard/reviews' },
            { label: 'Repeat work', href: '/dashboard/insights/repeat' },
          ],
        },
        { label: 'Schedule', href: '/dashboard/schedule', icon: 'calendar' },
        { label: 'Quotes', href: '/dashboard/quotes', icon: 'document' },
        { label: 'Compliance', href: '/dashboard/compliance', icon: 'shield' },
      ],
    },
  ]

  if (owner) {
    groups.push({
      label: 'Finance & Growth',
      items: [
        { label: 'Payments', href: '/dashboard/payments', icon: 'receipt' },
        {
          label: 'Reports',
          href: '/dashboard/reports',
          icon: 'chart',
          children: [
            { label: 'BAS & GST', href: '/dashboard/reports' },
            { label: 'Insights & Digest', href: '/dashboard/insights' },
            { label: 'Monday Digest', href: '/dashboard/digest' },
          ],
        },
      ],
    })
  } else {
    groups.push({
      label: 'Collections',
      items: [{ label: 'Receivables', href: '/dashboard/payments', icon: 'receipt' }],
    })
  }

  groups.push({
    label: 'Workspace',
    items: [
      { label: 'Team & Licences', href: '/dashboard/team', icon: 'users' },
      { label: 'SMS & Automations', href: '/dashboard/settings/sms', icon: 'sms' },
      ...(owner ? [{ label: 'Settings', href: '/dashboard/settings', icon: 'settings' as const }] : []),
    ],
  })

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

function commandItems(owner: boolean, showWebsite: boolean): CommandSearchItem[] {
  const items: CommandSearchItem[] = [
    { id: 'action-new-job', label: 'New job', group: 'Action', keywords: 'create add book job', actionId: 'new-job' },
    { id: 'page-overview', label: 'Overview', group: 'Operations', keywords: 'home dashboard today', href: '/dashboard' },
    { id: 'page-enquiries', label: 'Enquiries & Missed Calls', group: 'Operations', keywords: 'inbox leads calls', href: '/dashboard/enquiries' },
    { id: 'page-customers', label: 'Customers Directory', group: 'Operations', keywords: 'clients csv import', href: '/dashboard/customers' },
    { id: 'page-schedule', label: 'Schedule', group: 'Operations', keywords: 'calendar crew dispatch chronokit', href: '/dashboard/schedule' },
    { id: 'page-quotes', label: 'Quotes & Price Book', group: 'Operations', keywords: 'estimates drafts kits', href: '/dashboard/quotes' },
    { id: 'page-reviews', label: 'Reviews', group: 'Operations', keywords: 'ratings feedback reply', href: '/dashboard/reviews' },
    { id: 'page-repeat', label: 'Repeat work', group: 'Operations', keywords: 'follow up maintenance due', href: '/dashboard/insights/repeat' },
    { id: 'page-compliance', label: 'Compliance & Licences', group: 'Operations', keywords: 'insurance verified share qr', href: '/dashboard/compliance' },
  ]

  if (owner) {
    items.push(
      { id: 'page-payments', label: 'Payments & Invoices', group: 'Finance & Growth', keywords: 'invoices cash owed overdue', href: '/dashboard/payments' },
      { id: 'page-reports', label: 'Reports & BAS', group: 'Finance & Growth', keywords: 'revenue gst tax quarterly', href: '/dashboard/reports' },
      { id: 'page-insights', label: 'Insights & Profitability', group: 'Finance & Growth', keywords: 'margin suburbs profit service', href: '/dashboard/insights' },
      { id: 'page-digest', label: 'Monday Morning Digest', group: 'Finance & Growth', keywords: 'weekly briefing summary priorities', href: '/dashboard/digest' },
    )
  } else {
    items.push(
      { id: 'page-receivables', label: 'Field Receivables', group: 'Collections', keywords: 'unpaid overdue balances collect', href: '/dashboard/payments' },
    )
  }

  items.push(
    {
      id: 'page-team',
      label: 'Team & Licences',
      group: 'Workspace',
      keywords: 'crew staff invite join code role licences permissions',
      href: '/dashboard/team',
    },
    {
      id: 'page-sms',
      label: 'SMS & Automations',
      group: 'Workspace',
      keywords: 'missed call stop guardrails sms',
      href: '/dashboard/settings/sms',
    },
  )

  if (owner) {
    items.push({
      id: 'page-settings',
      label: 'Settings & Activity Log',
      group: 'Workspace',
      keywords: 'invoice terms due days audit activity security session abn',
      href: '/dashboard/settings',
    })
  }

  if (showWebsite) {
    items.push(
      { id: 'page-sites', label: 'Sites', group: 'Website', href: '/sites' },
      { id: 'page-edit-site', label: 'Edit site', group: 'Website', href: editorHref },
      { id: 'page-templates', label: 'Templates', group: 'Website', href: '/dashboard/templates/store' },
      ...(owner ? [{ id: 'page-domain', label: 'Domain', group: 'Website', href: '/dashboard/domain' }] : []),
      { id: 'page-traffic', label: 'Traffic', group: 'Website', href: '/dashboard/traffic' },
    )
  }

  return items
}

const routeTitles: Record<string, { label: string; group: string }> = {
  '/dashboard': { label: 'Overview', group: 'Operations' },
  '/dashboard/enquiries': { label: 'Enquiries', group: 'Operations' },
  '/dashboard/customers': { label: 'Customers', group: 'Operations' },
  '/dashboard/schedule': { label: 'Schedule', group: 'Operations' },
  '/dashboard/quotes': { label: 'Quotes', group: 'Operations' },
  '/dashboard/compliance': { label: 'Compliance', group: 'Operations' },
  '/dashboard/reviews': { label: 'Reviews', group: 'Operations' },
  '/dashboard/insights/repeat': { label: 'Repeat work', group: 'Operations' },
  '/dashboard/payments': { label: 'Payments', group: 'Finance & Growth' },
  '/dashboard/reports': { label: 'Reports & BAS', group: 'Finance & Growth' },
  '/dashboard/settings/sms': { label: 'SMS & Automations', group: 'Workspace' },
  '/dashboard/digest': { label: 'Monday Digest', group: 'Finance & Growth' },
  '/dashboard/insights': { label: 'Insights & Digest', group: 'Finance & Growth' },
  '/dashboard/insights/crew': { label: 'Crew insights', group: 'Sample' },
  '/dashboard/insights/leads': { label: 'Lead insights', group: 'Sample' },
  '/dashboard/integrations': { label: 'Integrations', group: 'Sample' },
  '/dashboard/plan': { label: 'Plan', group: 'Sample' },
  '/dashboard/settings': { label: 'Settings & Activity', group: 'Workspace' },
  '/dashboard/sms': { label: 'SMS Templates', group: 'Sample' },
  '/dashboard/team': { label: 'Team & Licences', group: 'Workspace' },
  '/sites': { label: 'Sites', group: 'Website' },
  '/edit-site': { label: 'Edit site', group: 'Website' },
  '/dashboard/domain': { label: 'Domain', group: 'Website' },
  '/dashboard/traffic': { label: 'Traffic', group: 'Website' },
  '/dashboard/templates': { label: 'Templates', group: 'Website' },
  '/dashboard/templates/store': { label: 'Templates', group: 'Website' },
  '/dashboard/templates/preview': { label: 'Template preview', group: 'Website' },
  '/dashboard/templates/buy': { label: 'Template purchase', group: 'Website' },
}

function DesktopSidebarToggle() {
  const { open, toggleSidebar } = useSidebar()
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
      aria-expanded={open}
      aria-controls="panel-sidebar"
      className="hidden size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 outline-none hover:bg-surface-container hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25 md:inline-flex"
    >
      {open ? (
        <PanelLeftClose className="size-[18px]" aria-hidden="true" />
      ) : (
        <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
      )}
    </button>
  )
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const session = usePanelSession()
  const { signOut, signingOut, notice } = usePanelSessionActions()
  const pathname = usePathname()
  const [newJobOpen, setNewJobOpen] = useState(false)

  const isOwner = session.role === 'owner'
  const showWebsite = session.websiteAddonEnabled === true && session.hasWebsitePlan === true
  const groups = panelNavigation(isOwner, showWebsite)
  const searchItems = commandItems(isOwner, showWebsite)
  const workspace = panelWorkspace(session)
  const current = session.role === 'manager' && pathname === '/dashboard/payments'
    ? { label: 'Field Receivables', group: 'Collections' }
    : routeTitles[pathname] ?? { label: 'Business Panel', group: 'Workspace' }

  return (
    <SidebarProvider defaultOpen={false} className="min-h-dvh bg-background">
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
        onNewJob={() => setNewJobOpen(true)}
      />

      <SidebarInset className="min-w-0 flex-1 overflow-x-clip bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger
              className="size-11 shrink-0 rounded-lg border border-border bg-background text-muted-foreground hover:bg-surface-container hover:text-foreground md:hidden"
              aria-label="Menu"
            />
            <DesktopSidebarToggle />
            <CommandSearch
              variant="topbar"
              items={searchItems}
              onAction={(actionId) => {
                if (actionId === 'new-job') setNewJobOpen(true)
              }}
            />
            <Breadcrumb className="ml-2 hidden min-w-0 lg:flex">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem>
                  <BreadcrumbLink asChild className="text-muted-foreground hover:text-foreground">
                    <Link href="/dashboard">{current.group}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="truncate font-semibold text-foreground">
                    {current.label}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground xl:inline-flex">
              <Clock className="size-3.5" aria-hidden="true" />
              <span>{session.timezone ?? 'Australia/Brisbane'}</span>
            </span>
            <Link
              href="/dashboard#attention"
              aria-label="Needs attention notifications"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-container/60 text-muted-foreground transition-colors duration-150 outline-none hover:bg-surface-container hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25"
            >
              <Bell className="size-[18px]" aria-hidden="true" />
            </Link>
            <AccountMenu
              account={workspace}
              align="end"
              side="bottom"
              onSignOut={() => { void signOut() }}
              signingOut={signingOut}
            />
          </div>
        </header>

        {notice && (
          <div
            role="alert"
            className="border-b border-warning/25 bg-warning-container px-4 py-2.5 text-sm text-warning-container-foreground sm:px-6"
          >
            {notice}
          </div>
        )}

        <div id="panel-main" className="flex min-w-0 flex-1 flex-col bg-background">
          {children}
        </div>
      </SidebarInset>

      {newJobOpen && <NewJobForm onClose={() => setNewJobOpen(false)} />}
    </SidebarProvider>
  )
}
