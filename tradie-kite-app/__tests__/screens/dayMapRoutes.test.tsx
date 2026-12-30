import React from 'react'
import { AppState } from 'react-native'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { useIsFocused } from '@react-navigation/native'
import type { StopPin } from '../../src/components/jobs/dayStops'
import { DayMap } from '../../src/components/maps/DayMap'
import api from '../../src/services/apiService'

jest.mock('../../src/constants/config', () => ({ AppConfig: { mapboxAccessToken: 'fixture' } }))
jest.mock('../../src/services/apiService', () => ({ post: jest.fn() }))
jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }))

const post = api.post as jest.Mock
const focused = jest.mocked(useIsFocused)
const originalState = AppState.currentState
const pins: StopPin[] = [
  { point: [153, -27.46], stops: [1] },
  { point: [153.04, -27.47], stops: [2] },
  { point: [153.03, -27.43], stops: [3] },
  { point: [153.05, -27.41], stops: [4] },
]

// Precision-5 fixtures include a bend between stops so a straight line cannot pass.
const route = (polyline: string) => ({ success: true, data: { polyline } })
const first = route('~grfD_yyd\\?_yFn}@?')
const second = route('nftfD_sae\\?n}@_yF?')
const third = route('nllfDot_e\\?_|B_|B?')

function pendingRoute() {
  let finish!: (response: ReturnType<typeof route>) => void
  post.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  return finish
}

function preview(remaining = [1, 2, 3], scope = 'owner-today', refreshVersion = 0) {
  return (
    <DayMap
      pins={pins.filter(pin => remaining.includes(pin.stops[0]))}
      remaining={remaining}
      scope={scope}
      refreshVersion={refreshVersion}
      current={2}
      height={180}
      inset={24}
    />
  )
}

let tree: ReactTestRenderer

async function mount(node = preview()) {
  await act(async () => { tree = create(node) })
}

async function ready() {
  await act(async () => tree.root.findByType('MapView' as any).props.onDidFinishLoadingMap())
}

function lines() {
  const sources = tree.root.findAllByType('ShapeSource' as any)
  return sources.flatMap(source => source.props.shape.features.map(
    (feature: { geometry: { coordinates: number[][] } }) => feature.geometry.coordinates,
  ))
}

beforeEach(() => {
  AppState.currentState = 'active'
  focused.mockReturnValue(true)
  post.mockReset()
})

afterEach(async () => {
  await act(async () => tree.unmount())
  AppState.currentState = originalState
  jest.restoreAllMocks()
})

describe('ADR-0146 · road lines on Today', () => {
  it('waits for tiles, requests both directed legs once and keeps the bends beneath the pins', async () => {
    post.mockResolvedValueOnce(first).mockResolvedValueOnce(second)
    await mount()
    expect(post).not.toHaveBeenCalled()
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(3)
    await ready()
    expect(post.mock.calls.map(([path, body]) => [path, body])).toEqual([
      ['/maps/route', {
        origin: { latitude: -27.46, longitude: 153 },
        destination: { latitude: -27.47, longitude: 153.04 }, profile: 'driving',
      }],
      ['/maps/route', {
        origin: { latitude: -27.47, longitude: 153.04 },
        destination: { latitude: -27.43, longitude: 153.03 }, profile: 'driving',
      }],
    ])
    expect(lines()).toEqual(expect.arrayContaining([
      [pins[0].point, [153.04, -27.46], pins[1].point],
      [pins[1].point, [153.03, -27.47], pins[2].point],
    ]))
    expect(tree.root.findAllByType('LineLayer' as any)).toHaveLength(2)
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(3)
    await act(async () => tree.update(preview()))
    await ready()
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('starts at most two requests and retains the other roads when one leg fails', async () => {
    const finish = pendingRoute()
    let fail!: () => void
    post.mockReturnValueOnce(new Promise((_, reject) => { fail = () => reject(new Error('timeout')) }))
    post.mockResolvedValueOnce(third)
    await mount(preview([1, 2, 3, 4]))
    await ready()
    await act(async () => tree.update(preview([1, 2, 3, 4])))
    expect(post).toHaveBeenCalledTimes(2)
    await act(async () => fail())
    expect(post).toHaveBeenCalledTimes(3)
    await act(async () => finish(first))
    expect(lines()).toHaveLength(2)
    expect(lines()).toContainEqual([pins[0].point, [153.04, -27.46], pins[1].point])
    expect(lines()).toContainEqual([pins[2].point, [153.05, -27.43], pins[3].point])
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(4)
  })

  it('publishes a later leg on the existing source while the first leg is still pending', async () => {
    const finish = pendingRoute()
    post.mockResolvedValueOnce(second)
    await mount()
    const source = tree.root.findByType('ShapeSource' as any)
    const layers = source.findAllByType('LineLayer' as any)
    expect(layers).toHaveLength(2)
    expect(lines()).toEqual([])
    await ready()
    expect(lines()).toEqual([[pins[1].point, [153.03, -27.47], pins[2].point]])
    await act(async () => finish(first))
    expect(lines()).toEqual([
      [pins[0].point, [153.04, -27.46], pins[1].point],
      [pins[1].point, [153.03, -27.47], pins[2].point],
    ])
    expect(tree.root.findByType('ShapeSource' as any)).toBe(source)
    source.findAllByType('LineLayer' as any).forEach((layer, index) => expect(layer).toBe(layers[index]))
  })

  it('retries only the failed leg on explicit refresh and keeps the successful leg visible', async () => {
    post.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(second)
    await mount()
    await ready()
    const available = [[pins[1].point, [153.03, -27.47], pins[2].point]]
    expect(lines()).toEqual(available)
    await act(async () => tree.update(preview()))
    expect(post).toHaveBeenCalledTimes(2)
    const retry = pendingRoute()
    const refreshed = () => preview([1, 2, 3], 'owner-today', 1)
    await act(async () => tree.update(refreshed()))
    expect(post).toHaveBeenCalledTimes(3)
    expect(post.mock.calls[2][1]).toEqual(post.mock.calls[0][1])
    expect(lines()).toEqual(available)
    await act(async () => retry(first))
    expect(lines()).toHaveLength(2)
    await act(async () => tree.update(refreshed()))
    expect(post).toHaveBeenCalledTimes(3)
  })

  it('uses the five-minute cache on refocus and does not share it across profiles', async () => {
    const now = Date.now()
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now)
    post.mockResolvedValue(first)
    await mount(preview([1, 2]))
    await ready()
    for (const minutes of [4, 6]) {
      focused.mockReturnValue(false)
      await act(async () => tree.update(preview([1, 2])))
      clock.mockReturnValue(now + minutes * 60_000)
      focused.mockReturnValue(true)
      await act(async () => tree.update(preview([1, 2])))
      expect(post).toHaveBeenCalledTimes(minutes === 4 ? 1 : 2)
    }
    await act(async () => tree.update(preview([1, 2], 'another-owner-today')))
    await ready()
    expect(post).toHaveBeenCalledTimes(3)
  })

  it('waits for the foreground and hides an expired route until the next response', async () => {
    AppState.currentState = 'background'
    const now = Date.now()
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now)
    const listener = jest.spyOn(AppState, 'addEventListener').mockClear()
    post.mockResolvedValueOnce(first)
    await mount(preview([1, 2]))
    await ready()
    expect(post).not.toHaveBeenCalled()
    const onChange = (state: 'background' | 'active') => {
      for (const [name, callback] of listener.mock.calls) {
        if (name === 'change') callback(state)
      }
    }
    await act(async () => onChange('active'))
    expect(lines()).toHaveLength(1)
    await act(async () => onChange('background'))
    clock.mockReturnValue(now + 300_000)
    const finish = pendingRoute()
    await act(async () => onChange('active'))
    expect(post).toHaveBeenCalledTimes(2)
    expect(lines()).toHaveLength(0)
    await act(async () => finish(first))
    expect(lines()).toHaveLength(1)
  })

  it('discards stale directions on schedule and profile changes, even if the request resolves late', async () => {
    const finishOldSchedule = pendingRoute()
    const finishOldProfile = pendingRoute()
    post.mockRejectedValueOnce(new Error('unavailable'))
    await mount(preview([1, 2]))
    await ready()
    await act(async () => tree.update(preview([2, 3])))
    await ready()
    await act(async () => tree.update(preview([2, 3], 'new-owner-today')))
    await ready()
    expect(post).toHaveBeenCalledTimes(3)
    await act(async () => {
      finishOldSchedule(first)
      finishOldProfile(second)
    })
    expect(lines()).toHaveLength(0)
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(2)
  })

  it('cancels active work on blur, drops queued legs and aborts on unmount', async () => {
    const finish = pendingRoute()
    post.mockReturnValue(new Promise(() => {}))
    await mount(preview([1, 2, 3, 4]))
    await ready()
    focused.mockReturnValue(false)
    await act(async () => tree.update(preview([1, 2, 3, 4])))
    expect(post.mock.calls[0][2].signal.aborted).toBe(true)
    expect(post.mock.calls[1][2].signal.aborted).toBe(true)
    await act(async () => finish(first))
    expect(post).toHaveBeenCalledTimes(2)
    focused.mockReturnValue(true)
    await act(async () => tree.update(preview([1, 2])))
    await ready()
    expect(post).toHaveBeenCalledTimes(3)
    const signal = post.mock.calls[2][2].signal
    expect(signal.aborted).toBe(false)
    await act(async () => tree.unmount())
    expect(signal.aborted).toBe(true)
  })
})
