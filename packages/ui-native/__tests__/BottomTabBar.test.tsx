import React from 'react'
import { BottomTabBar, DEFAULT_TABS, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('BottomTabBar (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('is a tablist of tabs with selected state', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="today" onSelect={() => {}} />, scheme)
    expect(screen.UNSAFE_getByProps({ accessibilityRole: 'tablist' })).toBeTruthy()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(screen.getByRole('tab', { name: 'Today', selected: true })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Jobs', selected: false })).toBeTruthy()
  })

  it('fits each label on one line while keeping system text scaling enabled', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="invoices" onSelect={() => {}} />, scheme)
    for (const { label } of DEFAULT_TABS) {
      const text = screen.getByText(label)
      expect(text.props.numberOfLines).toBe(1)
      expect(text.props.adjustsFontSizeToFit).toBe(true)
      expect(text.props.allowFontScaling).not.toBe(false)
    }
    expect(screen.getByRole('tab', { name: 'Invoices', selected: true })).toBeTruthy()
  })

  it('selects via onSelect and speaks the badge count', () => {
    const onSelect = jest.fn()
    renderWithTheme(
      <BottomTabBar
        items={DEFAULT_TABS.map((t) => (t.key === 'invoices' ? { ...t, badgeCount: 2 } : t))}
        activeKey="today"
        onSelect={onSelect}
      />,
      scheme,
    )
    fireEvent.press(screen.getByRole('tab', { name: 'Invoices, 2 new' }))
    expect(onSelect).toHaveBeenCalledWith('invoices')
  })

  it('floats on an opaque surface with a full selected pill and 48dp targets', () => {
    const onSelect = jest.fn()
    renderWithTheme(<BottomTabBar floating items={DEFAULT_TABS} activeKey="jobs" onSelect={onSelect} />, scheme)
    const dock = screen.UNSAFE_getByProps({ accessibilityRole: 'tablist' })
    expect(flat(dock.props.style).backgroundColor).toBe(p.surface)
    expect(flat(dock.props.style).elevation).toBeGreaterThan(0)
    const jobs = screen.getByRole('tab', { name: 'Jobs', selected: true })
    expect(flat(jobs.props.style).backgroundColor).toBe(p.ctaTint)
    for (const tab of screen.getAllByRole('tab')) expect(flat(tab.props.style).minHeight).toBeGreaterThanOrEqual(48)
    fireEvent.press(screen.getByRole('tab', { name: 'Profile' }))
    expect(onSelect).toHaveBeenCalledWith('profile')
  })

  it('tabs are at least 60 tall on the canvas with a hairline top', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="today" onSelect={() => {}} />, scheme)
    const tab = screen.getByRole('tab', { name: 'Today' })
    expect(flat(tab.props.style).minHeight).toBe(60)
    const root = screen.UNSAFE_root.find((n) => flat(n.props.style).borderTopWidth === 1)
    expect(flat(root.props.style).backgroundColor).toBe(p.bg)
  })

  it('highlights the active tab with a ctaTint pill and accentText label', () => {
    renderWithTheme(<BottomTabBar items={DEFAULT_TABS} activeKey="profile" onSelect={() => {}} />, scheme)
    const pill = screen.getByTestId('tab-pill-profile')
    expect(flat(pill.props.style).backgroundColor).toBe(p.ctaTint)
    expect(screen.queryByTestId('tab-pill-today')).toBeNull()
    expect(flat(screen.getByText('Profile').props.style).color).toBe(p.accentText)
    expect(flat(screen.getByText('Today').props.style).color).toBe(p.textSubtle)
  })
})
