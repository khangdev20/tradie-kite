'use client'

import { useId, type ComponentProps } from 'react'
import { Icon, focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'
import { DashField } from './field'

// shadcn/ui Input (radix-nova). Native colour, radio and editor controls supply their own styles.
export function Input({ className, type, unstyled, ...props }: ComponentProps<'input'> & { unstyled?: boolean }) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(
        !unstyled && 'tm-input box-border h-12 w-full rounded-[10px] bg-tm-fill-button px-4 text-[15px] text-tm-ink placeholder:text-tm-subtle focus:bg-tm-hairline',
        !unstyled && focusRing,
        className,
      )}
      {...props}
    />
  )
}

export function DashInput({ label, hint, size = 'md', className, 'aria-describedby': describedBy, ...props }:
  Omit<ComponentProps<'input'>, 'id' | 'size'> & { label: string; hint?: string; size?: 'md' | 'sm' }) {
  return (
    <DashField label={label} hint={hint} describedBy={describedBy}>
      {ids => <Input {...ids} {...props} className={cn(
        size === 'sm' && 'h-10 rounded-lg px-3 text-[14px] pointer-coarse:h-11', className,
      )} />}
    </DashField>
  )
}

export function SearchInput({ label, className, ...props }: Omit<ComponentProps<'input'>, 'id'> & { label: string }) {
  const id = useId()
  return (
    <div className="tm-search relative">
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tm-muted" />
      <Input
        unstyled
        id={id}
        aria-label={label}
        className={cn(
          'tm-input h-11 w-[260px] max-w-full rounded-[10px] bg-tm-fill-button pl-10 pr-3.5 text-[14px] text-tm-ink',
          'placeholder:text-tm-subtle focus:bg-tm-hairline', focusRing, className,
        )}
        {...props}
      />
    </div>
  )
}
