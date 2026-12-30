'use client'

import type { ComponentProps } from 'react'
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'
import { focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

// shadcn/ui Radio Group (radix-nova). The full segment is the selection indicator.
export function RadioGroup({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn('tm-seg flex flex-wrap rounded-lg bg-tm-fill-button p-0.5', className)}
      {...props}
    />
  )
}

export function RadioGroupItem({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        'tm-seg-btn min-h-11 min-w-11 flex-1 whitespace-nowrap rounded-md px-3 text-[13px] transition-colors motion-reduce:transition-none',
        'data-[state=checked]:bg-tm-surface data-[state=checked]:font-medium data-[state=checked]:text-tm-ink data-[state=unchecked]:text-tm-muted',
        focusRing, className,
      )}
      {...props}
    />
  )
}

type SegmentedProps<T extends string> = {
  label: string
  'aria-describedby'?: string
  options: ReadonlyArray<{ value: T; label: string; count?: number }>
  value: T
  onChange?: (value: T) => void
  className?: string
}

export function Segmented<T extends string>({ label, options, value, onChange, ...props }: SegmentedProps<T>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      disabled={!onChange}
      onValueChange={next => onChange?.(next as T)}
      {...props}
    >
      {options.map(option => (
        <RadioGroupItem
          key={option.value}
          value={option.value}
          data-on={option.value === value}
          aria-disabled={!onChange || undefined}
        >
          {option.label}
          {option.count != null && <span className="tm-seg-count ml-1 font-normal opacity-60">{option.count}</span>}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  )
}
