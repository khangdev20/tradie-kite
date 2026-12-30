import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drizzle } from 'drizzle-orm/pg-proxy'
import Fastify from 'fastify'

describe('ADR-0065: GET /api/v1/earnings/stats accuracy & GST breakdown', () => {
  const query = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    query.mockReset()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T03:00:00Z'))
  })
  afterEach(() => vi.useRealTimers())

  async function getStats(period: string) {
    vi.doMock('../../src/middleware/auth.middleware', () => ({
      requireAuth: async (req: any) => {
        req.tradie = { id: 'tradie-1', email: 'dave@example.com' }
      },
    }))
    vi.doMock('../../src/utils/tenant', () => ({
      requireTenant: () => ({ orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }),
    }))
    vi.doMock('../../src/config/db', () => ({ db: drizzle(query) }))
    vi.doMock('../../src/config/env', () => ({ env: { NODE_ENV: 'test', WEB_APP_URL: 'https://tradiemate.com.au' } }))
    vi.doMock('../../src/config/stripe', () => ({ stripe: {} }))
    vi.doMock('../../src/services/payment.service', () => ({ requireStripeAccount: vi.fn() }))
    vi.doMock('../../src/services/stripe-account.service', () => ({ connectOrganisationStripe: vi.fn() }))
    vi.doMock('../../src/services/expense.service', () => ({ ExpenseService: {} }))
    vi.doMock('../../src/services/internal-org.service', () => ({ InternalOrgService: {} }))
    vi.doMock('../../src/services/tax-report.service', () => ({ buildAppTaxReport: vi.fn() }))
    vi.doMock('../../src/services/invoice-write.service', () => ({ requireInvoiceKey: vi.fn() }))

    const { earningsRoutes } = await import('../../src/routes/earnings/index')
    const app = Fastify()
    app.register(earningsRoutes, { prefix: '/api/v1/earnings' })
    try {
      const res = await app.inject({ method: 'GET', url: `/api/v1/earnings/stats?period=${period}` })
      expect(res.statusCode).toBe(200)
      return res.json()
    } finally {
      await app.close()
    }
  }

  it('returns netEarned, gstCollected, totalEarned, chartData, and pendingPayout (SENT + OVERDUE)', async () => {
    query.mockResolvedValueOnce({ rows: [
      [100000, 10000, 110000, '2026-12-09T13:30:00Z'], // 10 Dec Sydney, 9 Dec UTC
      [50000, 5000, 55000, '2026-12-10T05:00:00Z'],
    ] }).mockResolvedValueOnce({ rows: [['77500']] })
    const body = await getStats('month')
    expect(body.success).toBe(true)
    expect(body.data).toMatchObject({
      period: 'month',
      totalEarned: 165000,
      netEarned: 150000,
      gstCollected: 15000,
      jobsCount: 2,
      avgJobValue: 82500,
      pendingPayout: 77500,
    })
    const day10 = body.data.chartData.find((d: any) => d.label === '10')
    expect(day10).toEqual({ label: '10', amount: 165000 })
    expect(query).toHaveBeenCalledTimes(2)
    const [[paidSql, paidParams], [pendingSql, pendingParams]] = query.mock.calls
    expect(paidSql).toContain('"invoices"."org_id" = $1 and "invoices"."status" = $2')
    expect(paidSql).toContain('"invoices"."paid_at" >= $3 and "invoices"."paid_at" < $4')
    expect(paidParams).toEqual(['org-1', 'PAID', '2026-11-30T13:00:00.000Z', '2026-12-31T13:00:00.000Z'])
    expect(pendingSql).toContain('SUM(GREATEST("total_cents" - "paid_cents", 0))')
    expect(pendingSql).toContain('"invoices"."org_id" = $1 and "invoices"."status" in ($2, $3)')
    expect(pendingParams).toEqual(['org-1', 'SENT', 'OVERDUE'])
  })

  // Fixed UTC instants for Sydney midnights, independent of the route's date helpers.
  it.each([
    // DST starts on Sunday 4 October. This week lasts 167 hours.
    ['week', '2026-10-04T12:59:59Z', '2026-09-27T14:00:00.000Z', '2026-10-04T13:00:00.000Z', 'Sun'],
    // DST ends in April. The final midnight has a different offset from the first.
    ['month', '2026-04-15T03:00:00Z', '2026-03-31T13:00:00.000Z', '2026-04-30T14:00:00.000Z', '30'],
    ['month', '2028-02-29T03:00:00Z', '2028-01-31T13:00:00.000Z', '2028-02-29T13:00:00.000Z', '29'],
    ['year', '2026-12-31T12:59:59Z', '2025-12-31T13:00:00.000Z', '2026-12-31T13:00:00.000Z', 'Dec'],
  ])('includes the last millisecond and excludes next Sydney midnight for %s at %s',
    async (period, now, start, nextStart, lastLabel) => {
      vi.setSystemTime(new Date(now))
      query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [['0']] })
      const { data } = await getStats(period)

      const [sql, params] = query.mock.calls[0]
      expect(sql).toContain('"invoices"."paid_at" >= $3 and "invoices"."paid_at" < $4')
      expect(params.slice(2)).toEqual([start, nextStart])
      expect(data.chartData.at(-1).label).toBe(lastLabel)
    })
})
