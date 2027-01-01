'use client'

import type { ComponentProps } from 'react'
import { focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'
import { DashField } from './field'

// shadcn/ui Textarea (radix-nova) with native rows and vertical resizing.
export function Textarea({ className, unstyled, ...props }: ComponentProps<'textarea'> & { unstyled?: boolean }) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        !unstyled && 'tm-input tm-textarea box-border min-h-[84px] w-full resize-y bg-tm-fill-button py-3 leading-[22px] text-tm-ink placeholder:text-tm-subtle focus:bg-tm-hairline',
        !unstyled && focusRing,
        className,
      )}
      {...props}
    />
  )
}

export function DashTextarea({ label, hint, 'aria-describedby': describedBy, ...props }:
  Omit<ComponentProps<'textarea'>, 'id'> & { label: string; hint?: string }) {
  return (
    <DashField label={label} hint={hint} describedBy={describedBy}>
      {ids => <Textarea {...ids} {...props} />}
    </DashField>
  )
}
