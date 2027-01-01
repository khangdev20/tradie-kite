'use client'

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { ZodError } from 'zod'
import { AlertCircle } from 'lucide-react'
import { TextField } from './form-controls'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

const FIELD_SELECTOR = 'input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)'

/** Find the first visible editable control in a dialog, skipping hidden steps and radios. */
export function firstDialogField(container: HTMLElement | null, includeSelect = false): HTMLElement | null {
  if (!container) return null
  const selector = includeSelect
    ? FIELD_SELECTOR
    : 'input:not([type=hidden]):not([type=radio]):not(:disabled), textarea:not(:disabled), select:not(:disabled)'
  for (const el of container.querySelectorAll<HTMLElement>(selector)) {
    if (el.getAttribute('aria-hidden') === 'true' || el.tabIndex < 0) continue
    if (el.closest('[hidden], [aria-hidden="true"]')) continue
    return el
  }
  return null
}

/** One key per write intent. Retrying an unchanged form never creates a second record. */
export function useIntentKey() {
  const intent = useRef<{ body: string; key: string } | null>(null)
  return (value: unknown) => {
    const body = JSON.stringify(value)
    if (intent.current?.body !== body) intent.current = { body, key: crypto.randomUUID() }
    return intent.current.key
  }
}

export type FormIssues = Record<string, string>

export function fieldIssues(error: ZodError): FormIssues {
  const issues: FormIssues = {}
  for (const issue of error.issues) {
    const name = String(issue.path[0])
    issues[name] ??= issue.code === 'too_small' ? 'Enter a value for this field.'
      : issue.code === 'too_big' ? 'This entry is too long.'
        : 'Check this value and try again.'
  }
  if (issues.phone || issues.customerPhone) issues[issues.phone ? 'phone' : 'customerPhone'] = 'Enter a phone number between 5 and 20 characters.'
  if (issues.email) issues.email = 'Enter a valid email address.'
  if (issues.day) issues.day = 'Choose a date.'
  if (issues.time) issues.time = 'Choose a time.'
  if (issues.customerId) issues.customerId = 'Select a customer.'
  return issues
}

export function EntryField(props: ComponentProps<typeof TextField>) {
  return <TextField {...props} />
}

type FormDialogProps = {
  title: string
  submitLabel: string
  onSubmit: (data: FormData) => void
  onCancel: () => void
  children: ReactNode
  pending: boolean
  error?: string
  issues?: FormIssues
  dirty?: boolean
  hideCancel?: boolean
  wide?: boolean
  onBack?: () => void
  disabled?: boolean
}

/** Mount while open. Escape and Cancel share the same pending and draft checks. */
export function FormDialog({
  title, submitLabel, children, onSubmit, onCancel, onBack, pending, error, issues, dirty, disabled, hideCancel, wide,
}: FormDialogProps) {
  const dialog = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [changed, setChanged] = useState(false)
  const unsaved = dirty ?? changed

  useEffect(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    return () => {
      if (opener.current?.isConnected) opener.current.focus()
    }
  }, [])

  function focusStep() {
    const target = firstDialogField(dialog.current) ?? heading.current
    target?.focus()
  }

  // Only move focus on open or a deliberate step change, never during typing.
  useEffect(focusStep, [title])

  useEffect(() => {
    if (!unsaved) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [unsaved])

  useEffect(() => {
    if (issues) dialog.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [issues])

  function cancel() {
    if (!pending && (!unsaved || window.confirm('Discard your unsaved changes?'))) onCancel()
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) cancel() }}>
      <DialogContent
        ref={dialog}
        showCloseButton={false}
        aria-describedby={undefined}
        className={`max-h-[90dvh] overflow-y-auto p-0 ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}
        onOpenAutoFocus={event => { event.preventDefault(); focusStep() }}
        onEscapeKeyDown={event => {
          if (pending) {
            event.preventDefault()
            return
          }
          event.preventDefault()
          cancel()
        }}
        onPointerDownOutside={event => {
          event.preventDefault()
          cancel()
        }}
      >
        <form
          noValidate
          onChange={() => setChanged(true)}
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending && !disabled) onSubmit(new FormData(event.currentTarget))
          }}
        >
          <DialogHeader className="border-b px-6 py-4 text-left">
            <DialogTitle tabIndex={-1} ref={heading} className="text-lg font-semibold outline-none">
              {title}
            </DialogTitle>
          </DialogHeader>

          <fieldset disabled={pending} className="min-w-0 space-y-4 p-6">
            {children}
            {issues && Object.keys(issues).length > 0 && (
              <p role="alert" className="text-sm font-medium text-destructive">
                Check the highlighted fields.
              </p>
            )}
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" aria-hidden="true" />
                <AlertDescription className="break-words">{error}</AlertDescription>
              </Alert>
            )}
          </fieldset>

          <DialogFooter className="border-t bg-muted/30 px-6 py-4 sm:justify-between">
            <div className="flex items-center gap-2">
              {!hideCancel && (
                <Button type="button" variant="outline" disabled={pending} onClick={cancel}>
                  Cancel
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {onBack && (
                <Button type="button" variant="secondary" disabled={pending} onClick={onBack}>
                  Edit
                </Button>
              )}
              <Button type="submit" disabled={disabled} aria-disabled={pending || disabled || undefined}>
                {pending ? 'Saving…' : submitLabel}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
