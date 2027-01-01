import { describe, expect, it } from 'vitest'
import { inWindow, mobile, origin } from '../../src/services/sms/config'

describe('ADR-0180 local sending window', () => {
  it.each([
    ['2027-01-01T20:59:59Z', false], ['2027-01-01T21:00:00Z', true],
    ['2027-01-02T07:59:59Z', true], ['2027-01-02T08:00:00Z', false],
    ['2027-04-03T21:59:59Z', false], ['2027-04-03T22:00:00Z', true],
    ['2027-10-02T20:59:59Z', false], ['2027-10-02T21:00:00Z', true],
  ] as const)('applies the Sydney offset at %s', (at, expected) => {
    expect(inWindow('Australia/Sydney', new Date(at))).toBe(expected)
  })
  it('never falls back to UTC and refuses insecure callback origins', () => {
    expect(inWindow('unknown', new Date())).toBe(false)
    expect(inWindow(null, new Date())).toBe(false)
    for (const url of ['https://localhost', 'http://panel.example.test', 'https://127.0.0.1', 'https://a.run.app']) {
      expect(origin(url)).toBeNull()
    }
    expect(mobile('0491 570 156')).toEqual(mobile('+61 491 570 156'))
    expect(mobile('Private')).toBeNull()
  })
})
