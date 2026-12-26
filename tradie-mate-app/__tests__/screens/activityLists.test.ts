import { allPages, grouped, matchesPeriod } from '../../src/components/shared/activity'

describe('Activity lists', () => {
  it('includes the entire last local day of a custom range and ignores missing dates only when filtering', () => {
    const range = { kind: 'custom', from: new Date(2026, 11, 24, 14), to: new Date(2026, 11, 26, 8) } as const
    expect(matchesPeriod(range, '2026-12-24T00:00:00')).toBe(true)
    expect(matchesPeriod(range, '2026-12-26T23:59:59')).toBe(true)
    expect(matchesPeriod(range, '2026-12-27T00:00:00')).toBe(false)
    expect(matchesPeriod(range, null)).toBe(false)
    expect(matchesPeriod({ kind: 'all' }, null)).toBe(true)
  })

  it('starts the week on Monday and excludes the following Monday', () => {
    const week = { kind: 'week' } as const
    const now = new Date(2026, 11, 26)
    expect(matchesPeriod(week, '2026-12-20T23:59:59', now)).toBe(false)
    expect(matchesPeriod(week, '2026-12-21T00:00:00', now)).toBe(true)
    expect(matchesPeriod(week, '2026-12-27T23:59:59', now)).toBe(true)
    expect(matchesPeriod(week, '2026-12-28T00:00:00', now)).toBe(false)
  })

  it('keeps namesakes separate while deduplicating overlapping pages by ID', async () => {
    const a = { id: 'a', name: 'Ben' }
    const b = { id: 'b', name: 'Ben' }
    const rows = await allPages(async cursor => cursor ? { rows: [a, b] } : { rows: [a], next: 'more' })
    expect(grouped(rows, row => row.name[0])).toEqual([{ id: 'group-B', heading: 'B', count: 2 }, a, b])
    expect(grouped([], () => 'empty')).toEqual([])
  })

  it('rejects a cursor loop instead of reporting a partial total', async () => {
    await expect(allPages(async () => ({ rows: [], next: 'stuck' }))).rejects.toThrow('Repeated activity cursor')
  })
})
