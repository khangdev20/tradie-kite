'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Icon, type DashDensity, type SidebarGroup } from '@tradiemate/ui'
import { Sidebar, SidebarContent, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '../ui/sidebar'

function SidebarBrand({ compact }: { compact: boolean }) {
  const size = compact ? 24 : 32
  return (
    <div className={compact ? 'flex items-center gap-2 px-2 md:pt-1 md:pb-3.5' : 'flex items-center gap-2.5 px-3'}>
      <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={size} height={size} unoptimized />
      {compact ? (
        <span className="text-[16px] font-semibold tracking-tight text-tm-ink">TradieKite</span>
      ) : (
        <span className="leading-tight">
          <span className="block text-[16px] font-semibold tracking-[-0.2px] text-tm-ink">TradieKite</span>
          <span className="block text-[12px] text-tm-muted">Business</span>
        </span>
      )}
    </div>
  )
}

type PanelSidebarProps = {
  groups: SidebarGroup[]
  pathname: string
  backHref: string
  density: DashDensity
  accountMenu: ReactNode
  container: HTMLElement | null
}

export function PanelSidebar({ groups, pathname, backHref, density, accountMenu, container }: PanelSidebarProps) {
  const compact = density === 'os'
  const size = compact ? 18 : 20
  const idleIcon = compact ? 'text-tm-os-nav-icon' : undefined
  return (
    <Sidebar key={pathname} brand={<SidebarBrand compact={compact} />} density={density} container={container}>
      {compact && accountMenu}
      <SidebarContent
        aria-label={compact ? 'Control panel' : 'Business'}
        className={compact ? 'mt-0.5 flex flex-col gap-px' : 'mt-2 p-0.5'}
      >
        {groups.map(group => (
          <div key={group.label} data-slot="sidebar-group">
            <p data-slot="sidebar-group-label" className={compact
              ? 'px-2.5 pt-4 pb-1 text-[12px] font-semibold text-tm-os-group-label'
              : 'px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-[0.8px] text-tm-muted uppercase'}
            >
              {group.label}
            </p>
            <SidebarMenu className={compact ? 'grid grid-cols-2 gap-x-1 md:block' : undefined}>
              {group.items.map(item => {
                const active = item.href === pathname
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton isActive={active} density={density}>
                      <Link href={item.href}>
                        <Icon name={item.icon} size={size} aria-hidden className={active ? 'text-tm-cta' : idleIcon} />
                        <span className="flex-1 truncate">{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </div>
        ))}
      </SidebarContent>
      <SidebarMenuButton density={density} className="mt-1 shrink-0">
        <Link href={backHref}>
          <Icon name="chevronLeft" size={size} aria-hidden className={idleIcon} />
          Back to the app
        </Link>
      </SidebarMenuButton>
    </Sidebar>
  )
}
