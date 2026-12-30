import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BusinessSession } from '@tradiemate/auth'
import type { DB } from '@tradiemate/business-db'
import { buildApp, type BuildAppOptions } from '../app'
import { createFetchApp } from '../fetch-app'
import { createCoreClient } from '../clients/core-client'

const orgId = '11111111-1111-4111-8111-111111111111'
const profileId = '22222222-2222-4222-8222-222222222222'
const customerId = '33333333-3333-4333-8333-333333333333'
const jobId = '44444444-4444-4444-8444-444444444444'
const origin = 'https://panel.example.test'
const headers = {
  cookie: 'fixture=1', origin, 'content-type': 'application/json',
  'x-expected-profile-id': profileId, 'idempotency-key': 'save-one',
}
const customer = { name: 'Sam', phone: '+61 400 000 000' }
const job = { title: 'Repair', address: '1 Test Rd', day: '2026-12-31', time: '09:30', timezone: 'Australia/Brisbane' }
const created = { jobId, customerId, scheduledAt: '2026-12-30T23:30:00.000Z' }
const result = (data: unknown) => Response.json({ success: true, data })
const options = (role: BusinessSession['role']): BuildAppOptions => ({
  logger: false, panelOrigin: origin, surface: 'panel',
  db: {} as DB, // These routes use Core even without a Business database or website plan.
  core: createCoreClient('https://core.example.test', 'test'),
  verifier: { verify: async () => ({
    outcome: 'verified', profileChanged: false,
    session: { orgId, profileId, role, accountId: profileId, expiresAt: '2027-01-01T00:00:00Z' },
  }) },
})

afterEach(() => { vi.unstubAllGlobals() })

describe('Panel operations (ADR-0156)', () => {
  it('keeps search and paging on the active organisation, even with a caller org hint', async () => {
    const fetchCore = vi.fn<typeof fetch>().mockResolvedValue(result({ items: [], nextCursor: null }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      const res = await app.inject({
        url: `/v1/customers?orgId=${profileId}&q=%20%2B61%20400%20&cursor=${customerId}&owing=true`, headers,
      })
      expect(res.statusCode).toBe(200)
      const url = new URL(String(fetchCore.mock.calls[0][0]))
      expect(url.pathname).toBe(`/internal/orgs/${orgId}/customers`)
      expect(Object.fromEntries(url.searchParams)).toEqual({ q: '+61 400', cursor: customerId, owing: 'true', limit: '25' })
      const changed = await app.inject({ url: '/v1/customers', headers: { ...headers, 'x-expected-profile-id': orgId } })
      expect(changed.statusCode).toBe(409)
      expect(fetchCore).toHaveBeenCalledTimes(1)
    } finally { await app.close() }
  })

  it('never returns another customer for a deep link', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(result({ id: jobId, name: 'Someone else' })))
    const app = buildApp(options('owner'))
    try {
      const response = await app.inject({ url: `/v1/customers/${customerId}`, headers })
      expect(response.statusCode).toBe(404)
      expect(response.body).not.toContain('Someone else')
    } finally { await app.close() }
  })

  it.each(['owner', 'manager'] as const)('forwards %s writes with the session actor and original intent, including on Workers', async role => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ id: customerId, private: 'unused' }))
      .mockResolvedValueOnce(result(created))
      .mockResolvedValueOnce(result(created))
    vi.stubGlobal('fetch', fetchCore)
    const app = await createFetchApp(options(role))
    for (const [path, input, output] of [
      ['customers', customer, { id: customerId }],
      ['jobs', { ...job, customerId }, created],
      ['jobs', { ...job, customerName: customer.name, customerPhone: customer.phone }, created],
    ] as const) {
      const key = crypto.randomUUID()
      const response = await app.request(`${origin}/v1/${path}`, {
        method: 'POST', headers: { ...headers, 'idempotency-key': key, 'x-actor-profile-id': jobId },
        body: JSON.stringify(input),
      })
      expect(response.status).toBe(201)
      expect(await response.json()).toEqual(output)
      expect(fetchCore).toHaveBeenLastCalledWith(`https://core.example.test/internal/orgs/${orgId}/${path}`, expect.objectContaining({
        method: 'POST', redirect: 'error',
        headers: expect.objectContaining({ 'idempotency-key': key, 'x-actor-profile-id': profileId, 'x-request-id': expect.any(String) }),
      }))
      expect(JSON.parse(String(fetchCore.mock.calls.at(-1)?.[1]?.body))).toEqual(input)
    }
  })

  it('rejects invalid dates, ambiguous references, missing keys and stale profiles before calling Core', async () => {
    const fetchCore = vi.fn()
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('manager'))
    try {
      const valid = { ...job, customerId }
      for (const payload of [
        job, { ...job, customerName: 'Sam' }, { ...valid, customerPhone: customer.phone },
        { ...valid, day: '2026-02-30' }, { ...valid, time: '24:00' }, { ...valid, orgId },
      ]) {
        const response = await app.inject({ method: 'POST', url: '/v1/jobs', headers, payload })
        expect(response.statusCode).toBe(422)
      }
      for (const [name, value, status] of [
        ['idempotency-key', '', 422], ['x-expected-profile-id', orgId, 409], ['origin', 'https://other.example', 403],
      ] as const) {
        const response = await app.inject({
          method: 'POST', url: '/v1/customers', headers: { ...headers, [name]: value }, payload: customer,
        })
        expect(response.statusCode).toBe(status)
      }
      const blocked = await createFetchApp(options('tradie'))
      expect((await blocked.request(`${origin}/v1/jobs`, { method: 'POST', headers, body: JSON.stringify(valid) })).status).toBe(403)
      expect(fetchCore).not.toHaveBeenCalled()
    } finally { await app.close() }
  })

  it('uses safe failure messages and never retries lost writes', async () => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: { code: 'SUBSCRIPTION_LIMIT_REACHED', message: 'private detail' } }, { status: 403 }))
      .mockRejectedValueOnce(new Error('private detail'))
      .mockResolvedValueOnce(result({ customerId }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      for (const status of [403, 502, 502]) {
        const response = await app.inject({ method: 'POST', url: '/v1/jobs', headers, payload: { ...job, customerId } })
        expect(response.statusCode).toBe(status)
        expect(response.body).not.toContain('private detail')
      }
      expect(fetchCore).toHaveBeenCalledTimes(3)
    } finally { await app.close() }
  })
})
