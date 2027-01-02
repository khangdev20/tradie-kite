'use client'

import Link from 'next/link'
import { useState, type KeyboardEvent } from 'react'
import { ChevronDown, LogOut } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Avatar, AvatarFallback } from '../ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

export type AccountIdentity = {
  name: string
  initials: string
  meta: string
}

export type AccountOption = {
  name: string
  initials: string
  href: string
}

type AccountMenuProps = {
  account: AccountIdentity
  options?: AccountOption[]
  onSignOut: () => void
  signingOut: boolean
  align?: 'start' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  fullWidth?: boolean
}

// Radix manages arrows, Home, End and Escape. Keep Tab cycling inside the open menu.
function cycleTab(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return
  event.preventDefault()
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])'),
  )
  if (!items.length) return
  const current = items.indexOf(document.activeElement as HTMLElement)
  const next = current < 0 ? (event.shiftKey ? items.length - 1 : 0) : current + (event.shiftKey ? -1 : 1)
  items[(next + items.length) % items.length]?.focus()
}

export function AccountMenu({
  account,
  options = [],
  onSignOut,
  signingOut,
  align = 'end',
  side = 'bottom',
  fullWidth = false,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false)

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${account.name} (${account.meta})`}
          onClick={(event) => { if (event.detail === 0) setOpen(value => !value) }}
          className={cn(
            'flex min-h-11 items-center gap-2.5 rounded-full border border-transparent bg-transparent px-1.5 py-1 text-left text-sm transition-colors duration-150 outline-none',
            'hover:border-border hover:bg-surface-container/70',
            'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25',
            fullWidth ? 'w-full rounded-md border-border bg-card px-2.5' : 'max-w-full shrink-0 sm:pr-2.5',
          )}
        >
          <Avatar className="size-8 rounded-full">
            <AvatarFallback className="rounded-full bg-primary-container text-xs font-semibold text-primary-container-foreground">
              {account.initials}
            </AvatarFallback>
          </Avatar>
          <span className={cn('min-w-0', fullWidth ? 'flex-1' : 'hidden sm:block')}>
            <span className="block max-w-36 truncate text-[13px] font-semibold leading-tight text-foreground">
              {account.name}
            </span>
            <span className="block truncate text-[11px] leading-tight text-muted-foreground">
              {account.meta}
            </span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        portal={false}
        align={align}
        side={side}
        sideOffset={6}
        className="min-w-56 border-border bg-popover shadow-popover"
        aria-labelledby={undefined}
        aria-label="Team and account"
        onKeyDown={cycleTab}
        loop
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex items-center gap-2.5">
            <Avatar className="size-7 rounded-full">
              <AvatarFallback className="rounded-full bg-primary-container text-[11px] font-semibold text-primary-container-foreground">
                {account.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{account.name}</p>
              <p className="truncate text-xs text-muted-foreground">{account.meta}</p>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map(option => (
          <DropdownMenuItem key={option.href} asChild className="min-h-10 cursor-pointer">
            <Link href={option.href}>
              <span
                aria-hidden="true"
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-container text-[10px] font-semibold text-foreground"
              >
                {option.initials}
              </span>
              {option.name}
            </Link>
          </DropdownMenuItem>
        ))}
        {options.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem
          asChild
          variant="destructive"
          disabled={signingOut}
          onSelect={onSignOut}
          className="min-h-10 w-full cursor-pointer"
        >
          <button type="button" disabled={signingOut}>
            <LogOut className="size-4" aria-hidden="true" />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
