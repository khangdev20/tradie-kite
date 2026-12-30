/** Must match tradie-kite-api/src/domain/legal.ts CURRENT_LEGAL_VERSIONS */
export const LEGAL_VERSIONS = {
  terms: '2026-12-31',
  privacy: '2026-12-31',
  // Disclaimer content is merged into the Terms & Conditions document (ADR-0008),
  // but the version key is kept so API legal-consent validation stays in sync.
  disclaimer: '2026-12-31',
} as const

export type LegalDocKey = keyof typeof LEGAL_VERSIONS

/** Shared drafts in docs/legal/ are pending Australian legal review. */
export const LEGAL_DOCS = {
  terms: { title: 'Terms & Conditions', source: 'docs/legal/terms-and-conditions.md' },
  privacy: { title: 'Privacy Policy', source: 'docs/legal/privacy-policy.md' },
  community: { title: 'Community Standards', source: 'docs/legal/community-standards.md' },
} as const
