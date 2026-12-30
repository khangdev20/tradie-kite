'use client'

import Link from 'next/link'
import { useState, type KeyboardEvent } from 'react'
import { Icon, type ShellAccount, type ShellAccountOption } from '@tradiemate/ui'
import { cn } from '../../lib/utils'
import { Button } from '../ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu'

type AccountMenuProps = {
  account: ShellAccount
  options?: ShellAccountOption[]
  onSignOut: () => void
  signingOut: boolean
  align?: 'start' | 'end'
}

// Radix manages arrows, Home, End and Escape. The Panel also cycles Tab in this menu.
function cycleTab(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return
  event.preventDefault()
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])'))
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
}: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger
        // Also support assistive technologies that activate the button with click alone.
        onClick={(event) => { if (event.detail === 0) setOpen(value => !value) }}
        className={cn(
          'flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-[10px] border border-tm-hairline bg-tm-surface px-2.5 text-left',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta',
          align === 'start' && 'w-full',
        )}
      >
        <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-tm-workspace text-[10px] font-semibold text-tm-surface">
          {account.initials}
        </span>
        <span className="min-w-0">
          <span className="block max-w-[160px] truncate text-[13px] font-medium leading-tight sm:max-w-[220px]">{account.name}</span>
          <span className="block text-[11px] leading-tight text-tm-muted">{account.meta}</span>
        </span>
        <Icon name="chevronUpDown" size={16} className="shrink-0 text-tm-subtle" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={align === 'start' ? 'w-(--radix-dropdown-menu-trigger-width)' : undefined}
        aria-labelledby={undefined}
        aria-label="Team and account"
        onKeyDown={cycleTab}
        loop
      >
        {options.map(option => (
          <DropdownMenuItem key={option.href} asChild>
            <Link href={option.href}>
              <span aria-hidden className="inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-tm-workspace text-[9px] font-semibold text-tm-surface">
                {option.initials}
              </span>
              {option.name}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild variant="destructive" disabled={signingOut} onSelect={onSignOut}>
          <Button unstyled type="button" disabled={signingOut}>
            <Icon name="logOut" size={16} aria-hidden />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
