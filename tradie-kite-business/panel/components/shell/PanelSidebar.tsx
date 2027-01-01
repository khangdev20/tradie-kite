'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  PenSquare,
  Receipt,
  Repeat2,
  Settings,
  ShieldCheck,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '../ui/sidebar'

export type PanelNavIcon =
  | 'home'
  | 'message'
  | 'users'
  | 'calendar'
  | 'document'
  | 'shield'
  | 'star'
  | 'repeat'
  | 'receipt'
  | 'chart'
  | 'settings'
  | 'globe'
  | 'pen'
  | 'window'

export type PanelNavSubItem = {
  label: string
  href: string
}

export type PanelNavItem = {
  label: string
  href: string
  icon: PanelNavIcon
  badge?: number
  children?: PanelNavSubItem[]
}

export type PanelNavGroup = {
  label: string
  items: PanelNavItem[]
}

const iconMap: Record<PanelNavIcon, LucideIcon> = {
  home: LayoutDashboard,
  message: Inbox,
  users: Users,
  calendar: Calendar,
  document: FileText,
  shield: ShieldCheck,
  star: Star,
  receipt: Receipt,
  repeat: Repeat2,
  chart: BarChart3,
  settings: Settings,
  globe: Globe,
  pen: PenSquare,
  window: LayoutGrid,
}

type PanelSidebarProps = {
  groups: PanelNavGroup[]
  pathname: string
  backHref: string
}

export function PanelSidebar({ groups, pathname, backHref }: PanelSidebarProps) {
  const { setOpenMobile } = useSidebar()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  function isGroupOpen(item: PanelNavItem): boolean {
    if (expanded[item.href] !== undefined) return expanded[item.href]!
    if (!item.children?.length) return false
    return item.href === pathname || item.children.some(child => child.href === pathname)
  }

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-2.5">
        <div className="flex min-h-10 items-center justify-between gap-2">
          <Link
            href="/dashboard"
            onClick={() => setOpenMobile(false)}
            className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-md px-1.5 py-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25"
          >
            <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={26} height={26} unoptimized className="shrink-0" />
            <span className="truncate text-[15px] font-semibold tracking-tight text-sidebar-foreground group-data-[collapsible=icon]:hidden">
              TradieKite
            </span>
          </Link>
          <span className="shrink-0 rounded-sm border border-border bg-surface-container px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground group-data-[collapsible=icon]:hidden">
            AU
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2 py-2">
        <nav aria-label="Control panel" className="flex flex-1 flex-col gap-1">
          {groups.map(group => (
            <SidebarGroup key={group.label} className="px-1 py-1.5">
              <SidebarGroupLabel className="h-7 px-2 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {group.items.map(item => {
                    const hasChildren = !!item.children?.length
                    const childActive = item.children?.some(child => child.href === pathname) ?? false
                    const active = item.href === pathname
                    const open = isGroupOpen(item)
                    const ItemIcon = iconMap[item.icon]
                    const subId = `nav-sub-${item.href.replace(/[^a-z0-9]/gi, '-')}`

                    return (
                      <SidebarMenuItem key={item.href}>
                        <div className="flex items-center gap-0.5">
                          <SidebarMenuButton
                            asChild
                            isActive={active || (childActive && !open)}
                            tooltip={item.label}
                            className="min-h-11 rounded-md px-2.5 text-[13.5px] font-medium text-muted-foreground hover:bg-surface-container hover:text-foreground data-[active=true]:bg-primary-container data-[active=true]:font-semibold data-[active=true]:text-primary-container-foreground"
                          >
                            <Link
                              href={item.href}
                              aria-current={active ? 'page' : undefined}
                              onClick={() => setOpenMobile(false)}
                            >
                              <ItemIcon aria-hidden="true" className="size-4" />
                              <span>{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                          {hasChildren && (
                            <button
                              type="button"
                              aria-label={`${open ? 'Collapse' : 'Expand'} ${item.label}`}
                              aria-expanded={open}
                              aria-controls={subId}
                              onClick={() => setExpanded(prev => ({ ...prev, [item.href]: !open }))}
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 outline-none hover:bg-surface-container hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/25 group-data-[collapsible=icon]:hidden"
                            >
                              {open ? (
                                <ChevronDown className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="size-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                        {item.badge != null && item.badge > 0 && (
                          <SidebarMenuBadge className="right-2 h-5 min-w-5 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                            {item.badge}
                          </SidebarMenuBadge>
                        )}
                        {hasChildren && open && (
                          <SidebarMenuSub id={subId} className="mt-0.5 ml-4 border-sidebar-border">
                            {item.children!.map(child => {
                              const isChildActive = child.href === pathname
                              return (
                                <SidebarMenuSubItem key={child.href}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isChildActive}
                                    className="min-h-10 rounded-md px-2.5 text-[13px] text-muted-foreground hover:bg-surface-container hover:text-foreground data-[active=true]:bg-primary-container data-[active=true]:font-medium data-[active=true]:text-primary-container-foreground"
                                  >
                                    <Link
                                      href={child.href}
                                      aria-current={isChildActive ? 'page' : undefined}
                                      onClick={() => setOpenMobile(false)}
                                    >
                                      <span>{child.label}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              )
                            })}
                          </SidebarMenuSub>
                        )}
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="gap-1.5 border-t border-sidebar-border px-3 py-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="Back to the app"
              className="min-h-11 rounded-md px-2.5 text-[13px] text-muted-foreground hover:bg-surface-container hover:text-foreground"
            >
              <Link href={backHref} onClick={() => setOpenMobile(false)}>
                <ArrowLeft aria-hidden="true" className="size-4" />
                <span>Back to the app</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <p className="px-2.5 text-[11px] leading-snug text-muted-foreground group-data-[collapsible=icon]:hidden">
          © TradieKite · tradiekite.com.au
        </p>
      </SidebarFooter>
    </Sidebar>
  )
}
