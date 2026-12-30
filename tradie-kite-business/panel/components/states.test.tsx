import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
  PlanMissingState,
  SampleDataTag,
  StaleBanner,
} from './states'

describe('shared async states', () => {
  it('LoadingState announces busy', () => {
    render(<LoadingState label="Loading enquiries" />)
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(region.getAttribute('aria-label')).toBe('Loading enquiries')
  })

  it('ErrorState is an alert with a working Retry', () => {
    const onRetry = vi.fn()
    render(<ErrorState message="Couldn’t load enquiries." onRetry={onRetry} />)
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t load enquiries.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('EmptyState shows title and message', () => {
    render(<EmptyState title="No enquiries yet" message="Publish your site to start receiving them." />)
    expect(screen.getByText('No enquiries yet')).toBeTruthy()
    expect(screen.getByText('Publish your site to start receiving them.')).toBeTruthy()
  })

  it('ForbiddenState does not render data', () => {
    render(<ForbiddenState />)
    expect(screen.getByRole('alert').textContent).toContain('Only the owner can see this.')
  })

  it('PlanMissingState offers a safe return route for each role', () => {
    const { rerender } = render(<PlanMissingState plan="website" />)
    expect(screen.getByText(/current plan doesn’t include a website/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to overview' }).getAttribute('href')).toBe('/dashboard')
    rerender(<PlanMissingState plan="website" role="manager" />)
    expect(screen.getByText(/Ask the business owner/)).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe('/dashboard')
  })

  it('StaleBanner marks data out of date with Retry', () => {
    render(<StaleBanner onRetry={() => {}} />)
    expect(screen.getByRole('status').textContent).toContain('out of date')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('SampleDataTag is visible and labelled', () => {
    render(<SampleDataTag />)
    expect(screen.getByText('Sample data')).toBeTruthy()
  })
})