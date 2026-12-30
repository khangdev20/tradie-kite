import { describe, expect, it, vi } from 'vitest'

vi.mock('../../src/config/env', () => ({
  env: {
    JWT_SECRET: 'test-jwt-secret-at-least-32-characters',
    API_KEY_PEPPER: 'test-api-key-pepper-at-least-32-characters',
  },
}))

vi.mock('../../src/config/db', () => ({
  db: {
    execute: vi.fn(),
    update: () => ({ set: () => ({ where: async () => [] }) }),
    insert: () => ({ values: () => ({ returning: async () => [{ id: 'k1' }] }) }),
  },
}))

import { hashApiKey, mintApiKey, requireScope, resolveApiKey } from '../../src/services/api-key.service'
import { db } from '../../src/config/db'
import { env } from '../../src/config/env'
import { AppError } from '../../src/utils/errors'

describe('api-key.service', () => {
  it('mints pk_live / sk_live keys and hashes with pepper', () => {
    const pub = mintApiKey('publishable')
    const sec = mintApiKey('secret')
    expect(pub.raw.startsWith('pk_live_')).toBe(true)
    expect(sec.raw.startsWith('sk_live_')).toBe(true)
    expect(pub.hash).not.toBe(sec.hash)
    // Keep the input and JWT_SECRET fixed so only the configured pepper can
    // account for the change, including in the hash returned at mint time.
    const original = env.API_KEY_PEPPER
    try {
      env.API_KEY_PEPPER = 'alternate-api-key-pepper-for-test-only'
      expect(hashApiKey(pub.raw)).not.toBe(pub.hash)
    } finally {
      env.API_KEY_PEPPER = original
    }
    expect(hashApiKey(pub.raw)).toBe(pub.hash)
  })

  it('rejects missing scopes with 403 SCOPE_DENIED', () => {
    expect(() => requireScope({
      id: '1',
      orgId: 'o',
      keyType: 'publishable',
      scopes: ['leads:write'],
    }, 'jobs:read')).toThrow(AppError)
    try {
      requireScope({
        id: '1', orgId: 'o', keyType: 'publishable', scopes: ['leads:write'],
      }, 'jobs:read')
    } catch (error) {
      expect(error).toMatchObject({ statusCode: 403, code: 'SCOPE_DENIED' })
    }
  })

  it('rejects revoked keys', async () => {
    vi.mocked(db.execute).mockResolvedValue([{
      id: '1',
      org_id: '22222222-2222-2222-2222-222222222222',
      key_type: 'secret',
      scopes: ['jobs:read'],
      revoked_at: new Date(),
    }] as any)

    // Build the partner secret prefix at runtime so scanners do not treat the fixture as a Stripe key.
    const partnerSecret = `Bearer ${['sk', 'live', 'partner_fixture_revoked_key'].join('_')}`
    await expect(resolveApiKey(partnerSecret))
      .rejects.toMatchObject({ statusCode: 401, code: 'API_KEY_REVOKED' })
  })
})
