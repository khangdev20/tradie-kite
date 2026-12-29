import { beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'

describe('ADR-0065: GET /api/v1/earnings/stats accuracy & GST breakdown', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('returns netEarned, gstCollected, totalEarned, chartData, and pendingPayout (SENT + OVERDUE)', async () => {
    const paidInvoices = [
      {
        subtotalCents: 100000,
        gstCents: 10000,
        totalCents: 110000,
        paidAt: new Date('2026-12-10T02:00:00.000Z'), // 10 Dec Sydney
      },
      {
        subtotalCents: 50000,
        gstCents: 5000,
        totalCents: 55000,
        paidAt: new Date('2026-12-10T05:00:00.000Z'), // 10 Dec Sydney
      },
    ]

    let selectCall = 0
    const whereArgs: unknown[] = []
    const dbMock = {
      select: vi.fn(() => {
        const idx = selectCall++
        const chain: any = {
          from: vi.fn(() => chain),
          where: vi.fn((arg: unknown) => {
            whereArgs.push(arg)
            if (idx === 0) return Promise.resolve(paidInvoices)
            // Sum of SENT + OVERDUE unpaid invoices
            return Promise.resolve([{ total: 77500 }])
          }),
        }
        return chain
      }),
    }

    vi.doMock('../../src/middleware/auth.middleware', () => ({
      requireAuth: async (req: any) => {
        req.tradie = { id: 'tradie-1', email: 'dave@example.com' }
      },
    }))
    vi.doMock('../../src/utils/tenant', () => ({
      requireTenant: () => ({ orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }),
    }))
    vi.doMock('../../src/config/db', () => ({ db: dbMock }))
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
    await app.ready()

    const res = await app.inject({ method: 'GET', url: '/api/v1/earnings/stats?period=month' })
    expect(res.statusCode).toBe(200)
    const body = res.json()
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
    expect(whereArgs).toHaveLength(2)

    await app.close()
  })
})
