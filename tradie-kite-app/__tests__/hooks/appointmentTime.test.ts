import { appointmentChoices, civilDay, visitClock, zoneNote } from '../../src/utils/appointmentTime'
import { dayStopNumbers } from '../../src/components/jobs/dayStops'
import { isDashboardJob } from '../../src/hooks/useWorkDay'

describe('ADR-0187 · visits use the confirmed appointment day', () => {
  const brisbane = 'Australia/Brisbane'
  const sydney = 'Australia/Sydney'
  const at = '2026-12-30T13:30:00Z'
  const job = { id: 'one', status: 'UPCOMING', scheduledAt: at, appointmentTimeZone: brisbane }

  it('keeps a late Brisbane visit on 30 December when Sydney is already on 31 December', () => {
    const instant = new Date(at)
    expect(civilDay(instant, brisbane)).toBe('2026-12-30')
    expect(civilDay(instant, sydney)).toBe('2026-12-31')
    expect(visitClock(instant, brisbane, 'en-AU')).toBe('11:30 PM')
    expect(visitClock(instant, sydney, 'zh-Hans')).toBe('00:30')
    expect(isDashboardJob(job, new Date('2026-12-30T12:00Z'))).toBe(true)
    expect(isDashboardJob(job, new Date('2026-12-30T14:00Z'))).toBe(false)
    expect(zoneNote('Unknown/Zone', 'Check')).toBe('Check')
    expect(zoneNote(null, 'Check')).toBe('Check')
  })

  it('keeps stop numbers unique when absolute order crosses back into an earlier day', () => {
    const stops = dayStopNumbers([job, { ...job },
      { ...job, id: 'two', appointmentTimeZone: sydney, scheduledAt: '2026-12-30T13:15:00Z' },
      { ...job, id: 'three', scheduledAt: '2026-12-30T12:00:00Z' }])
    expect(Object.fromEntries(stops)).toEqual({ one: 2, two: 1, three: 1 })
  })

  it('offers both Sydney offsets, rejects gaps and handles half-hour offsets', () => {
    const options = appointmentChoices(new Date(2027, 3, 4, 2, 30), sydney)
    expect(options.map(row => row.offset)).toEqual(['+11:00', '+10:00'])
    expect(options[1].instant - options[0].instant).toBe(3600000)
    expect(appointmentChoices(new Date(2027, 9, 3, 2, 30), sydney)).toEqual([])
    expect(appointmentChoices(new Date(2027, 3, 4, 1, 45), 'Australia/Lord_Howe')
      .map(row => row.offset)).toEqual(['+11:00', '+10:30'])
    expect(appointmentChoices(new Date(), 'Bad/Zone')).toEqual([])
  })

  it.each([
    ['2027-10-02T14:00Z', '2027-10-03T13:00Z', 23],
    ['2027-04-03T13:00Z', '2027-04-04T14:00Z', 25],
  ] as const)('uses the whole Sydney day starting at %s', (start, next, hours) => {
    const now = new Date(start)
    const end = Date.parse(next)
    expect(end - now.getTime()).toBe(hours * 3600000)
    const included = (time: number) => isDashboardJob({ ...job, appointmentTimeZone: sydney,
      scheduledAt: new Date(time).toISOString() }, now)
    expect(included(now.getTime() - 1)).toBe(false)
    expect(included(now.getTime())).toBe(true)
    expect(included(end - 1)).toBe(true)
    expect(included(end)).toBe(false)
  })
})
