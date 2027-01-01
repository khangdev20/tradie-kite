'use client'

// shadcn/ui (radix-nova) Dialog, with the Panel's controlled dismissal and density.
import { useCallback, useEffect, useState, type ComponentProps } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

export function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

/** Exclude Radix form mirrors and controls belonging to a hidden step. */
export function firstDialogField(panel: Element | null, includeSelect = false) {
  const controls = includeSelect ? 'input, textarea, select' : 'input, textarea'
  return panel?.querySelector<HTMLElement>(
    `:is(${controls}):not(:disabled, [type="hidden"], [aria-hidden="true"], [hidden], [hidden] *, [aria-hidden="true"] *)`,
  )
}

function DialogPortal({ children }: ComponentProps<typeof DialogPrimitive.Portal>) {
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const anchor = useCallback((node: HTMLSpanElement | null) => {
    if (node) setContainer(node.closest<HTMLElement>('main, .tm-os') ?? node.ownerDocument.body)
  }, [])
  useEffect(() => {
    // The opener lives outside the controlled root. Restore it synchronously so a
    // success handler can move focus to the resulting job or invoice afterwards.
    const opener = document.activeElement
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus() }
  }, [])

  // Portal above the page's data regions so Radix also hides rows inserted by a
  // refetch. Stay inside the shell to inherit the current font, density and palette.
  return (
    <>
      <span hidden ref={anchor} />
      {container && (
        <DialogPrimitive.Portal container={container}>
          <div data-slot="dialog-portal" className="contents tm-page-body">{children}</div>
        </DialogPrimitive.Portal>
      )}
    </>
  )
}

function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay data-slot="dialog-overlay"
      className={cn('fixed inset-0 z-50 bg-black/40', className)} {...props} />
  )
}

export function DialogContent({
  className, overlayClassName, children, ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { overlayClassName?: string }) {
  return (
    <DialogPortal>
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-modal="true"
        onInteractOutside={event => event.preventDefault()}
        onCloseAutoFocus={event => event.preventDefault()}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-tm-card bg-tm-surface text-tm-ink outline-none',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn('font-semibold', className)} {...props} />
}

export function DialogDescription(props: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" {...props} />
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="dialog-footer" className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />
}
