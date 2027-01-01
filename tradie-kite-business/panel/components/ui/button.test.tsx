import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LoadingButton } from '../action-button'
import { Button } from './button'

describe('Panel button (shadcn/ui New York)', () => {
  it('renders a single navigable link when asChild is used', () => {
    render(<Button variant="outline" asChild><a href="/sign-in">Sign in</a></Button>)
    const link = screen.getByRole('link', { name: 'Sign in' })
    expect(link.getAttribute('data-slot')).toBe('button')
    expect(link.getAttribute('href')).toBe('/sign-in')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('defaults button type to button and blocks clicks while loading', () => {
    const click = vi.fn()
    render(<LoadingButton loading onClick={click}>Continue</LoadingButton>)
    const button = screen.getByRole('button', { name: 'Continue' })
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect((button as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button)
    expect(click).not.toHaveBeenCalled()
  })
})
