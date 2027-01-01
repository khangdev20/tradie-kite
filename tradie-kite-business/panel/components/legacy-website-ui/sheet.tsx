'use client'

// shadcn/ui radix-nova Sheet, narrowed to the Panel's top navigation sheet.
import type { ComponentProps } from 'react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

export const Sheet = SheetPrimitive.Root
export const SheetTitle = SheetPrimitive.Title

export function SheetTrigger(props: ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

export function SheetClose(props: ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

export function SheetContent({
  container,
  className,
  ...props
}: ComponentProps<typeof SheetPrimitive.Content> & {
  container: HTMLElement | null
}) {
  return (
    <SheetPrimitive.Portal container={container}>
      <SheetPrimitive.Overlay data-slot="sheet-overlay" className="fixed inset-0 z-50 bg-tm-ink/25" />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        data-side="top"
        aria-modal="true"
        aria-describedby={undefined}
        className={cn(
          'fixed inset-x-0 top-0 z-50 flex max-h-[85dvh] flex-col overflow-y-auto border-b text-tm-ink',
          className,
        )}
        {...props}
      />
    </SheetPrimitive.Portal>
  )
}
