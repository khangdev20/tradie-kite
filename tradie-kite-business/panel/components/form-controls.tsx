'use client'

import { forwardRef, useId, type ComponentProps, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { cn } from '../lib/utils'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Switch } from './ui/switch'
import { Textarea } from './ui/textarea'

function joinIds(...ids: Array<string | undefined | false>) {
  const values = ids.filter(Boolean) as string[]
  return values.length ? values.join(' ') : undefined
}

export const TextField = forwardRef<
  HTMLInputElement,
  ComponentProps<typeof Input> & {
    label: string
    hint?: string
    error?: string
    wrapperClassName?: string
  }
>(function TextField({ id: providedId, label, hint, error, className, wrapperClassName, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid, ...props }, ref) {
  const generatedId = useId()
  const id = providedId ?? generatedId
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined

  return (
    <div className={cn('min-w-0 space-y-1.5', wrapperClassName)}>
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      <Input
        ref={ref}
        id={id}
        className={className}
        aria-invalid={error ? true : ariaInvalid}
        aria-describedby={joinIds(hintId, errorId, describedBy)}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
})

export const TextareaField = forwardRef<
  HTMLTextAreaElement,
  ComponentProps<typeof Textarea> & {
    label: string
    hint?: string
    error?: string
    wrapperClassName?: string
  }
>(function TextareaField({ id: providedId, label, hint, error, className, wrapperClassName, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid, ...props }, ref) {
  const generatedId = useId()
  const id = providedId ?? generatedId
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined

  return (
    <div className={cn('min-w-0 space-y-1.5', wrapperClassName)}>
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      <Textarea
        ref={ref}
        id={id}
        className={className}
        aria-invalid={error ? true : ariaInvalid}
        aria-describedby={joinIds(hintId, errorId, describedBy)}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
})

export const SearchField = forwardRef<
  HTMLInputElement,
  ComponentProps<typeof Input> & {
    label: string
    wrapperClassName?: string
  }
>(function SearchField({ id: providedId, label, className, wrapperClassName, ...props }, ref) {
  const generatedId = useId()
  const id = providedId ?? generatedId

  return (
    <div className={cn('relative min-w-0', wrapperClassName)}>
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={ref}
        id={id}
        type="search"
        className={cn('pl-9', className)}
        {...props}
      />
    </div>
  )
})

export function SwitchField({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: string
  description?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  const descId = description ? `${id}-desc` : undefined
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4 py-1', className)}>
      <div className="min-w-0 space-y-0.5">
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium text-foreground">
          {label}
        </Label>
        {description && (
          <p id={descId} className="text-xs text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-describedby={descId}
      />
    </div>
  )
}
