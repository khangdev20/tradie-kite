import React from 'react'
import { StatStrip, lightPalette, darkPalette } from '../src'
import { renderWithTheme, SCHEMES } from './helpers'
import { fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

const ITEMS = [
  { value: '3', label: 'Jobs' },
  { value: '2', label: 'To invoice' },
  { value: '$1,240', label: 'Expected' },
]

describe.each(SCHEMES)('StatStrip (%s)', (scheme) => {
  it('each column is one accessible element reading label: value', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    expect(screen.getByLabelText('Jobs: 3')).toBeTruthy()
    expect(screen.getByLabelText('To invoice: 2')).toBeTruthy()
    expect(screen.getByLabelText('Expected: $1,240')).toBeTruthy()
  })

  it('renders both orders', () => {
    const { unmount } = renderWithTheme(<StatStrip items={ITEMS} order="labelFirst" />, scheme)
    expect(screen.getByText('Jobs')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    unmount()
    renderWithTheme(<StatStrip items={ITEMS} order="valueFirst" />, scheme)
    expect(screen.getByText('3')).toBeTruthy()
  })

  it('splits columns into equal centered widths with symmetric padding around dividers', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    const style = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style)
    for (const label of ['Jobs: 3', 'To invoice: 2', 'Expected: $1,240']) {
      const cell = style(label)
      expect(cell.flex).toBe(1)
      expect(cell.alignItems).toBe('center')
      expect(cell.justifyContent).toBe('center')
      expect(cell.paddingHorizontal).toBeGreaterThan(0)
    }
    expect(style('Jobs: 3').borderLeftWidth).toBeUndefined()
    expect(style('To invoice: 2').borderLeftWidth).toBe(1)
    expect(style('Expected: $1,240').borderLeftWidth).toBe(1)
  })

  it('keeps a long figure on one line by shrinking it', () => {
    renderWithTheme(<StatStrip items={ITEMS} />, scheme)
    const value = screen.getByText('$1,240')
    expect(value.props.numberOfLines).toBe(1)
    expect(value.props.adjustsFontSizeToFit).toBe(true)
  })

  it('turns items with onPress into accessible buttons and supports accent tone', () => {
    const onPress = jest.fn()
    const p = scheme === 'dark' ? darkPalette : lightPalette
    renderWithTheme(
      <StatStrip
        items={[
          { value: '2', label: 'To invoice', tone: 'accent', onPress, accessibilityHint: 'Opens invoices' },
          { value: '$339.90', label: 'Expected' },
        ]}
      />,
      scheme,
    )
    const btn = screen.getByRole('button', { name: 'To invoice: 2' })
    fireEvent.press(btn)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(StyleSheet.flatten(screen.getByText('2').props.style).color).toBe(p.accentText)
  })
})
