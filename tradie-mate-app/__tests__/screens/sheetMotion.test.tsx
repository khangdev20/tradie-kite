import React from 'react'
import { AccessibilityInfo, Animated, Modal, PanResponder, type PanResponderGestureState } from 'react-native'
import Renderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { ActionSheet } from '../../src/components/shared/ActionSheet'
import { useStackOptions } from '../../src/app/navigation/useStackOptions'

afterEach(() => jest.restoreAllMocks())

it('preserves the sheet on interrupted, short or horizontal gestures and dismisses on a downward swipe', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
  const create = jest.spyOn(PanResponder, 'create')
  const onClose = jest.fn()
  const timing = jest.spyOn(Animated, 'timing')
  let tree!: Renderer.ReactTestRenderer
  let options!: ReturnType<typeof useStackOptions>
  function Probe() {
    options = useStackOptions()
    return <ActionSheet visible title="Actions" options={[]} onClose={onClose} />
  }
  await act(async () => {
    tree = Renderer.create(<ThemeProvider scheme="dark"><Probe /></ThemeProvider>)
  })
  expect(options).toMatchObject({ animation: 'none' })
  expect(tree.root.findByType(Modal).props.animationType).toBe('none')
  const config = create.mock.calls[create.mock.calls.length - 1][0]
  const event = {} as Parameters<NonNullable<typeof config.onPanResponderGrant>>[0]
  const drag = (dx: number, dy: number, cancel = false) => {
    const gesture = { dx, dy, vy: 1, numberActiveTouches: 1 } as PanResponderGestureState
    expect(config.onStartShouldSetPanResponder?.(event, gesture)).toBe(true)
    config.onPanResponderGrant?.(event, gesture)
    config.onPanResponderMove?.(event, gesture)
    if (cancel) config.onPanResponderTerminate?.(event, gesture)
    else config.onPanResponderRelease?.(event, gesture)
  }
  timing.mockClear()
  act(() => {
    drag(0, 95, true)
    drag(0, 28)
    drag(120, 75)
  })
  expect(onClose).not.toHaveBeenCalled()
  expect(timing).not.toHaveBeenCalled()
  act(() => drag(2, 95))
  expect(onClose).toHaveBeenCalledTimes(1)
  act(() => tree.unmount())
})
