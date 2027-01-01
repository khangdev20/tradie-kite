import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SearchField, SwitchField, TextField, TextareaField } from '../form-controls'
import { SegmentedControl } from '../segmented-control'
import { Checkbox } from './checkbox'
import { Label } from './label'
import { NativeSelect, NativeSelectOption } from './native-select'

describe('Panel form controls (shadcn/ui New York)', () => {
  it('keeps labels, hints, validation references, native form values and focus refs', () => {
    const select = createRef<HTMLSelectElement>()
    render(
      <form aria-label="Job">
        <SearchField label="Find a customer" />
        <TextField label="Date" type="date" name="date" hint="Local time" aria-invalid aria-describedby="invalid-date" />
        <p id="invalid-date">Select another day</p>
        <TextareaField label="Notes" name="notes" hint="Internal only" />
        <Label>
          Day
          <NativeSelect ref={select} name="day">
            <NativeSelectOption value="mon">Monday</NativeSelectOption>
            <NativeSelectOption value="tue">Tuesday</NativeSelectOption>
          </NativeSelect>
        </Label>
        <Label><input type="radio" name="quote" value="1" />Quote 1</Label>
      </form>,
    )
    expect(screen.getByRole('searchbox', { name: 'Find a customer' })).toBeTruthy()
    const date = screen.getByLabelText('Date')
    expect(date.getAttribute('aria-invalid')).toBe('true')
    expect(date.getAttribute('aria-describedby')).toBe(`${screen.getByText('Local time').id} invalid-date`)
    const notes = screen.getByRole('textbox', { name: 'Notes' })
    expect(notes.getAttribute('aria-describedby')).toBe(screen.getByText('Internal only').id)
    expect(select.current).toBe(screen.getByRole('combobox', { name: 'Day' }))
    fireEvent.change(date, { target: { value: '2026-12-29' } })
    fireEvent.change(select.current!, { target: { value: 'tue' } })
    fireEvent.change(notes, { target: { value: 'New job' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Quote 1' }))
    const data = new FormData(screen.getByRole<HTMLFormElement>('form', { name: 'Job' }))
    expect(Object.fromEntries(data)).toEqual({ date: '2026-12-29', notes: 'New job', day: 'tue', quote: '1' })
  })

  it('moves the selection and focus together, including when arrow keys wrap', async () => {
    const change = vi.fn()
    function Period() {
      const [period, setPeriod] = useState<'day' | 'week'>('day')
      return (
        <SegmentedControl
          label="Schedule view"
          value={period}
          onChange={next => { change(next); setPeriod(next) }}
          options={[{ label: 'Day', value: 'day' }, { label: 'Week', value: 'week' }]}
        />
      )
    }
    render(<Period />)
    const day = screen.getByRole('radio', { name: 'Day', checked: true })
    const week = screen.getByRole('radio', { name: 'Week' })
    act(() => day.focus())
    fireEvent.keyDown(day, { key: 'ArrowLeft' })
    await waitFor(() => expect(document.activeElement).toBe(week))
    expect(week.getAttribute('aria-checked')).toBe('true')
    expect(week.dataset.on).toBe('true')
    fireEvent.keyDown(week, { key: 'ArrowDown' })
    await waitFor(() => expect(document.activeElement).toBe(day))
    expect(day.getAttribute('aria-checked')).toBe('true')
    expect(change.mock.calls).toEqual([['week'], ['day']])
  })

  it('does not turn a sample period into a working filter', () => {
    render(
      <SegmentedControl
        label="Sample period"
        value="a"
        options={[{ label: 'Today', value: 'a' }, { label: 'Month', value: 'b' }]}
      />,
    )
    const month = screen.getByRole('radio', { name: 'Month' })
    expect(month.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(month)
    expect(screen.getByRole('radio', { name: 'Today', checked: true })).toBeTruthy()
  })

  it('changes a job form section without submitting or adding a value to the payload', () => {
    const submit = vi.fn()
    function Job() {
      const [mode, setMode] = useState<'existing' | 'new'>('existing')
      return (
        <form aria-label="New job" onSubmit={event => { event.preventDefault(); submit() }}>
          <SegmentedControl
            label="Customer type"
            value={mode}
            onChange={setMode}
            options={[{ value: 'existing', label: 'Existing customer' }, { value: 'new', label: 'New customer' }]}
          />
          <TextField label="Job title" name="title" defaultValue="Inspection" />
        </form>
      )
    }
    render(<Job />)
    fireEvent.click(screen.getByRole('radio', { name: 'New customer' }))
    expect(screen.getByRole('radio', { name: 'New customer', checked: true })).toBeTruthy()
    expect(submit).not.toHaveBeenCalled()
    const data = new FormData(screen.getByRole<HTMLFormElement>('form', { name: 'New job' }))
    expect(Object.fromEntries(data)).toEqual({ title: 'Inspection' })
  })

  it('activates checkbox by label and a setting switch exactly once per click', () => {
    const checkbox = vi.fn()
    const toggle = vi.fn()
    function Preferences() {
      const [show, setShow] = useState(false)
      const [notify, setNotify] = useState(true)
      return (
        <>
          <Label>
            <Checkbox checked={show} onCheckedChange={value => { checkbox(value); setShow(value === true) }} />
            Show call button
          </Label>
          <SwitchField label="Notify me" checked={notify} onChange={value => { toggle(value); setNotify(value) }} />
        </>
      )
    }
    render(<Preferences />)
    fireEvent.click(screen.getByText('Show call button'))
    expect(screen.getByRole('checkbox', { name: 'Show call button', checked: true })).toBeTruthy()
    expect(checkbox.mock.calls).toEqual([[true]])
    const settings = screen.getByRole('switch', { name: 'Notify me' })
    fireEvent.click(settings)
    expect(settings.getAttribute('aria-checked')).toBe('false')
    expect(toggle.mock.calls).toEqual([[false]])
  })
})
