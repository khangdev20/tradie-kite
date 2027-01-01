import { describe, expect, it } from 'vitest'
import { smsSegments } from '../../src/services/sms/quote-reminder'

describe('Quote reminder SMS preview', () => {
  it('counts GSM extension escapes and handles the multipart boundary', () => {
    expect(smsSegments('a'.repeat(160))).toBe(1)
    expect(smsSegments('a'.repeat(161))).toBe(2)
    expect(smsSegments('€'.repeat(80))).toBe(1)
    expect(smsSegments('^'.repeat(81))).toBe(2)
    expect(smsSegments('a'.repeat(152) + '^' + 'a'.repeat(152))).toBe(3)
  })
  it('uses UTF-16 units for Unicode and keeps surrogate pairs together', () => {
    expect(smsSegments('水'.repeat(70))).toBe(1)
    expect(smsSegments('水'.repeat(71))).toBe(2)
    expect(smsSegments('🛠'.repeat(67))).toBe(3)
  })
})
