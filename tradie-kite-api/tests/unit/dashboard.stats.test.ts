import { getTableColumns } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { jobs } from '../../src/db/schema/jobs'
import { getDashboardStats } from '../../src/routes/tradies/handler'

const query = vi.hoisted(() => vi.fn())
vi.mock('../../src/config/db', async () => ({
  db: (await import('drizzle-orm/pg-proxy')).drizzle(query),
}))
vi.mock('../../src/services/abn.service', () => ({ ABNService: {} }))
vi.mock('../../src/domain/legal', () => ({ validateLegalConsent: vi.fn() }))

const now = new Date('2026-12-21T00:50:00.000Z')
const jobKeys = Object.keys(getTableColumns(jobs))

describe('ADR-0067: getDashboardStats completeness (ARRIVED/INVOICED/completed_today/OVERDUE)', () => {
  beforeEach(() => { query.mockReset() })

  it('reads separate aggregates and the formatted next_job in one tenant-scoped query', async () => {
    const job: Record<string, string | number> = {
      id: 'job-arrived',
      title: 'Install shower head',
      status: 'ARRIVED',
      address: '12 Queen St, Brisbane City QLD 4000',
      scheduledAt: '2026-12-21T01:00:00.000Z',
      estimatedDurationMin: 45,
    }
    query.mockResolvedValueOnce({
      rows: [['3', '1', '2', '53598', '28050', ...jobKeys.map(key => job[key] ?? null), 'Sarah Jenkins', '0412000111']],
    })
    const stats = await getDashboardStats('org-1', now)

    expect(query).toHaveBeenCalledTimes(1)
    const [sql, params] = query.mock.calls[0]
    expect(sql).toContain('cross join')
    expect(sql).toContain("count(*) filter (where status in ('COMPLETED', 'INVOICED'))")
    expect(sql).toContain("coalesce(sum(greatest(total_cents - paid_cents, 0)) filter (where status in ('SENT', 'OVERDUE')), 0)")
    expect(sql).toContain('from "invoices" where "invoices"."org_id" = ')
    expect(params.filter((x: string) => x === 'org-1')).toHaveLength(5)
    expect(params).toEqual(expect.arrayContaining([
      '2026-12-20T13:00:00.000Z', '2026-12-21T13:00:00.000Z', 'ARRIVED', 'INVOICED',
    ]))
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

  it.each([
    ['2026-04-05T03:00:00Z', '2026-04-04T13:00:00.000Z', '2026-04-05T14:00:00.000Z'],
    ['2026-10-04T03:00:00Z', '2026-10-03T14:00:00.000Z', '2026-10-04T13:00:00.000Z'],
  ])('F12 uses consecutive Sydney midnights on the DST change at %s', async (instant, start, nextStart) => {
    query.mockResolvedValueOnce({ rows: [] })
    await getDashboardStats('org-1', new Date(instant))
    const [sql, params] = query.mock.calls[0]
    expect(sql).toMatch(/paid_at >= \$\d+ and paid_at < \$\d+/)
    expect(params).toEqual(expect.arrayContaining([start, nextStart]))
    // Sydney boundaries now occur only in the paid-at aggregate.
    expect(params.filter((value: string) => value === nextStart)).toHaveLength(1)
    expect(sql).toContain('at time zone coalesce("jobs"."appointment_timezone"')
    expect(params).toContain(new Date(instant).toISOString())
  })

  it('keeps the invoice totals with no jobs or customer records', async () => {
    query.mockResolvedValueOnce({ rows: [['0', '0', '2', '12500', '0', ...jobKeys.map(() => null), null, null]] })
    expect(await getDashboardStats('org-1', now)).toEqual({
      jobs_today: 0,
      completed_today: 0,
      pending_invoices: 2,
      outstanding_cents: 12500,
      estimated_revenue_today_cents: 0,
      next_job: null,
    })
    expect(query).toHaveBeenCalledTimes(1)
  })
})
