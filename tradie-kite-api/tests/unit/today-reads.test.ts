import Fastify, { type FastifyRequest } from 'fastify'
import { getTableColumns } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { jobs } from '../../src/db/schema/jobs'
import { notifications } from '../../src/db/schema/notifications'
import { decodeCreatedCursor, encodeCreatedCursor } from '../../src/utils/cursor'
import { setupErrorHandler } from '../../src/utils/errors'
import { jobRoutes } from '../../src/routes/jobs'
import { notificationRoutes } from '../../src/routes/notifications'

// Compile the actual Drizzle queries and count executions, without a database.
const query = vi.hoisted(() => vi.fn())
vi.mock('../../src/config/db', async () => ({
  db: (await import('drizzle-orm/pg-proxy')).drizzle(query),
}))
vi.mock('../../src/config/firebase', () => ({ firestore: {} }))
vi.mock('../../src/middleware/auth.middleware', () => ({
  requireAuth: async (request: FastifyRequest) => {
    request.tradie = { id: 'tradie-1' } as FastifyRequest['tradie']
  },
  requireOnboarded: async () => undefined,
}))
vi.mock('../../src/utils/tenant', () => ({ requireTenant: () => ({ orgId: 'org-1' }) }))

const firstId = '22222222-2222-4222-8222-222222222222'
const createdAt = '2026-12-28T00:00:00.123456Z'
function jobRow(id: string) {
  const job: Record<string, string> = { id, title: 'Tap repair', status: 'UPCOMING', createdAt }
  return [...Object.keys(getTableColumns(jobs)).map(key => job[key] ?? null),
    'Customer', '0400000000', createdAt, '5']
}

describe('Today read queries', () => {
  const app = Fastify()
  beforeAll(async () => {
    setupErrorHandler(app)
    await app.register(jobRoutes, { prefix: '/jobs' })
    await app.register(notificationRoutes, { prefix: '/notifications' })
    await app.ready()
  })
  beforeEach(() => { query.mockReset() })
  afterAll(() => app.close())

  it('reads the job page and scoped total once with the original microsecond cursor', async () => {
    query.mockResolvedValueOnce({ rows: [jobRow(firstId), jobRow('11111111-1111-4111-8111-111111111111')] })
    const response = await app.inject('/jobs?limit=1&status=PENDING')
    expect(response.statusCode, response.body).toBe(200)
    expect(query).toHaveBeenCalledTimes(1)
    const [sql, params] = query.mock.calls[0]
    expect(sql).toContain('(select count(*) from "jobs"')
    expect(params.filter((x: string) => x === 'UPCOMING')).toHaveLength(2)
    expect(params.filter((x: string) => x === 'org-1')).toHaveLength(3)
    const data = response.json().data
    expect(data.jobs).toMatchObject([{ id: firstId, customerName: 'Customer', customerPhone: '0400000000' }])
    expect(data.jobs[0]).not.toHaveProperty('total')
    expect(data.meta.total).toBe(5)
    expect(decodeCreatedCursor(data.meta.nextCursor)).toEqual({ id: firstId, createdAt })
  })

  it('returns zero without counting again on an empty first page', async () => {
    query.mockResolvedValueOnce({ rows: [] })
    const response = await app.inject('/jobs')
    expect(response.json().data).toMatchObject({ jobs: [], meta: { total: 0, nextCursor: null } })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it.each(['offset=12', 'cursor=' + encodeCreatedCursor({ id: firstId, createdAt })])(
    'preserves totals when the page is exhausted (%s)', async suffix => {
      query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ count: '5' }] })
      const response = await app.inject('/jobs?status=PENDING&' + suffix)
      expect(response.json().data).toMatchObject({ jobs: [], meta: { total: 5, nextCursor: null } })
      expect(query.mock.calls[1][1]).toEqual(['org-1', 'UPCOMING'])
    },
  )

  it('rejects an invalid cursor before reading jobs', async () => {
    const response = await app.inject('/jobs?cursor=bad')
    expect(response.statusCode).toBe(422)
    expect(query).not.toHaveBeenCalled()
  })

  it('fetches only the account unread count for limit zero', async () => {
    query.mockResolvedValueOnce({ rows: [['37']] })
    const response = await app.inject('/notifications?limit=0')
    expect(response.json().data).toEqual({ notifications: [], unreadCount: 37 })
    expect(query).toHaveBeenCalledTimes(1)
    expect(query.mock.calls[0][1]).toEqual(['tradie-1', false])
  })

  it.each(['', '?limit=2&offset=1'])(
    'keeps the normal paginated query for notifications%s', async suffix => {
      const item: Record<string, unknown> = {
        id: firstId, orgId: 'org-2', body: 'Personal details', data: { kind: 'PUBLIC_REQUEST' },
      }
      const row = Object.keys(getTableColumns(notifications)).map(key => item[key] ?? null)
      query.mockResolvedValueOnce({ rows: [row] }).mockResolvedValueOnce({ rows: [['4']] })
      const response = await app.inject('/notifications' + suffix)
      expect(response.json().data).toMatchObject({
        notifications: [{ id: firstId, body: 'Switch to your personal profile to review this request.', data: null }],
        unreadCount: 4,
      })
      expect(query.mock.calls[0][0]).toContain('order by')
      expect(query.mock.calls[0][1]).toEqual(suffix ? ['tradie-1', 2, '1'] : ['tradie-1', 30])
      expect(query).toHaveBeenCalledTimes(2)
    },
  )

  it.each(['0x', '', '-1', '0.5'])(
    'falls back to the bounded default for malformed limits (%s)', async limit => {
      query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['4']] })
      const response = await app.inject('/notifications?limit=' + limit)
      expect(response.statusCode).toBe(200)
      expect(query.mock.calls[0][1]).toEqual(['tradie-1', 30])
    },
  )
})
