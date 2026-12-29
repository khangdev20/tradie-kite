import React from 'react'
import { AccessibilityInfo, Pressable, Text } from 'react-native'
import ReactNativeHapticFeedback from 'react-native-haptic-feedback'
import { useReducedMotion, useHaptics, useScrollHeader } from '../src'
import { render, screen, fireEvent, act } from '@testing-library/react-native'

function ReducedProbe() {
  const reduced = useReducedMotion()
  return <Text accessibilityLabel={`reduced:${reduced}`} />
}

describe('useReducedMotion', () => {
  it('reads the OS flag on mount', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    render(<ReducedProbe />)
    expect(await screen.findByLabelText('reduced:true')).toBeTruthy()
  })

  it('follows reduceMotionChanged events', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false)
    let handler: ((value: boolean) => void) | undefined
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, cb: (v: boolean) => void) => {
      if (event === 'reduceMotionChanged') handler = cb
      return { remove: jest.fn() }
    }) as never)
    render(<ReducedProbe />)
    expect(await screen.findByLabelText('reduced:false')).toBeTruthy()
    act(() => handler?.(true))
    expect(screen.getByLabelText('reduced:true')).toBeTruthy()
  })
})

describe('useHaptics', () => {
  it('triggers the library with the right feedback types', () => {
    function Probe() {
      const { triggerLight, triggerMedium, triggerSuccess, triggerSelection } = useHaptics()
      return (
        <>
          <Pressable accessibilityLabel="light" onPress={triggerLight} />
          <Pressable accessibilityLabel="medium" onPress={triggerMedium} />
          <Pressable accessibilityLabel="success" onPress={triggerSuccess} />
          <Pressable accessibilityLabel="selection" onPress={triggerSelection} />
        </>
      )
    }
    render(<Probe />)
    fireEvent.press(screen.getByLabelText('light'))
    fireEvent.press(screen.getByLabelText('medium'))
    fireEvent.press(screen.getByLabelText('success'))
    fireEvent.press(screen.getByLabelText('selection'))
    const calls = (ReactNativeHapticFeedback.trigger as jest.Mock).mock.calls.map((c) => c[0])
    expect(calls).toEqual(['impactLight', 'impactMedium', 'notificationSuccess', 'selection'])
  })
})

describe('useScrollHeader', () => {
  it('tracks scrolled and compact thresholds and honours Reduce Motion in scrollToTop', async () => {
    const spy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    const scrollTo = jest.fn()
    const scrollToOffset = jest.fn()
    let latest: ReturnType<typeof useScrollHeader> | undefined

    function Probe() {
      const state = useScrollHeader({ dividerThreshold: 4, compactThreshold: 44 })
      latest = state
      return <Text accessibilityLabel={`s:${state.scrolled},c:${state.compact}`} />
    }

    try {
      render(<Probe />)
      await act(async () => {
        await Promise.resolve()
      })
      expect(screen.getByLabelText('s:false,c:false')).toBeTruthy()

      act(() => {
        latest?.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 12 } } } as never)
      })
      expect(screen.getByLabelText('s:true,c:false')).toBeTruthy()

      act(() => {
        latest?.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 60 } } } as never)
      })
      expect(screen.getByLabelText('s:true,c:true')).toBeTruthy()

      act(() => {
        latest?.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 43 } } } as never)
      })
      expect(screen.getByLabelText('s:true,c:true')).toBeTruthy()
      act(() => {
        latest?.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 37 } } } as never)
      })
      expect(screen.getByLabelText('s:true,c:false')).toBeTruthy()

      act(() => {
        latest?.scrollToTop({ scrollTo })
        latest?.scrollToTop({ scrollToOffset })
      })
      expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false })
      expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false })
    } finally {
      spy.mockRestore()
    }
  })
})