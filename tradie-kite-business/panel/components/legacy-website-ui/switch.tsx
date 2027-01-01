'use client'

import type { ComponentProps } from 'react'
import { Switch as SwitchPrimitive } from 'radix-ui'
import { focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

// shadcn/ui Switch (radix-nova). Keep the existing 44×26 track in a 44×44 target.
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'group/switch relative inline-flex size-11 shrink-0 items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50',
        focusRing, className,
      )}
      {...props}
    >
      <span aria-hidden className="relative h-[26px] w-full rounded-full bg-tm-hairline-strong group-data-[state=checked]/switch:bg-tm-cta">
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none absolute left-[3px] top-[3px] size-5 rounded-full bg-tm-surface data-[state=checked]:translate-x-[18px]"
        />
      </span>
    </SwitchPrimitive.Root>
  )
}

export function DashSwitch({ label, checked, onChange }: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return <Switch aria-label={label} checked={checked} onCheckedChange={onChange} />
}
