import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CURRENT_LEGAL_VERSIONS, validateLegalConsent } from '../../src/domain/legal'

describe('legal consent for receipt and document uploads', () => {
  const input = {
    terms_version: CURRENT_LEGAL_VERSIONS.terms,
    privacy_version: CURRENT_LEGAL_VERSIONS.privacy,
    disclaimer_version: CURRENT_LEGAL_VERSIONS.disclaimer,
  }

  it('matches the published draft versions, including the disclaimer in the Terms', () => {
    const docs = new URL('../../../docs/legal/', import.meta.url)
    for (const [filename, version] of [
      ['terms-and-conditions.md', input.terms_version],
      ['privacy-policy.md', input.privacy_version],
    ]) {
      const text = readFileSync(new URL(filename, docs), 'utf8')
      expect(text).toContain('**Version:** ' + version)
      expect(text).not.toMatch(/textract/i)
      expect(text).toContain('We do not send your receipts or documents to OpenAI for scanning.')
    }
    expect(input.disclaimer_version).toBe(input.terms_version)
    expect(validateLegalConsent(input)).toBeNull()
    expect(validateLegalConsent(undefined)).toBe('LEGAL_CONSENT_REQUIRED')
  })

  it.each([
    ['terms_version', 'TERMS_VERSION_MISMATCH'],
    ['privacy_version', 'PRIVACY_VERSION_MISMATCH'],
    ['disclaimer_version', 'DISCLAIMER_VERSION_MISMATCH'],
  ])('rejects a stale %s on new submissions', (field, code) => {
    expect(validateLegalConsent({ ...input, [field]: '2026-11-29' })).toBe(code)
  })
})
