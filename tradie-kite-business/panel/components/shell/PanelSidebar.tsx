'use client'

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
  MessageSquareText,
  PenSquare,
  Plus,
  Receipt,
  Repeat2,
  Settings,
  ShieldCheck,
  Star,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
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
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'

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
  | 'sms'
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
  sms: MessageSquareText,
  settings: Settings,
  globe: Globe,
  pen: PenSquare,
  window: LayoutGrid,
}

type PanelSidebarProps = {
  groups: PanelNavGroup[]
  pathname: string
  backHref: string
  onNewJob: () => void
}

function BrandEmblem() {
  return (
    <span
      aria-hidden="true"
      className="grid size-[42px] shrink-0 place-items-center rounded-full bg-foreground text-background shadow-xs transition-transform duration-150 group-hover/brand:scale-[1.03]"
    >
      <svg viewBox="0 0 100 100" className="size-5" fill="none">
        <path
          d="M42 69 C39 79 24 68 19 81"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          fill="currentColor"
          d="M14 37 L84 13 L44 51 L35 42 L29 48 L45.5 64.5 L40 70 Z"
        />
        <path
          fill="currentColor"
          fillOpacity="0.65"
          d="M40 70 L77 32 L68 74 Z"
        />
      </svg>
    </span>
  )
}

export function PanelSidebar({ groups, pathname, backHref, onNewJob }: PanelSidebarProps) {
  const { state, isMobile, setOpenMobile } = useSidebar()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [flyoutHref, setFlyoutHref] = useState<string | null>(null)
  const isCollapsed = state === 'collapsed' && !isMobile

  function isGroupOpen(item: PanelNavItem): boolean {
    if (expanded[item.href] !== undefined) return expanded[item.href]!
    if (!item.children?.length) return false
    return item.href === pathname || item.children.some(child => child.href === pathname)
  }

  return (
    <Sidebar id="panel-sidebar" collapsible="icon" variant="sidebar" className="bg-sidebar">
      <SidebarHeader
        className={cn(
          'flex h-14 shrink-0 flex-row items-center border-b border-transparent px-3 py-0',
          isCollapsed && 'justify-center px-0',
        )}
      >
        <Link
          href="/dashboard"
          aria-label="TradieKite Business overview"
          onClick={() => setOpenMobile(false)}
          className={cn(
            'group/brand flex min-h-11 min-w-0 items-center gap-2.5 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
            !isCollapsed && 'pr-2',
          )}
        >
          <BrandEmblem />
          {!isCollapsed && (
            <span className="truncate text-[15px] font-semibold tracking-tight text-sidebar-foreground">
              TradieKite
            </span>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className={cn('py-2', isCollapsed ? 'px-0' : 'px-2.5')}>
        <nav aria-label="Control panel" className="flex flex-1 flex-col gap-1">
          {groups.map((group, groupIndex) => (
            <SidebarGroup
              key={group.label}
              className={cn(isCollapsed ? 'px-0 py-1' : 'px-0.5 py-1.5')}
            >
              {isCollapsed ? (
                groupIndex > 0 && (
                  <div
                    aria-hidden="true"
                    className="mx-auto mb-2 h-px w-6 bg-sidebar-border"
                  />
                )
              ) : (
                <SidebarGroupLabel className="h-7 px-2.5 text-[11px] font-medium tracking-wider text-muted-foreground/85 uppercase">
                  {group.label}
                </SidebarGroupLabel>
              )}

              <SidebarGroupContent>
                <SidebarMenu className={cn(isCollapsed ? 'items-center gap-1.5' : 'gap-0.5')}>
                  {group.items.map(item => {
                    const hasChildren = !!item.children?.length
                    const childActive = item.children?.some(child => child.href === pathname) ?? false
                    const active = item.href === pathname
                    const isHighlighted = active || childActive
                    const open = isGroupOpen(item)
                    const ItemIcon = iconMap[item.icon]
                    const subId = `nav-sub-${item.href.replace(/[^a-z0-9]/gi, '-')}`

                    if (isCollapsed && hasChildren) {
                      const flyoutOpen = flyoutHref === item.href
                      return (
                        <SidebarMenuItem key={item.href} className="flex justify-center">
                          <DropdownMenu
                            open={flyoutOpen}
                            onOpenChange={(next) => setFlyoutHref(next ? item.href : null)}
                            modal={false}
                          >
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={item.label}
                                    data-active={isHighlighted}
                                    onClick={(event) => {
                                      if (event.detail === 0) {
                                        setFlyoutHref(prev => (prev === item.href ? null : item.href))
                                      }
                                    }}
                                    className={cn(
                                      'relative inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 outline-none',
                                      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                                      'focus-visible:ring-2 focus-visible:ring-ring',
                                      isHighlighted && 'bg-sidebar-accent text-sidebar-accent-foreground',
                                    )}
                                  >
                                    <span className="relative inline-flex items-center justify-center">
                                      <ItemIcon
                                        aria-hidden="true"
                                        strokeWidth={isHighlighted ? 2 : 1.75}
                                        className="size-[19px]"
                                      />
                                      {isHighlighted && (
                                        <span
                                          aria-hidden="true"
                                          className="absolute -top-1 -right-1 size-2 rounded-full bg-primary ring-2 ring-sidebar"
                                        />
                                      )}
                                    </span>
                                  </button>
                                </DropdownMenuTrigger>
                              </TooltipTrigger>
                              <TooltipContent side="right" align="center">
                                {item.label}
                              </TooltipContent>
                            </Tooltip>
                            <DropdownMenuContent
                              portal={false}
                              side="right"
                              align="start"
                              sideOffset={16}
                              aria-labelledby={undefined}
                              aria-label={`${item.label} pages`}
                              className="min-w-48 border-border bg-popover p-1.5 shadow-popover"
                            >
                              <DropdownMenuLabel className="px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
                                {item.label}
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              {item.children!.map(child => {
                                const isChildActive = child.href === pathname
                                return (
                                  <DropdownMenuItem
                                    key={child.href}
                                    asChild
                                    className={cn(
                                      'min-h-10 cursor-pointer rounded-md px-2.5 text-sm',
                                      isChildActive && 'bg-primary-container font-medium text-primary-container-foreground',
                                    )}
                                  >
                                    <Link
                                      href={child.href}
                                      aria-current={isChildActive ? 'page' : undefined}
                                    >
                                      <span className="flex-1">{child.label}</span>
                                      {isChildActive && (
                                        <span
                                          aria-hidden="true"
                                          className="size-1.5 rounded-full bg-primary"
                                        />
                                      )}
                                    </Link>
                                  </DropdownMenuItem>
                                )
                              })}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </SidebarMenuItem>
                      )
                    }

                    return (
                      <SidebarMenuItem key={item.href} className={cn(isCollapsed && 'flex justify-center')}>
                        <div className={cn('flex items-center gap-0.5', isCollapsed && 'justify-center')}>
                          <SidebarMenuButton
                            asChild
                            isActive={isCollapsed ? isHighlighted : active || (childActive && !open)}
                            tooltip={item.label}
                            className={cn(
                              'min-h-11 rounded-xl text-[13.5px] font-medium text-muted-foreground transition-colors duration-150',
                              'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                              isCollapsed
                                ? 'data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground'
                                : 'px-2.5 data-[active=true]:bg-primary-container/75 data-[active=true]:font-semibold data-[active=true]:text-primary-container-foreground',
                            )}
                          >
                            <Link
                              href={item.href}
                              aria-current={active ? 'page' : undefined}
                              onClick={() => setOpenMobile(false)}
                            >
                              <span className="relative inline-flex shrink-0 items-center justify-center">
                                <ItemIcon
                                  aria-hidden="true"
                                  strokeWidth={isHighlighted ? 2 : 1.75}
                                  className="size-[19px]"
                                />
                                {isHighlighted && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute -top-1 -right-1 size-2 rounded-full bg-primary ring-2 ring-sidebar"
                                  />
                                )}
                              </span>
                              <span className={cn('truncate', isCollapsed && 'sr-only')}>
                                {item.label}
                              </span>
                            </Link>
                          </SidebarMenuButton>

                          {!isCollapsed && hasChildren && (
                            <button
                              type="button"
                              aria-label={`${open ? 'Collapse' : 'Expand'} ${item.label}`}
                              aria-expanded={open}
                              aria-controls={subId}
                              onClick={() => setExpanded(prev => ({ ...prev, [item.href]: !open }))}
                              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {open ? (
                                <ChevronDown className="size-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="size-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>

                        {!isCollapsed && item.badge != null && item.badge > 0 && (
                          <SidebarMenuBadge className="right-2 h-5 min-w-5 rounded border border-border bg-card px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                            {item.badge}
                          </SidebarMenuBadge>
                        )}

                        {!isCollapsed && hasChildren && open && (
                          <SidebarMenuSub id={subId} className="mt-0.5 ml-4 border-sidebar-border">
                            {item.children!.map(child => {
                              const isChildActive = child.href === pathname
                              return (
                                <SidebarMenuSubItem key={child.href}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isChildActive}
                                    className="min-h-10 rounded-lg px-2.5 text-[13px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground data-[active=true]:bg-primary-container/75 data-[active=true]:font-medium data-[active=true]:text-primary-container-foreground"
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

      <SidebarFooter
        className={cn(
          'gap-2.5 py-3',
          isCollapsed ? 'items-center px-0' : 'border-t border-sidebar-border px-3',
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => {
                setOpenMobile(false)
                onNewJob()
              }}
              aria-label="New job"
              className={cn(
                'inline-flex items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-colors duration-150 outline-none',
                'hover:bg-primary-hover focus-visible:ring-[3px] focus-visible:ring-ring/35',
                isCollapsed ? 'size-11' : 'min-h-11 w-full gap-2 px-3.5 text-sm font-medium',
              )}
            >
              <Plus className={cn(isCollapsed ? 'size-5' : 'size-4')} strokeWidth={2.25} aria-hidden="true" />
              {!isCollapsed && <span>New job</span>}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" align="center" hidden={!isCollapsed}>
            New job
          </TooltipContent>
        </Tooltip>

        {!isCollapsed && (
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-[11px] leading-snug text-muted-foreground">
              © TradieKite
            </p>
            <Link
              href={backHref}
              onClick={() => setOpenMobile(false)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-3" />
              <span>App</span>
            </Link>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}
