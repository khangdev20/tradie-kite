'use client'

import { useRef, type ReactNode } from 'react'
import { firstDialogField } from './form-dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog'
import { Button } from './ui/button'

/**
 * Confirm step for customer-visible / irreversible actions (ADR-0178 AlertDialog).
 * Names the effect and recipient/count, traps focus, blocks backdrop dismissal,
 * locks Escape/buttons while pending, and returns focus to the trigger.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  pending = false,
  disabled = false,
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  pending?: boolean
  disabled?: boolean
  destructive?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  if (!open) return null

  return (
    <AlertDialog open={open} onOpenChange={next => { if (!next && !pending) onCancel() }}>
      <AlertDialogContent
        onEscapeKeyDown={event => {
          if (pending) event.preventDefault()
        }}
        onOpenAutoFocus={event => {
          const panel = event.target instanceof HTMLElement ? event.target : null
          const target = firstDialogField(panel, true) ?? confirmRef.current
          if (!target || target.matches(':disabled')) return
          event.preventDefault()
          target.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">{children}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => { if (!pending) onCancel() }}
            aria-disabled={pending || undefined}
          >
            Cancel
          </Button>
          <Button
            ref={confirmRef}
            type="button"
            variant={destructive ? 'destructive' : 'default'}
            disabled={disabled}
            aria-disabled={pending || disabled || undefined}
            onClick={() => { if (!pending && !disabled) onConfirm() }}
          >
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
