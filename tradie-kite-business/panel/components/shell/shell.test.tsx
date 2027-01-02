import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { DashboardShell } from '../../app/dashboard/DashboardShell'
import { AccountMenu } from './AccountMenu'

const state = vi.hoisted(() => ({
  pathname: '/dashboard',
  role: 'manager',
  websiteAddonEnabled: false,
  hasWebsitePlan: false,
  signOut: vi.fn(),
  push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({ push: state.push }),
}))
vi.mock('../../app/panel-session', () => ({
  usePanelSession: () => ({
    orgName: 'Panel Demo',
    role: state.role,
    websiteAddonEnabled: state.websiteAddonEnabled,
    hasWebsitePlan: state.hasWebsitePlan,
    timezone: 'Australia/Brisbane',
  }),
  usePanelSessionActions: () => ({ signOut: state.signOut, signingOut: false, notice: 'Try again.' }),
}))
vi.mock('../../components/new-job', () => ({
  NewJobForm: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="New job">
      <button type="button" onClick={onClose}>Close new job</button>
    </div>
  ),
}))

describe('Business Panel shell (ADR-0188 Collapsible Icon-Rail Sidebar)', () => {
  beforeEach(() => {
    document.cookie = 'sidebar_state=; path=/; max-age=0'
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 })
  })

  it('starts collapsed as an icon-rail on desktop, expands on toggle, and omits Website Add-on routes (ADR-0173)', () => {
    state.pathname = '/dashboard'
    state.role = 'owner'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Overview</DashboardShell>)

    const sidebar = document.querySelector('[data-slot="sidebar"]')!
    expect(sidebar.getAttribute('data-state')).toBe('collapsed')

    const nav = screen.getByRole('navigation', { name: 'Control panel' })
    expect(within(nav).getByRole('link', { name: 'Enquiries' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Payments' })).toBeTruthy()
    expect(within(nav).getByRole('button', { name: 'Reports' })).toBeTruthy()
    expect(within(nav).queryByRole('link', { name: 'Sites' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Domain' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Traffic' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Templates' })).toBeNull()
    expect(document.querySelector('.tm-os')).toBeNull()

    const toggle = screen.getByRole('button', { name: 'Expand sidebar' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(sidebar.getAttribute('data-state')).toBe('expanded')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' }).getAttribute('aria-expanded')).toBe('true')
    expect(within(nav).getByRole('link', { name: 'Reports' })).toBeTruthy()
  })

  it('opens a flyout submenu for grouped routes in collapsed rail mode and opens New Job from the bottom + CTA', async () => {
    state.pathname = '/dashboard/insights'
    state.role = 'owner'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Insights</DashboardShell>)

    const nav = screen.getByRole('navigation', { name: 'Control panel' })
    const reportsTrigger = within(nav).getByRole('button', { name: 'Reports' })
    expect(reportsTrigger.getAttribute('data-active')).toBe('true')
    fireEvent.click(reportsTrigger)
    const menu = await screen.findByRole('menu', { name: 'Reports pages' })
    expect(within(menu).getByRole('menuitem', { name: 'BAS & GST' })).toBeTruthy()
    expect(within(menu).getByRole('menuitem', { name: 'Insights & Digest' })).toBeTruthy()
    expect(within(menu).getByRole('menuitem', { name: 'Monday Digest' })).toBeTruthy()
    fireEvent.keyDown(menu, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Reports pages' })).toBeNull())

    const newJobBtn = screen.getByRole('button', { name: 'New job' })
    expect(newJobBtn.closest('[data-slot="sidebar"]')).toBeTruthy()
    fireEvent.click(newJobBtn)
    expect(await screen.findByRole('dialog', { name: 'New job' })).toBeTruthy()
  })

  it('opens the mobile sidebar sheet and scopes navigation for managers', async () => {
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
    expect(within(sheet).getByRole('link', { name: 'Receivables' })).toBeTruthy()
    expect(within(sheet).queryByRole('link', { name: 'Payments' })).toBeNull()
    expect(within(sheet).queryByRole('link', { name: 'Reports' })).toBeNull()
    expect(within(sheet).queryByRole('link', { name: 'Sites' })).toBeNull()
    fireEvent.keyDown(sheet, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('places Search Cmd+K and AccountMenu in the solid top header without backdrop-blur', () => {
    state.pathname = '/dashboard/quotes'
    state.role = 'owner'
    state.websiteAddonEnabled = false
    state.hasWebsitePlan = false
    render(<DashboardShell>Quotes content</DashboardShell>)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('main').textContent).toContain('Quotes content')
    const header = document.querySelector('header')!
    expect(header.className).not.toContain('backdrop-blur')
    expect(header.textContent).toContain('Australia/Brisbane')
    expect(screen.getByRole('button', { name: /Panel Demo/ }).closest('header')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Search pages and actions' }).closest('header')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe('Try again.')
  })

  it('filters Cmd+K command search by role and excludes Owner routes for Managers', async () => {
    state.pathname = '/dashboard'
    state.role = 'manager'
    state.push.mockClear()
    render(<DashboardShell>Manager view</DashboardShell>)
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Search pages and actions' })
    expect(within(dialog).getByRole('option', { name: /Field Receivables/ })).toBeTruthy()
    expect(within(dialog).queryByRole('option', { name: /Reports & BAS/ })).toBeNull()
    expect(within(dialog).queryByRole('option', { name: /Payments & Invoices/ })).toBeNull()
    const input = within(dialog).getByRole('combobox', { name: 'Search pages and actions' })
    fireEvent.change(input, { target: { value: 'schedule' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(state.push).toHaveBeenCalledWith('/dashboard/schedule')
  })

  it('does not trigger Cmd/Ctrl+B or Cmd/Ctrl+K shortcuts while typing inside an input', () => {
    state.pathname = '/dashboard'
    state.role = 'owner'
    render(
      <DashboardShell>
        <input aria-label="Job title" />
      </DashboardShell>,
    )
    const sidebar = document.querySelector('[data-slot="sidebar"]')!
    expect(sidebar.getAttribute('data-state')).toBe('collapsed')
    const input = screen.getByRole('textbox', { name: 'Job title' })
    input.focus()
    fireEvent.keyDown(input, { key: 'b', ctrlKey: true })
    expect(sidebar.getAttribute('data-state')).toBe('collapsed')
    fireEvent.keyDown(input, { key: 'k', metaKey: true })
    expect(screen.queryByRole('dialog', { name: 'Search pages and actions' })).toBeNull()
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
