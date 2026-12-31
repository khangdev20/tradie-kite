import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DashboardShell } from '../../app/dashboard/DashboardShell'
import { AccountMenu } from './AccountMenu'

const state = vi.hoisted(() => ({
  pathname: '/dashboard',
  role: 'manager',
  websiteAddonEnabled: false,
  hasWebsitePlan: false,
  signOut: vi.fn(),
}))

vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }))
vi.mock('../../app/panel-session', () => ({
  usePanelSession: () => ({
    orgName: 'Panel Demo',
    role: state.role,
    websiteAddonEnabled: state.websiteAddonEnabled,
    hasWebsitePlan: state.hasWebsitePlan,
  }),
  usePanelSessionActions: () => ({ signOut: state.signOut, signingOut: false, notice: 'Try again.' }),
}))

describe('Business Panel shell', () => {
  it('omits Website Add-on navigation in standalone Panel mode (ADR-0173)', () => {
    state.pathname = '/dashboard'
    state.role = 'owner'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Overview</DashboardShell>)
    const nav = screen.getByRole('navigation', { name: 'Control panel' })
    expect(within(nav).getByRole('link', { name: 'Enquiries' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Payments' })).toBeTruthy()
    expect(within(nav).queryByRole('link', { name: 'Sites' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Domain' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Traffic' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Templates' })).toBeNull()
  })

  it('opens the compact mobile sheet under the current theme and closes the account menu first', async () => {
    state.pathname = '/dashboard'
    state.role = 'manager'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Jobs</DashboardShell>)
    const trigger = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(trigger)
    const sheet = screen.getByRole('dialog', { name: 'Business navigation' })
    expect(sheet.closest('.panel-work .tm-os')).toBeTruthy()
    expect(within(sheet).getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe('page')
    expect(within(sheet).queryByRole('link', { name: 'Payments' })).toBeNull()
    expect(within(sheet).queryByRole('link', { name: 'Sites' })).toBeNull()
    const account = within(sheet).getByRole('button', { name: /Panel Demo/ })
    fireEvent.keyDown(account, { key: 'ArrowDown' })
    const menu = within(sheet).getByRole('menu', { name: 'Team and account' })
    expect(menu.closest('.panel-work .tm-os')).toBeTruthy()
    const signOut = within(menu).getByRole('menuitem', { name: 'Sign out' })
    await waitFor(() => expect(document.activeElement).toBe(signOut))
    fireEvent.keyDown(signOut, { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(account))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(state.signOut).not.toHaveBeenCalled()
    fireEvent.keyDown(account, { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['/dashboard/templates/store', 'Templates'],
    ['/sites', 'Sites'],
    ['/edit-site', 'Edit site'],
    ['/dashboard/domain', 'Domain'],
    ['/dashboard/traffic', 'Traffic'],
  ])('keeps navigation and a single account menu in the sidebar for %s when Website Add-on is enabled', (path, label) => {
    state.pathname = path
    state.role = 'owner'
    state.websiteAddonEnabled = true
    state.hasWebsitePlan = true
    render(<DashboardShell>Content</DashboardShell>)
    const nav = screen.getByRole('navigation', { name: 'Control panel' })
    expect(nav.closest('.panel-work .tm-os')).toBeTruthy()
    expect(within(nav).getByRole('link', { name: label }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: /Panel Demo/ }).closest('aside')).toBeTruthy()
    expect(screen.getByRole('main').textContent).toBe('Content')
  })

  it('keeps the comfortable header on the standalone template preview', () => {
    state.pathname = '/dashboard/templates/preview'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Templates</DashboardShell>)
    const nav = screen.getByRole('navigation', { name: 'Business' })
    expect(nav.closest('.tm-os')).toBeNull()
    const account = screen.getByRole('button', { name: /Panel Demo/ })
    expect(account.closest('header')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('Try again.')
    fireEvent.click(account)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(state.signOut).toHaveBeenCalledTimes(1)
  })

  it('cycles through the account actions on Tab and Shift+Tab', async () => {
    render(<AccountMenu
      account={{ name: 'Panel Demo', initials: 'PD', meta: 'Owner' }}
      options={[{ name: 'Business overview', initials: 'PD', href: '/dashboard' }]}
      onSignOut={vi.fn()}
      signingOut={false}
    />)
    fireEvent.keyDown(screen.getByRole('button', { name: /Panel Demo/ }), { key: 'Enter' })
    const overview = screen.getByRole('menuitem', { name: 'Business overview' })
    const signOut = screen.getByRole('menuitem', { name: 'Sign out' })
    await waitFor(() => expect(document.activeElement).toBe(overview))
    fireEvent.keyDown(overview, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(signOut)
    fireEvent.keyDown(signOut, { key: 'Tab' })
    expect(document.activeElement).toBe(overview)
  })
})
