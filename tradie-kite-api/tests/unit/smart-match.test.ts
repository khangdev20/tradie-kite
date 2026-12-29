import { describe, expect, it } from 'vitest'
import { matchReasons, matchSchema, parseArea } from '../../src/routes/public/smart-match'

const base = {
  trade: 'PLUMBER',
  suburb: 'Bardon',
  urgency: 'tomorrow',
  emergency: false,
  priority: 'rating',
} as const

describe('Smart Match public contract', () => {
  it('normalises multi-word suburbs and keeps optional state and postcode separate', () => {
    expect(parseArea('  new   FARM, QLD 4005 ')).toEqual({ name: 'new farm', state: 'qld', postcode: '4005' })
    expect(parseArea('Darwin 0800')).toEqual({ name: 'darwin', postcode: '0800' })
    expect(parseArea('Brisbane City')).toEqual({ name: 'brisbane city' })
    expect(parseArea('Bardon QLD')).toEqual({ name: 'bardon', state: 'qld' })
  })

  it('rejects non-public fields, unsupported filters and current availability for future non-urgent work', () => {
    for (const extra of [
      { phone: '123' },
      { description: 'private' },
      { orgId: 'org' },
      { suburb: '  ' },
      { suburb: '4065' },
      { priority: 'closest' },
      { priority: 'availability' },
      { trade: 'LANDSCAPING' },
      { emergency: 'false' },
    ])
      expect(matchSchema.safeParse({ ...base, ...extra }).success).toBe(false)
    expect(matchSchema.parse({ ...base, urgency: 'today', priority: 'availability' }).priority).toBe(
      'availability',
    )
  })

  it('only explains supported facts and never infers verification or a free call-out', () => {
    const row = { availableNow: true, licenceVerified: false, calloutFeeCents: null, totalReviews: 0 }
    expect(matchReasons(base, row)).toEqual(['TRADE', 'SUBURB_NAME'])
    const fees = { ...base, priority: 'callout' } as const
    expect(matchReasons(fees, row)).not.toContain('CALLOUT')
    expect(matchReasons(fees, { ...row, calloutFeeCents: 0 })).toContain('CALLOUT')
    expect(
      matchReasons({ ...base, emergency: true }, { ...row, licenceVerified: true, totalReviews: 1 }),
    ).toEqual(['TRADE', 'SUBURB_NAME', 'EMERGENCY', 'AVAILABLE_NOW', 'REVIEWS', 'LICENCE'])
  })
})
