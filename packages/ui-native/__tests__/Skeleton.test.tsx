import React from 'react'
import { Skeleton, SkeletonCard, SkeletonList, SkeletonStatStrip, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, mockReduceMotion, SCHEMES } from './helpers'
import { act, screen } from '@testing-library/react-native'

describe.each(SCHEMES)('Skeleton (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('uses theme fill colour and stays static under Reduce Motion', async () => {
    const spy = mockReduceMotion(true)
    try {
      renderWithTheme(<Skeleton testID="sk" width={120} height={16} />, scheme)
      await act(async () => {
        await Promise.resolve()
      })
      const node = screen.getByTestId('sk', { includeHiddenElements: true })
      const style = flat(node.props.style)
      expect(style.backgroundColor).toBe(p.fill)
      expect(style.width).toBe(120)
      expect(style.height).toBe(16)
      expect(node.props.accessibilityElementsHidden).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })

  it('onFill uses hairlineOnFill for contrast inside fill cards', () => {
    renderWithTheme(<Skeleton testID="sk" height={20} circle onFill />, scheme)
    const node = screen.getByTestId('sk', { includeHiddenElements: true })
    const style = flat(node.props.style)
    expect(style.backgroundColor).toBe(p.hairlineOnFill)
    expect(style.borderRadius).toBe(10)
  })

  it('presets expose a single busy accessible region', () => {
    renderWithTheme(
      <>
        <SkeletonStatStrip testID="ss" columns={3} accessibilityLabel="Loading summary" />
        <SkeletonCard testID="sc" variant="hero" accessibilityLabel="Loading next job" />
        <SkeletonList testID="sl" rows={4} avatar accessibilityLabel="Loading jobs" />
      </>,
      scheme,
    )
    expect(screen.getByTestId('ss').props.accessibilityState).toEqual({ busy: true })
    expect(screen.getByLabelText('Loading summary')).toBeTruthy()
    expect(screen.getByTestId('sc').props.accessibilityState).toEqual({ busy: true })
    expect(screen.getByLabelText('Loading next job')).toBeTruthy()
    expect(screen.getByTestId('sl').props.accessibilityState).toEqual({ busy: true })
    expect(screen.getByLabelText('Loading jobs')).toBeTruthy()
  })
})
