'use client'

import { useEffect, useRef, type ReactNode } from 'react'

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
  const panelRef = useRef<HTMLDivElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)
  const cancelRef = useRef(onCancel)
  const pendingRef = useRef(pending)

  // Parent callbacks change as the user types. Keep the original focus target throughout.
  useEffect(() => { pendingRef.current = pending; cancelRef.current = onCancel }, [pending, onCancel])

  useEffect(() => {
    if (!open) return
    restoreRef.current = document.activeElement as HTMLElement | null
    const input = panelRef.current?.querySelector<HTMLElement>('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)')
    const initial = input ?? confirmRef.current
    initial?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!pendingRef.current) cancelRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        ':is(button, [href], input, select, textarea, [tabindex]):not([tabindex="-1"]):not(:disabled)',
      )
      if (!focusables || focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      restoreRef.current?.focus()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-tm-card border border-tm-hairline bg-tm-surface p-6 shadow-lg"
      >
        <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
        <div className="mt-2 text-[13px] leading-5 text-tm-muted">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="panel-btn panel-btn-secondary" onClick={() => { if (!pending) onCancel() }} aria-disabled={pending}>
            Cancel
          </button>
          <button ref={confirmRef} type="button" className="panel-btn min-h-12!" disabled={disabled} onClick={() => { if (!pending) onConfirm() }} aria-disabled={pending || disabled}>
            {pending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}