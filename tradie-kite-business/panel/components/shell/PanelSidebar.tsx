'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  FileText,
  Globe,
  Home,
  LayoutGrid,
  MessageSquare,
  PenSquare,
  Receipt,
  Repeat2,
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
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
  | 'globe'
  | 'pen'
  | 'window'

export type PanelNavItem = {
  label: string
  href: string
  icon: PanelNavIcon
}

export type PanelNavGroup = {
  label: string
  items: PanelNavItem[]
}

const iconMap: Record<PanelNavIcon, LucideIcon> = {
  home: Home,
  message: MessageSquare,
  users: Users,
  calendar: Calendar,
  document: FileText,
  shield: ShieldCheck,
  star: Star,
  receipt: Receipt,
  repeat: Repeat2,
  chart: BarChart3,
  globe: Globe,
  pen: PenSquare,
  window: LayoutGrid,
}

type PanelSidebarProps = {
  groups: PanelNavGroup[]
  pathname: string
  backHref: string
  accountMenu: ReactNode
}

export function PanelSidebar({ groups, pathname, backHref, accountMenu }: PanelSidebarProps) {
  const { setOpenMobile } = useSidebar()

  return (
    <Sidebar collapsible="offcanvas" variant="inset">
      <SidebarHeader className="px-3 py-3">
        <Link
          href="/dashboard"
          onClick={() => setOpenMobile(false)}
          className="flex min-h-11 items-center gap-2.5 rounded-md px-2 py-1.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={28} height={28} unoptimized />
          <span className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-sidebar-foreground">TradieKite</span>
            <span className="block text-xs text-muted-foreground">Business Panel</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Control panel" className="flex flex-1 flex-col">
          {groups.map(group => (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map(item => {
                    const active = item.href === pathname
                    const ItemIcon = iconMap[item.icon]
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                          <Link
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setOpenMobile(false)}
                          >
                            <ItemIcon aria-hidden="true" />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="gap-2 p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link href={backHref} onClick={() => setOpenMobile(false)}>
                <ArrowLeft aria-hidden="true" />
                <span>Back to the app</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarSeparator />
        {accountMenu}
      </SidebarFooter>
    </Sidebar>
  )
}
