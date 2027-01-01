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

describe('Business Panel shell (shadcn/ui New York)', () => {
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
    expect(document.querySelector('.tm-os')).toBeNull()
  })

  it('opens the mobile sidebar sheet and closes the account menu first on Escape', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 })
    state.pathname = '/dashboard'
    state.role = 'manager'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Jobs</DashboardShell>)
    const trigger = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(trigger)
    const sheet = await screen.findByRole('dialog', { name: 'Business navigation' })
    expect(within(sheet).getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe('page')
    expect(within(sheet).queryByRole('link', { name: 'Payments' })).toBeNull()
    expect(within(sheet).queryByRole('link', { name: 'Sites' })).toBeNull()
    const account = within(sheet).getByRole('button', { name: /Panel Demo/ })
    fireEvent.keyDown(account, { key: 'ArrowDown' })
    const menu = screen.getByRole('menu', { name: 'Team and account' })
    const signOut = within(menu).getByRole('menuitem', { name: 'Sign out' })
    await waitFor(() => expect(document.activeElement).toBe(signOut))
    fireEvent.keyDown(signOut, { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(account))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(state.signOut).not.toHaveBeenCalled()
    fireEvent.keyDown(account, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 })
  })

  it('places the account menu in the sidebar footer and renders one main landmark', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 })
    state.pathname = '/dashboard/quotes'
    state.role = 'owner'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Quotes content</DashboardShell>)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('main').textContent).toContain('Quotes content')
    const account = screen.getByRole('button', { name: /Panel Demo/ })
    expect(account.closest('[data-slot="sidebar-footer"]')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('Try again.')
  })

  it('does not trigger the Cmd/Ctrl+B sidebar shortcut while typing inside an input', () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 })
    state.pathname = '/dashboard'
    state.role = 'owner'
    render(
      <DashboardShell>
        <input aria-label="Job title" />
      </DashboardShell>,
    )
    const sidebar = document.querySelector('[data-slot="sidebar"]')!
    expect(sidebar.getAttribute('data-state')).toBe('expanded')
    const input = screen.getByRole('textbox', { name: 'Job title' })
    input.focus()
    fireEvent.keyDown(input, { key: 'b', ctrlKey: true })
    expect(sidebar.getAttribute('data-state')).toBe('expanded')
  })

  it('cycles through the account actions on Tab and Shift+Tab', async () => {
    render(
      <AccountMenu
        account={{ name: 'Panel Demo', initials: 'PD', meta: 'Owner' }}
        options={[{ name: 'Business overview', initials: 'PD', href: '/dashboard' }]}
        onSignOut={vi.fn()}
        signingOut={false}
      />,
    )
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
