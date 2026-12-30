import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './button'

describe('Panel button', () => {
  it('keeps a single navigable link for the session prompt', () => {
    render(<Button variant="panel" asChild><a href="/sign-in">Sign in</a></Button>)
    const link = screen.getByRole('link', { name: 'Sign in' })
    expect(link.classList.contains('panel-btn')).toBe(true)
    expect(link.getAttribute('href')).toBe('/sign-in')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps the theme type size alongside a colour override and blocks clicks while loading', () => {
    const click = vi.fn()
    render(<Button className="text-tm-ink" loading onClick={click}>Continue</Button>)
    const button = screen.getByRole('button', { name: 'Continue' })
    expect(button.classList.contains('text-tm-body')).toBe(true)
    expect(button.classList.contains('text-tm-ink')).toBe(true)
    expect(button.classList.contains('text-primary-foreground')).toBe(false)
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(button)
    expect(click).not.toHaveBeenCalled()
  })
})
