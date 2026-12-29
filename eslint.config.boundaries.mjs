// Cross-import boundaries between tradie-kite-business/ and the core API (ADR-0006).
// tradie-kite-business/* MUST NOT import tradie-kite-api and vice versa; share only via packages/*.
// Usage: npx eslint -c eslint.config.boundaries.mjs "packages/ui/src/**/*.{ts,tsx}" "packages/ui-native/src/**/*.{ts,tsx}" "tradie-kite-business/**/*.{ts,tsx}" "tradie-kite-api/**/*.{ts,tsx}"
// (Each app in tradie-kite-business/ and core should also extend this rule in its own
//  eslint config when scaffolded, so it runs in that app's CI.)

import tsParser from '@typescript-eslint/parser'

const forbidCoreFromBusiness = {
  files: ['tradie-kite-business/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/tradie-kite-api', 'tradiemate-backend'],
            message:
              'tradie-kite-business/* must not import tradie-kite-api. Share via packages/* (contracts, auth, domain).',
          },
        ],
      },
    ],
  },
}

const forbidBusinessFromCore = {
  files: ['tradie-kite-api/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/tradie-kite-business', '@tradiemate/business-*'],
            message:
              'tradie-kite-api must not import tradie-kite-business/*. Communicate via webhook/outbox + internal API.',
          },
        ],
      },
    ],
  },
}

const forbidAppsFromUi = {
  files: ['packages/ui/src/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@/**',
              '**/tradie-kite-api',
              '**/tradie-kite-app',
              '**/tradie-kite-business',
              '**/tradie-kite-web',
              '@tradiemate/business-*',
              'tradiemate-backend',
            ],
            message: 'packages/ui must not import application code.',
          },
        ],
      },
    ],
  },
}

const forbidAppsFromUiNative = {
  files: ['packages/ui-native/src/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@/**',
              '**/tradie-kite-api',
              '**/tradie-kite-app',
              '**/tradie-kite-business',
              '**/tradie-kite-web',
              '@tradiemate/ui',
              '@tradiemate/business-*',
              'tradiemate-backend',
            ],
            message:
              'packages/ui-native must not import application code or the web UI package. Components are presentational: strings and callbacks in, theme tokens only.',
          },
        ],
      },
    ],
  },
}

export default [forbidCoreFromBusiness, forbidBusinessFromCore, forbidAppsFromUi, forbidAppsFromUiNative]
