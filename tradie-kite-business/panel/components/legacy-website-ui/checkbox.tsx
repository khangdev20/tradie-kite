'use client'

import type { ComponentProps } from 'react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import { Icon, focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

// shadcn/ui Checkbox (radix-nova). The enclosing field label provides the 44px target.
export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border border-tm-muted bg-tm-surface',
        'data-[state=checked]:border-tm-cta data-[state=checked]:bg-tm-cta data-[state=checked]:text-tm-surface',
        'disabled:cursor-not-allowed disabled:opacity-50', focusRing, className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="grid place-content-center">
        <Icon name="check" size={12} strokeWidth={2.5} aria-hidden />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}
