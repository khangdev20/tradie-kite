'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { Label as LabelPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

// shadcn/ui Field and Label (radix-nova), with the Panel's two display densities.
export function Field({ className, ...props }: ComponentProps<'div'>) {
  return <div role="group" data-slot="field" className={cn('group/field', className)} {...props} />
}

export function FieldLabel({ className, unstyled, ...props }: ComponentProps<typeof LabelPrimitive.Root> & {
  unstyled?: boolean
}) {
  return (
    <LabelPrimitive.Root
      data-slot="field-label"
      className={cn(!unstyled && 'tm-field-label mb-1.5 block text-[13px] font-medium text-tm-muted', className)}
      {...props}
    />
  )
}

/** Retain both the field hint and any external validation message. */
export function DashField({ label, hint, describedBy, children }: {
  label: string
  hint?: string
  describedBy?: string
  children: (ids: { id: string; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id, 'aria-describedby': [hintId, describedBy].filter(Boolean).join(' ') || undefined })}
      {hint && <p data-slot="field-description" id={hintId} className="tm-field-hint mt-1.5 text-[13px] text-tm-muted">{hint}</p>}
    </Field>
  )
}
