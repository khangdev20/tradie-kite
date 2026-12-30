'use client'

import { DashInput } from './ui/input'
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@tradiemate/ui'
import type { ZodError } from 'zod'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle, firstDialogField } from './ui/dialog'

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

export function EntryField({ error, className, ...props }: ComponentProps<typeof DashInput> & { error?: string }) {
  const id = useId()
  return (
    <div className="min-w-0">
      <DashInput {...props} className={cn('min-h-11! min-w-0 text-base! sm:text-sm!', className)}
        aria-invalid={!!error} aria-describedby={error ? id : undefined} />
      {error && <p className="mt-1 text-[13px] text-tm-danger-text" id={id}>{error}</p>}
    </div>
  )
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
  onBack?: () => void
  disabled?: boolean
}

/** Mount while open. Escape and Cancel share the same pending and draft checks. */
export function FormDialog({
  title, submitLabel, children, onSubmit, onCancel, onBack, pending, error, issues, dirty, disabled, hideCancel,
}: FormDialogProps) {
  const dialog = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [changed, setChanged] = useState(false)
  const unsaved = dirty ?? changed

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
      <DialogContent ref={dialog} aria-describedby={undefined} className="max-w-lg shadow-lg"
        onOpenAutoFocus={event => { event.preventDefault(); focusStep() }}>
        <form noValidate onChange={() => setChanged(true)}
          onSubmit={(event) => {
            event.preventDefault()
            if (!pending && !disabled) onSubmit(new FormData(event.currentTarget))
          }}>
          <DialogTitle tabIndex={-1} ref={heading} className="px-5 pt-5 text-lg! outline-none">{title}</DialogTitle>
          <fieldset disabled={pending} className="min-w-0 space-y-4 p-5">
            {children}
            {issues && Object.keys(issues).length > 0 && <p role="alert" className="text-tm-danger-text">Check the highlighted fields.</p>}
            {error && <p role="alert" className="break-words rounded-tm-os-control bg-tm-danger-tint p-3 text-[13px] text-tm-danger-text">{error}</p>}
          </fieldset>
          <DialogFooter className="items-center border-t border-tm-os-line p-4">
            {!hideCancel && <Button type="button" className="mr-auto min-h-11!" variant="secondary" disabled={pending} onClick={cancel}>Cancel</Button>}
            {onBack && <Button type="button" className="min-h-11!" variant="secondary" disabled={pending} onClick={onBack}>Edit</Button>}
            <Button type="submit" className="min-h-12!" disabled={disabled} aria-disabled={pending || disabled}>{pending ? 'Saving…' : submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
