'use client'

// shadcn/ui radix-nova Sidebar. Desktop stays expanded, without a global hotkey or cookie.
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { Slot } from 'radix-ui'
import type { DashDensity } from '@tradiemate/ui'
import { cn } from '../../lib/utils'
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from './sheet'

type SidebarProps = {
  brand: ReactNode
  children: ReactNode
  density: DashDensity
  container: HTMLElement | null
}

export function Sidebar({ brand, children, density, container }: SidebarProps) {
  const [open, setOpen] = useState(false)
  const compact = density === 'os'
  const surface = cn('bg-sidebar', compact
    ? 'border-tm-os-sidebar-line px-2.5 py-2 md:py-3'
    : 'border-tm-hairline-strong px-4 pt-4 pb-2')
  const toggle = cn(
    'min-h-11 min-w-11 px-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta',
    compact ? 'rounded-md border border-tm-os-control-line bg-tm-surface text-[14px]' : 'rounded-tm-control text-tm-small',
  )

  useEffect(() => {
    if (!open || !window.matchMedia) return
    const desktop = window.matchMedia('(min-width: 48rem)')
    const onChange = () => { if (desktop.matches) setOpen(false) }
    desktop.addEventListener('change', onChange)
    return () => desktop.removeEventListener('change', onChange)
  }, [open])

  return (
    <aside
      data-slot="sidebar"
      data-sidebar="sidebar"
      className={cn(
        'flex shrink-0 flex-col border-b md:h-full md:overflow-y-auto md:border-r md:border-b-0',
        surface,
        compact ? 'tm-os-sb md:w-[224px]' : 'md:w-[248px] md:pt-5',
      )}
    >
      <Sheet open={open} onOpenChange={setOpen}>
        <SidebarHeader>
          {brand}
          <SheetTrigger className={cn(toggle, 'md:hidden')}>Menu</SheetTrigger>
        </SidebarHeader>
        <SheetContent
          container={container}
          data-sidebar="sidebar"
          data-mobile="true"
          className={surface}
          onClick={event => {
            if (event.target instanceof Element && event.target.closest('a[href]')) setOpen(false)
          }}
        >
          <SheetTitle className="sr-only">Business navigation</SheetTitle>
          <SidebarHeader className="mb-2 flex shrink-0 items-center justify-between gap-2">
            {brand}
            <SheetClose className={toggle}>Close</SheetClose>
          </SidebarHeader>
          {children}
        </SheetContent>
      </Sheet>
      {!open && <div className="hidden min-h-0 flex-1 flex-col md:flex">{children}</div>}
    </aside>
  )
}

function SidebarHeader(props: ComponentProps<'div'>) {
  return <div data-slot="sidebar-header" data-sidebar="header" className="flex shrink-0 items-center justify-between gap-2" {...props} />
}

export function SidebarContent({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav data-slot="sidebar-content" data-sidebar="content"
      className={cn('min-h-0 flex-1 overflow-y-auto', className)} {...props} />
  )
}

export function SidebarMenu(props: ComponentProps<'ul'>) {
  return <ul data-slot="sidebar-menu" data-sidebar="menu" className="flex w-full min-w-0 flex-col" {...props} />
}

export function SidebarMenuItem(props: ComponentProps<'li'>) {
  return <li data-slot="sidebar-menu-item" data-sidebar="menu-item" className="relative" {...props} />
}

export function SidebarMenuButton({
  isActive = false,
  density,
  className,
  ...props
}: ComponentProps<typeof Slot.Root> & { isActive?: boolean; density: DashDensity }) {
  const compact = density === 'os'
  return (
    <Slot.Root
      data-slot="sidebar-menu-button"
      data-sidebar="menu-button"
      data-active={isActive}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex min-h-11 w-full items-center transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tm-cta',
        compact ? 'tm-os-nv gap-2.5 rounded-lg px-2.5 text-[14px] text-sidebar-foreground' : 'gap-3 rounded-[10px] px-3 text-tm-small',
        compact && (isActive ? 'bg-sidebar-accent font-semibold shadow-[inset_3px_0_0_var(--tm-cta)]' : 'hover:bg-tm-os-nav-hover'),
        !compact && (isActive ? 'bg-card font-medium text-sidebar-foreground shadow-[inset_3px_0_0_0_var(--tm-cta)]' : 'text-tm-muted hover:bg-sidebar-accent'),
        className,
      )}
      {...props}
    />
  )
}
