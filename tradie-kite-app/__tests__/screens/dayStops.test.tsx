import React from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { DayMap } from '../../src/components/maps/DayMap'
import { dayStopNumbers, visitPins } from '../../src/components/jobs/dayStops'
import type { ListedJob } from '../../src/services/jobListRead'

jest.mock('../../src/constants/config', () => ({ AppConfig: { mapboxAccessToken: 'fixture' } }))
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }))

const visit = (id: string, hour: number, fields: Partial<ListedJob> = {}): ListedJob => ({
  id, title: 'Repair', address: 'Paddington', scheduledAt: new Date(2026, 11, 30, hour).toISOString(),
  status: 'UPCOMING', lat: '-27.46', lng: '153.00', ...fields,
})

describe('ADR-0145 · matching a visit to the schedule', () => {
  it('keeps completed visits and breaks ties by ID before promotion, search or filtering', () => {
    const visits = [
      visit('c', 11), visit('b', 11, { status: 'IN_PROGRESS' }), visit('a', 8, { status: 'INVOICED' }),
      visit('d', 7, { status: 'CANCELLED' }), visit('e', 10, { scheduledAt: null }),
      visit('f', 24), visit('g', 23, { status: 'COMPLETED' }),
    ]
    const numbers = dayStopNumbers(visits)
    expect([...numbers]).toEqual([['a', 1], ['b', 2], ['c', 3], ['g', 4], ['f', 1]])
    expect(visits[0].id).toBe('c')
    expect(visitPins(visits.slice(1, 2), numbers, new Set())).toEqual([{ point: [153, -27.46], stops: [2] }])
  })

  it('groups coincident visits and skips missing, out-of-range, edited or stale positions', () => {
    const visits = [
      visit('a', 7), visit('b', 8, { lat: -27.46, lng: 153 }), visit('c', 9, { lat: ' ' }),
      visit('d', 10, { lat: 91 }), visit('e', 11, { lng: -181 }), visit('f', 12, { lat: 0, lng: 0 }),
      visit('g', 13), visit('h', 14, { address: null }), visit('i', 15, { lat: '27Se' }),
      visit('j', 16, { lat: -27.43, lng: '153.01' }),
    ]
    expect(visitPins(visits, dayStopNumbers(visits), new Set(['g']))).toEqual([
      { point: [153, -27.46], stops: [1, 2] }, { point: [153.01, -27.43], stops: [10] },
    ])
  })

  it('requires two places and removes the preview on tile errors before fetching directions', async () => {
    const visits = [visit('a', 7), visit('b', 10, { lng: 153.04 })]
    const pins = visitPins(visits, dayStopNumbers(visits), new Set())
    let tree!: ReactTestRenderer
    const props = { remaining: [1, 2], scope: 'today', height: 180, inset: 24 }
    await act(async () => { tree = create(<DayMap {...props} pins={pins.slice(0, 1)} />) })
    expect(tree.toJSON()).toBeNull()
    await act(async () => { tree.update(<DayMap {...props} pins={pins} current={2} />) })
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(2)
    const source = tree.root.findByType('ShapeSource' as any)
    expect(source.props.shape.features).toEqual([])
    expect(source.findAllByType('LineLayer' as any)).toHaveLength(2)
    const map = tree.root.findByType('MapView' as any)
    expect(map.props.scrollEnabled).toBe(false)
    await act(async () => map.props.onMapLoadingError())
    expect(tree.toJSON()).toBeNull()
    await act(async () => tree.update(<DayMap {...props} pins={[...pins]} />))
    expect(tree.toJSON()).toBeNull()
    const moved = [pins[0], { ...pins[1], point: [153.05, -27.45] as [number, number] }]
    await act(async () => tree.update(<DayMap {...props} pins={moved} />))
    expect(tree.root.findAllByType('MarkerView' as any)).toHaveLength(2)
    await act(async () => tree.unmount())
  })
})
