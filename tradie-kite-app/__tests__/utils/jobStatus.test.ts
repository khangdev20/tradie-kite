import { jobStatusDisplay, needsAppointment } from '../../src/utils/jobStatus'
import { formatClock } from '../../src/utils/when'

describe('jobStatusDisplay (ADR-0057)', () => {
  it('waits for a time and street address on accepted quotes and customer requests', () => {
    const quote = { source: 'WEBSITE', status: 'UPCOMING', address: 'Bardon', suburb: 'Bardon' }
    expect(needsAppointment(quote)).toBe(true)
    const timed = { ...quote, scheduledAt: '2026-12-29T05:00:00Z' }
    expect(needsAppointment(timed)).toBe(true)
    expect(needsAppointment({ ...timed, address: '1 Test St, Bardon' })).toBe(false)
    expect(needsAppointment({ ...quote, source: 'CUSTOMER_BOOKING', enquiryId: 'booking' })).toBe(true)
    expect(needsAppointment({ ...quote, source: 'MANUAL' })).toBe(false)
    expect(needsAppointment({ ...quote, enquiryId: 'website-enquiry' })).toBe(false)
  })

  it('uses the board words and tones', () => {
    expect(jobStatusDisplay('UPCOMING')).toEqual({ label: 'Confirmed', tone: 'positive', emphasis: 'quiet' })
    expect(jobStatusDisplay('COMMUTING').label).toBe('On the way')
    expect(jobStatusDisplay('COMPLETED')).toMatchObject({ label: 'Done', tone: 'muted' })
    expect(jobStatusDisplay('CANCELLED').tone).toBe('danger')
  })

  it('falls back to readable words', () => {
    expect(jobStatusDisplay('SOMETHING_NEW').label).toBe('Something new')
    expect(jobStatusDisplay(undefined).label).toBe('')
  })
})

describe('formatClock', () => {
  it('is a 12-hour clock', () => {
    expect(formatClock(new Date(2026, 11, 10, 8, 0))).toBe('8:00 AM')
    expect(formatClock(new Date(2026, 11, 10, 13, 5))).toBe('1:05 PM')
  })
})
