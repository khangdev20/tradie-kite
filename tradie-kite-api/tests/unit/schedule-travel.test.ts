import { afterEach, describe, expect, it, vi } from 'vitest'
import { travelForSchedule } from '../../src/services/schedule-travel'

const maps = vi.hoisted(() => ({ geocodeAddress: vi.fn(), getDrivingRoute: vi.fn() }))
vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: maps }))
const day = (date: Date) => date.toISOString().slice(0, 10)
const stop = (jobId: string, minute: number, profileId = 'one') => ({
  jobId, profileId, lat: '-31.95', lng: '115.86', suburb: 'Perth', postcode: '6000',
  estimatedDurationMin: 45, scheduledAt: new Date(Date.UTC(2030, 0, 1, 9, minute)),
})

describe('Schedule travel', () => {
  afterEach(() => { vi.resetAllMocks(); vi.useRealTimers() })
  it('uses the previous job for the same person and local day, including the suburb fallback', async () => {
    maps.geocodeAddress.mockResolvedValue({ latitude: -32.05, longitude: 115.74 })
    maps.getDrivingRoute.mockResolvedValue({ durationSeconds: 1291 })
    const trips = await travelForSchedule([stop('a', 0), stop('b', 20, 'two'),
      { ...stop('c', 55), lat: null, lng: null, suburb: 'Fremantle', postcode: '6160' },
      stop('d', 1440)], day)
    expect([...trips]).toEqual([['c', { minutes: 22, gapMinutes: 10, fromSuburb: 'Perth', source: 'route' }]])
    expect(maps.geocodeAddress).toHaveBeenCalledWith('Fremantle 6160, Australia', expect.any(AbortSignal))
  })

  it('does not bridge an unknown stop or infer a drive between unrelated jobs', async () => {
    const trips = await travelForSchedule([stop('a', 0), { ...stop('b', 55), lat: null, postcode: null },
      stop('c', 125), { ...stop('d', 130), profileId: null }], day)
    expect(trips.size).toBe(0)
    expect(maps.getDrivingRoute).not.toHaveBeenCalled()
  })

  it('falls back to distance without exposing coordinates when routing fails', async () => {
    maps.getDrivingRoute.mockRejectedValue(new Error('offline'))
    const trips = await travelForSchedule([{ ...stop('a', 0), estimatedDurationMin: null },
      { ...stop('b', 60), lat: '-32.05' }], day)
    expect(trips.get('b')).toEqual({ minutes: 17, gapMinutes: 0, fromSuburb: 'Perth', source: 'distance' })
  })
})
