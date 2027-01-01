import { describe, expect, it } from 'vitest'
import {
  computeMemberLicenceSummary,
  generateJoinCode,
  hashTeamSecret,
  maskPhoneEnding,
} from '../../src/services/team.service'

describe('ADR-0175: Team & Licences pure helpers', () => {
  it('generates 6-char unambiguous join codes and hashes secrets deterministically without storing plaintext', () => {
    for (let i = 0; i < 25; i++) {
      const code = generateJoinCode()
      expect(code).toMatch(/^[A-Z2-9]{6}$/)
      expect(code).not.toMatch(/[01OIL]/)
    }
    const h1 = hashTeamSecret('org-1:AB23CD')
    const h2 = hashTeamSecret('org-1:AB23CD')
    expect(h1).toBe(h2)
    expect(h1).toHaveLength(64)
    expect(h1).not.toContain('AB23CD')
  })

  it('masks phone numbers down to only the last 4 digits', () => {
    expect(maskPhoneEnding('+61412345678')).toBe('5678')
    expect(maskPhoneEnding('0412 345 678')).toBe('5678')
    expect(maskPhoneEnding('123')).toBeNull()
    expect(maskPhoneEnding(null)).toBeNull()
  })

  it('classifies shared member licences into ok, expiring (<=60d), blocked, and none_on_file', () => {
    const now = new Date('2027-01-01T00:00:00.000Z')

    expect(computeMemberLicenceSummary([], now)).toMatchObject({
      licenceStatus: 'none_on_file',
      sharedDocCount: 0,
    })

    expect(
      computeMemberLicenceSummary([
        { status: 'VERIFIED', expiresAt: new Date('2028-06-01T00:00:00.000Z') },
      ], now),
    ).toMatchObject({
      licenceStatus: 'ok',
      expiringSoonCount: 0,
      expiredCount: 0,
    })

    expect(
      computeMemberLicenceSummary([
        { status: 'VERIFIED', expiresAt: new Date('2027-01-20T00:00:00.000Z') },
      ], now),
    ).toMatchObject({
      licenceStatus: 'expiring',
      expiringSoonCount: 1,
      expiredCount: 0,
    })

    expect(
      computeMemberLicenceSummary([
        { status: 'VERIFIED', expiresAt: new Date('2028-06-01T00:00:00.000Z') },
        { status: 'EXPIRED', expiresAt: new Date('2026-12-01T00:00:00.000Z') },
      ], now),
    ).toMatchObject({
      licenceStatus: 'blocked',
      expiredCount: 1,
    })

    expect(
      computeMemberLicenceSummary([
        { status: 'PENDING', expiresAt: new Date('2028-06-01T00:00:00.000Z') },
      ], now),
    ).toMatchObject({
      licenceStatus: 'blocked',
      sharedDocCount: 1,
    })
  })
})
