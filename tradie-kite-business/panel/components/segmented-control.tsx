'use client'

import { useRef, type KeyboardEvent } from 'react'
import { cn } from '../lib/utils'

export type SegmentedOption<T extends string> = {
  value: T
  label: string
  disabled?: boolean
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange?: (next: T) => void
  className?: string
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const readOnly = !onChange

  function select(index: number) {
    const option = options[index]
    if (!option || readOnly || option.disabled) return
    onChange(option.value)
    buttons.current[index]?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (readOnly) return
    let step = 0
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') step = 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') step = -1
    else if (event.key === 'Home') {
      event.preventDefault()
      select(0)
      return
    } else if (event.key === 'End') {
      event.preventDefault()
      select(options.length - 1)
      return
    }
    if (!step) return
    event.preventDefault()
    for (let offset = 1; offset <= options.length; offset++) {
      const next = (index + step * offset + options.length) % options.length
      if (!options[next]?.disabled) {
        select(next)
        return
      }
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground',
        className,
      )}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        const disabled = readOnly || !!option.disabled
        return (
          <button
            key={option.value}
            ref={(node) => { buttons.current[index] = node }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={disabled && !checked ? true : undefined}
            data-on={checked ? 'true' : undefined}
            tabIndex={checked ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'inline-flex min-h-11 items-center justify-center rounded-md px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
              checked
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
              disabled && !checked && 'cursor-not-allowed opacity-60 hover:text-muted-foreground',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
