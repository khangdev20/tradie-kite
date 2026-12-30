import Fastify from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DbTransaction } from '../../src/config/db'
import { sendOtpHandler } from '../../src/routes/auth/handler'
import { EntitlementService } from '../../src/services/entitlement.service'
import { queryChain } from '../helpers/query-chain'

const provider = vi.hoisted(() => vi.fn())
vi.mock('../../src/config/auth', () => ({ auth: { handler: provider } }))
vi.mock('../../src/utils/redis', () => ({ redis: {} }))
vi.mock('../../src/config/db', () => ({ db: {} }))

afterEach(() => vi.restoreAllMocks())

describe('OTP rate limit error contract', () => {
  it('normalizes the provider rate limit code and forwards Retry-After', async () => {
    provider.mockResolvedValueOnce(Response.json(
      { code: 'UPSTREAM_LIMIT', message: 'Try again later.' },
      { status: 429, headers: { 'Retry-After': '37' } },
    ))
    const app = Fastify()
    app.post('/auth/otp/send', sendOtpHandler)
    try {
      const response = await app.inject({
        method: 'POST', url: '/auth/otp/send', payload: { phone: '0412000111' },
      })
      expect(response.statusCode).toBe(429)
      expect(response.headers['retry-after']).toBe('37')
      expect(response.json()).toMatchObject({ code: 'RATE_LIMITED', error: 'Try again later.' })
    } finally {
      await app.close()
    }
  })
})

describe('Subscription limit error contract', () => {
  it('allows the last free job and rejects further usage and reservations with the same 403 code', async () => {
    // No subscription or overrides. The free plan allows 30 jobs per month.
    const tx = {
      select: () => queryChain([]),
      insert: () => queryChain([]), // no slot returned by the guarded upsert
    } as unknown as DbTransaction
    vi.spyOn(EntitlementService, 'getUsageCount').mockResolvedValueOnce(29).mockResolvedValueOnce(30)
    const check = () => EntitlementService.requireUsageLimit('tradie-1', 'jobsCreated', 'maxJobsPerMonth', tx)
    const exhausted = { statusCode: 403, code: 'SUBSCRIPTION_LIMIT_REACHED' }
    await expect(check()).resolves.toBeUndefined()
    await expect(check()).rejects.toMatchObject(exhausted)
    await expect(EntitlementService.consumeJobSlot('tradie-1', tx)).rejects.toMatchObject(exhausted)
  })
})
