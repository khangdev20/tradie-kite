'use client'

import { useRef, type ReactNode } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, firstDialogField } from './ui/dialog'

/**
 * Confirm step for customer-visible / irreversible actions. Names the effect and the
 * recipient or count. Traps focus, closes on Escape, and returns focus to the trigger.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  pending = false,
  disabled = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  pending?: boolean
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={next => { if (!next && !pending) onCancel() }}>
      <DialogContent
        className="max-w-md border border-tm-hairline p-6 shadow-lg"
        onOpenAutoFocus={event => {
          const panel = event.target instanceof HTMLElement ? event.target : null
          const target = firstDialogField(panel, true) ?? confirmRef.current
          if (!target || target.matches(':disabled')) return
          event.preventDefault()
          target.focus()
        }}
      >
        <DialogTitle className="text-[16px] tracking-tight">{title}</DialogTitle>
        <DialogDescription asChild>
          <div className="mt-2 text-[13px] leading-5 text-tm-muted">{children}</div>
        </DialogDescription>
        <DialogFooter className="mt-5">
          <Button variant="panelSecondary" type="button" onClick={() => { if (!pending) onCancel() }} aria-disabled={pending}>
            Cancel
          </Button>
          <Button variant="panel" ref={confirmRef} type="button" className="min-h-12!" disabled={disabled} onClick={() => { if (!pending && !disabled) onConfirm() }} aria-disabled={pending || disabled}>
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
