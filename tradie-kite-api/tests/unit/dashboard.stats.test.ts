import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('ADR-0067: getDashboardStats completeness (ARRIVED/INVOICED/completed_today/OVERDUE)', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('returns completed_today, jobs_today, pending_invoices, revenue, and formatted next_job', async () => {
    let selectCall = 0
    const dbMock = {
      select: vi.fn((fields) => {
        const idx = selectCall++
        const chain: any = {
          from: vi.fn(() => chain),
          leftJoin: vi.fn(() => chain),
          where: vi.fn((condition) => {
            if (idx === 0) return Promise.resolve([{ total: 3, upcoming: 1, inProgress: 0, commuting: 1, completed: 1 }])
            if (idx === 1) {
              const dialect = new PgDialect()
              expect(dialect.sqlToQuery(condition)).toMatchObject({ sql: '"invoices"."org_id" = $1', params: ['org-1'] })
              expect(dialect.sqlToQuery(fields.outstanding).sql).toBe(
                "coalesce(sum(total_cents) filter (where status in ('SENT', 'OVERDUE')), 0)",
              )
              expect(dialect.sqlToQuery(fields.todayRevenue).params).toEqual([
                '2026-12-20T13:00:00.000Z', '2026-12-21T12:59:59.999Z',
              ])
              return Promise.resolve([{ pendingCount: 2, outstanding: '53598', todayRevenue: 28050 }])
            }
            return chain
          }),
          orderBy: vi.fn(() => chain),
          limit: vi.fn(() =>
            Promise.resolve([
              {
                job: {
                  id: 'job-arrived',
                  title: 'Install shower head',
                  status: 'ARRIVED',
                  address: '12 Queen St, Brisbane City QLD 4000',
                  scheduledAt: new Date('2026-12-21T01:00:00.000Z'),
                  estimatedDurationMin: 45,
                },
                customer: {
                  id: 'cust-1',
                  name: 'Sarah Jenkins',
                  phone: '0412000111',
                },
              },
            ]),
          ),
        }
        return chain
      }),
    }

    vi.doMock('../../src/config/db', () => ({ db: dbMock }))
    vi.doMock('../../src/services/abn.service', () => ({ ABNService: {} }))
    vi.doMock('../../src/domain/legal', () => ({ validateLegalConsent: vi.fn() }))

    const { getDashboardStats } = await import('../../src/routes/tradies/handler')
    const stats = await getDashboardStats('org-1', new Date('2026-12-21T00:50:00.000Z'))

    expect(stats).toMatchObject({
      jobs_today: 3,
      completed_today: 1,
      pending_invoices: 2,
      outstanding_cents: 53598,
      estimated_revenue_today_cents: 28050,
    })
    expect(stats.next_job).toMatchObject({
      id: 'job-arrived',
      status: 'ARRIVED',
      customerName: 'Sarah Jenkins',
      customerPhone: '0412000111',
    })
  })
})
