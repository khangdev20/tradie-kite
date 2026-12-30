import React from 'react'
import { NavHeader, CompactHeaderBar, AppText, ThemeProvider, lightPalette, darkPalette } from '../src'
import { renderWithTheme, flat, mockReduceMotion, SCHEMES } from './helpers'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Animated, useWindowDimensions } from 'react-native'

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))

beforeEach(() => {
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
})

describe.each(SCHEMES)('NavHeader (%s)', (scheme) => {
  const p = scheme === 'dark' ? darkPalette : lightPalette

  it('title has header role; leading back button is labelled', () => {
    const onLeadingPress = jest.fn()
    renderWithTheme(<NavHeader title="Design catalog" onLeadingPress={onLeadingPress} />, scheme)
    expect(screen.getByRole('header', { name: 'Design catalog' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(onLeadingPress).toHaveBeenCalledTimes(1)
  })

  it('close leading reads Close and can be overridden', () => {
    const { unmount } = renderWithTheme(<NavHeader title="New job" leading="close" />, scheme)
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    unmount()
    renderWithTheme(<NavHeader title="New job" leading="close" leadingLabel="Cancel" />, scheme)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('leading none renders no leading button', () => {
    renderWithTheme(<NavHeader title="Inbox" leading="none" />, scheme)
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('keeps the title centered with large text and a wide action', async () => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 })
    const markRead = jest.fn()
    renderWithTheme(
      <NavHeader title="Notifications" actionLabel="Mark all read" onActionPress={markRead} />,
      scheme,
    )
    await act(async () => {})
    const action = screen.getByRole('button', { name: 'Mark all read' })
    fireEvent(action, 'layout', { nativeEvent: { layout: { width: 180 } } })
    const title = screen.getByRole('header', { name: 'Notifications' })
    expect(flat(title.props.style).textAlign).toBe('center')
    expect(title.props.numberOfLines).toBeUndefined()
    fireEvent.press(screen.getByRole('button', { name: 'Mark all read' }))
    expect(markRead).toHaveBeenCalledTimes(1)
  })

  it('text action is a labelled button; right node overrides it', () => {
    const onActionPress = jest.fn()
    const { unmount } = renderWithTheme(<NavHeader title="New job" actionLabel="Save" onActionPress={onActionPress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Save' }))
    expect(onActionPress).toHaveBeenCalledTimes(1)
    unmount()
    renderWithTheme(<NavHeader title="New job" actionLabel="Save" right={<AppText>Custom</AppText>} />, scheme)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByText('Custom')).toBeTruthy()
  })

  it('supports subtitle, actionDisabled, and actionLoading states', async () => {
    const onActionPress = jest.fn()
    const spy = mockReduceMotion(true)
    try {
      const { rerender } = renderWithTheme(
        <NavHeader
          title="New job"
          subtitle="Today"
          actionLabel="Save"
          actionDisabled
          onActionPress={onActionPress}
        />,
        scheme,
      )
      await act(async () => {
        await Promise.resolve()
      })
      expect(screen.getByText('Today')).toBeTruthy()
      const btn = screen.getByRole('button', { name: 'Save', disabled: true })
      fireEvent.press(btn)
      expect(onActionPress).not.toHaveBeenCalled()

      rerender(
        <ThemeProvider scheme={scheme}>
          <NavHeader
            title="New job"
            actionLabel="Save"
            actionLoading
            onActionPress={onActionPress}
          />
        </ThemeProvider>,
      )
      await act(async () => {
        await Promise.resolve()
      })
      const busyBtn = screen.getByRole('button', { name: 'Save', disabled: true, busy: true })
      fireEvent.press(busyBtn)
      expect(onActionPress).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it('divider="onScroll" reveals the hairline only when scrolled', () => {
    const { rerender } = renderWithTheme(
      <NavHeader testID="nh" title="Inbox" divider="onScroll" scrolled={false} />,
      scheme,
    )
    expect(flat(screen.getByTestId('nh').props.style).borderBottomWidth).toBeUndefined()

    rerender(
      <ThemeProvider scheme={scheme}>
        <NavHeader testID="nh" title="Inbox" divider="onScroll" scrolled />
      </ThemeProvider>,
    )
    const style = flat(screen.getByTestId('nh').props.style)
    expect(style.borderBottomWidth).toBe(1)
    expect(style.borderBottomColor).toBe(p.hairline)
  })

  it('onTitlePress makes the title tappable to scroll to top', () => {
    const onTitlePress = jest.fn()
    renderWithTheme(<NavHeader title="Account" onTitlePress={onTitlePress} />, scheme)
    fireEvent.press(screen.getByRole('button', { name: 'Account, scroll to top' }))
    expect(onTitlePress).toHaveBeenCalledTimes(1)
  })

  it.each([true, false])('keeps one active title and a stable bar when reduced motion is %s', async reduced => {
    const preference = mockReduceMotion(reduced)
    const timing = jest.spyOn(Animated, 'timing')
    try {
      const onPress = jest.fn()
      const header = (scrolled: boolean, visible: boolean) => (
        <ThemeProvider scheme={scheme}>
          <NavHeader title="Job" testID="job-header" divider="onScroll" scrolled={scrolled}
            compactTitle={{ title: 'Hot water service', visible, onPress }} />
        </ThemeProvider>
      )
      const { rerender } = render(header(false, false))
      await act(async () => {})
      const button = 'Hot water service, scroll to top'
      const bar = () => flat(screen.getByTestId('job-header').props.style)
      const initial = bar()
      expect(screen.getByRole('header', { name: 'Job' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: button })).toBeNull()
      expect(timing).not.toHaveBeenCalled()
      rerender(header(true, false))
      expect(bar()).toEqual(initial)
      rerender(header(true, true))
      expect(screen.queryByRole('header', { name: 'Job' })).toBeNull()
      fireEvent.press(screen.getByRole('button', { name: button }))
      expect(onPress).toHaveBeenCalledTimes(1)
      expect(bar()).toEqual(initial)
      rerender(header(true, true))
      rerender(header(false, false))
      expect(screen.getByRole('header', { name: 'Job' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: button })).toBeNull()
      expect(timing).toHaveBeenCalledTimes(reduced ? 0 : 4)
      for (const [, config] of timing.mock.calls) {
        expect(config).toMatchObject({ useNativeDriver: true, duration: 120, isInteraction: false })
      }
    } finally {
      timing.mockRestore()
      preference.mockRestore()
    }
  })
})

describe.each(SCHEMES)('CompactHeaderBar (%s)', (scheme) => {
  it('hides from assistive tech when invisible and invokes onTitlePress when visible', () => {
    const onTitlePress = jest.fn()
    const { rerender } = renderWithTheme(
      <CompactHeaderBar testID="ch" title="Today" visible={false} onTitlePress={onTitlePress} />,
      scheme,
    )
    expect(screen.queryByRole('button', { name: 'Today, scroll to top' })).toBeNull()
    const hiddenNode = screen.getByTestId('ch', { includeHiddenElements: true })
    expect(hiddenNode.props.accessibilityElementsHidden).toBe(true)
    expect(hiddenNode.props.pointerEvents).toBe('none')

    rerender(
      <ThemeProvider scheme={scheme}>
        <CompactHeaderBar testID="ch" title="Today" visible onTitlePress={onTitlePress} />
      </ThemeProvider>,
    )
    const visibleNode = screen.getByTestId('ch')
    expect(visibleNode.props.accessibilityElementsHidden).toBe(false)
    expect(visibleNode.props.pointerEvents).toBe('auto')
    fireEvent.press(screen.getByRole('button', { name: 'Today, scroll to top' }))
    expect(onTitlePress).toHaveBeenCalledTimes(1)
  })
})
