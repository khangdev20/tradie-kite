import React from 'react'
import { AccessibilityInfo, Animated, DeviceEventEmitter } from 'react-native'
import { SlideAction } from '../src'
import { flat, renderWithTheme, mockReduceMotion, SCHEMES } from './helpers'
import { fireEvent, screen, act } from '@testing-library/react-native'

describe.each(SCHEMES)('SlideAction (%s)', (scheme) => {
  it('centres the handle and keeps equal clearance on either side of the caption', async () => {
    const label = 'Slide to complete job'
    renderWithTheme(<SlideAction label={label} onComplete={jest.fn()} />, scheme)
    await act(async () => {})
    const track = screen.getByRole('adjustable', { name: label })
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 380, height: 64 } } })
    const knob = screen.UNSAFE_root.find(node => typeof node.props.onResponderRelease === 'function')
    const style = flat(knob.props.style)
    expect(track).toHaveStyle({ minHeight: 64, justifyContent: 'center', paddingVertical: 6 })
    expect(style).toMatchObject({ left: 6, height: 52, width: 52 })
    expect(style.top).toBeUndefined()
    expect(style.marginTop).toBeUndefined()
    expect(screen.getByText(label)).toHaveStyle({ textAlign: 'center', marginHorizontal: 64 })
  })

  it('is adjustable with an activate action for screen-reader users', () => {
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />, scheme)
    const node = screen.getByRole('adjustable', { name: 'Slide to start commute' })
    expect(node.props.accessibilityActions).toEqual([{ name: 'activate' }])
    expect(node.props.accessibilityHint).toBe('Double tap to confirm')
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('accepts the VoiceOver double-tap once without allowing a plain tap or an adjustment', () => {
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Start commute" onComplete={onComplete} />, scheme)
    const node = screen.getByRole('adjustable', { name: 'Start commute' })
    fireEvent.press(node)
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } })
    expect(onComplete).not.toHaveBeenCalled()
    fireEvent(node, 'accessibilityTap')
    fireEvent(node, 'accessibilityTap')
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('disabled blocks both screen reader activation paths', () => {
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" disabled onComplete={onComplete} />, scheme)
    const node = screen.getByRole('adjustable', { name: 'Slide to start commute', disabled: true })
    fireEvent(node, 'accessibilityTap')
    fireEvent(node, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    expect(onComplete).not.toHaveBeenCalled()
  })
})

describe('SlideAction VoiceOver press fallback', () => {
  it('only accepts synthetic presses while VoiceOver is running and shares the activation lock', async () => {
    const onComplete = jest.fn()
    let initial!: (value: boolean) => void
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockReturnValue(new Promise(resolve => { initial = resolve }))
    renderWithTheme(<SlideAction label="Start commute" onComplete={onComplete} />)
    const track = () => screen.getByRole('adjustable', { name: 'Start commute' })
    fireEvent.press(track())
    expect(onComplete).not.toHaveBeenCalled()
    act(() => DeviceEventEmitter.emit('screenReaderChanged', true))
    await act(async () => initial(false))
    fireEvent.press(track())
    fireEvent(track(), 'accessibilityTap')
    expect(onComplete).toHaveBeenCalledTimes(1)
    act(() => DeviceEventEmitter.emit('screenReaderChanged', false))
    expect(track().props.onStartShouldSetResponder).toBeUndefined()
  })

  it('respects disabled when VoiceOver was already enabled before mount', async () => {
    const onComplete = jest.fn()
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true)
    renderWithTheme(<SlideAction label="Start commute" onComplete={onComplete} disabled />)
    await act(async () => {})
    const track = screen.getByRole('adjustable', { disabled: true })
    expect(track.props.onStartShouldSetResponder).toEqual(expect.any(Function))
    fireEvent.press(track)
    expect(onComplete).not.toHaveBeenCalled()
  })
})

describe('SlideAction reduced motion', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false)
  })
  afterEach(() => {
    act(() => jest.runAllTimers())
    jest.useRealTimers()
  })

  function touchAt(x: number, ts: number) {
    return {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: ts,
      touchBank: [
        {
          touchActive: true,
          currentPageX: x,
          currentPageY: 0,
          previousPageX: 0,
          previousPageY: 0,
          currentTimeStamp: ts,
          previousTimeStamp: ts - 1,
          startTimeStamp: 0,
        },
      ],
    }
  }

  function slidePastThreshold(cancel = false) {
    const track = screen.getByRole('adjustable', { name: 'Slide to start commute' })
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 300, height: 64 } } })
    const knob = screen.UNSAFE_root.find((n) => typeof n.props.onResponderRelease === 'function')
    act(() => {
      knob.props.onResponderGrant({ nativeEvent: {}, touchHistory: touchAt(0, 1) })
      knob.props.onResponderMove({ nativeEvent: {}, touchHistory: touchAt(240, 2) })
      const end = cancel ? knob.props.onResponderTerminate : knob.props.onResponderRelease
      end({ nativeEvent: {}, touchHistory: touchAt(240, 3) })
    })
  }

  it('completes without Animated.timing when Reduce Motion is on', async () => {
    mockReduceMotion(true)
    const timing = jest.spyOn(Animated, 'timing')
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />)
    await act(async () => {})
    slidePastThreshold()
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(timing).not.toHaveBeenCalled()
  })

  it('does not commit a terminated drag even if it passed the threshold', async () => {
    mockReduceMotion(true)
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />)
    await act(async () => {})
    slidePastThreshold(true)
    expect(onComplete).not.toHaveBeenCalled()
    slidePastThreshold()
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('does not commit when the native completion animation was interrupted', async () => {
    mockReduceMotion(false)
    const onComplete = jest.fn()
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={onComplete} />)
    await act(async () => {})
    jest.spyOn(Animated, 'timing').mockReturnValueOnce({
      start: callback => callback?.({ finished: false }),
      stop: jest.fn(),
      reset: jest.fn(),
    })
    slidePastThreshold()
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('animates the knob with Animated.timing when Reduce Motion is off', async () => {
    mockReduceMotion(false)
    const timing = jest.spyOn(Animated, 'timing')
    renderWithTheme(<SlideAction label="Slide to start commute" onComplete={() => {}} />)
    await act(async () => {})
    slidePastThreshold()
    // On a 300 pt track the right gap must match the initial left gap.
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: 300 - 52 - 2 * 6 }))
  })
})
