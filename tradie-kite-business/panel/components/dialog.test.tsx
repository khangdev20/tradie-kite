import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { HarbourPreview } from '../app/dashboard/templates/HarbourPreview'
import { ConfirmDialog } from './confirm'
import { EntryField, FormDialog } from './form-dialog'

describe('Panel dialogs (shadcn/ui Dialog & AlertDialog)', () => {
  it('skips hidden controls and guards an unsaved draft on Escape', () => {
    const onCancel = vi.fn()
    const onSubmit = vi.fn()
    const discard = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const form = (pending: boolean) => (
      <FormDialog title="Add job" submitLabel="Save" pending={pending} onSubmit={onSubmit} onCancel={onCancel}>
        <input type="hidden" name="jobId" value="demo" />
        <input type="radio" aria-hidden="true" tabIndex={-1} />
        <div hidden><input name="previousStep" /></div>
        <EntryField label="Job title" name="title" />
      </FormDialog>
    )
    const { rerender } = render(form(false))
    expect(screen.getByRole('dialog', { name: 'Add job' })).toBeTruthy()
    const input = screen.getByRole('textbox', { name: 'Job title' })
    expect(document.activeElement).toBe(input)
    fireEvent.change(input, { target: { value: 'Replace tap' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(discard).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit.mock.calls[0]![0].get('title')).toBe('Replace tap')

    rerender(form(true))
    const saving = screen.getByRole('button', { name: 'Saving…' })
    fireEvent.click(saving)
    fireEvent.keyDown(saving, { key: 'Escape' })
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(discard).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()

    rerender(form(false))
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(discard).toHaveBeenCalledTimes(2)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('uses AlertDialog, ignores backdrop clicks, and locks repeated commands while pending', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    const confirmation = (pending: boolean) => (
      <ConfirmDialog open title="Publish?" confirmLabel="Publish" pending={pending} onConfirm={onConfirm} onCancel={onCancel}>
        The draft will be public.
      </ConfirmDialog>
    )
    const { rerender } = render(confirmation(false))
    expect(screen.getByRole('alertdialog', { name: 'Publish?' })).toBeTruthy()
    const publish = screen.getByRole('button', { name: 'Publish' })
    expect(document.activeElement).toBe(publish)
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]')!
    fireEvent.pointerDown(overlay)
    fireEvent.click(overlay)
    expect(onCancel).not.toHaveBeenCalled()
    fireEvent.click(publish)
    rerender(confirmation(true))
    fireEvent.click(publish)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.keyDown(publish, { key: 'Escape' })
    expect(onCancel).not.toHaveBeenCalled()
    expect(onConfirm).toHaveBeenCalledTimes(1)
    rerender(confirmation(false))
    fireEvent.keyDown(publish, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('returns focus to Publish when the Harbour preview dialog is cancelled', async () => {
    render(<HarbourPreview purchase />)
    const dialog = screen.getByRole('dialog', { name: 'Publish with Harbour' })
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    const trigger = screen.getByRole('button', { name: 'Publish' })
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Harbour is yours.')).toBeNull()
  })
})
