import { describe, expect, it } from 'vitest'
import {
  buildDigestPriorities,
  computeDigestWeekWindow,
  computeProfitability,
  computeSuburbs,
  type RawInsightJob,
} from '../../src/services/insights-digest.service'

const uuid = (n: string) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`

describe('ADR-0173 Wave 4 · Insights & Monday Digest pure aggregations', () => {
  const sampleRows: RawInsightJob[] = [
    {
      id: uuid('1'),
      jobTypeId: uuid('a'),
      jobTypeName: 'Hot water replacement',
      suburb: 'Paddington',
      quotedMinutes: 120,
      commutingStartedAt: new Date('2026-12-10T00:00:00Z'),
      arrivedAt: new Date('2026-12-10T00:18:00Z'),
      startedAt: new Date('2026-12-10T00:20:00Z'),
      completedAt: new Date('2026-12-10T02:20:00Z'),
      revenueExGstCents: 180000,
      recordedCostExGstCents: 82000,
      hasRecordedCost: true,
    },
    {
      id: uuid('2'),
      jobTypeId: uuid('a'),
      jobTypeName: 'Hot water replacement',
      suburb: 'paddington',
      quotedMinutes: 120,
      commutingStartedAt: null,
      arrivedAt: null,
      startedAt: null,
      completedAt: null,
      revenueExGstCents: 160000,
      recordedCostExGstCents: 0,
      hasRecordedCost: false,
    },
    {
      id: uuid('3'),
      jobTypeId: null,
      jobTypeName: null,
      suburb: null,
      quotedMinutes: 60,
      commutingStartedAt: new Date('2026-12-11T01:00:00Z'),
      arrivedAt: new Date('2026-12-11T01:25:00Z'),
      startedAt: new Date('2026-12-11T01:30:00Z'),
      completedAt: new Date('2026-12-11T02:45:00Z'),
      revenueExGstCents: 45000,
      recordedCostExGstCents: 12000,
      hasRecordedCost: true,
    },
  ]

  it('computes profitability by job type and explicitly flags incomplete cost and time records', () => {
    const result = computeProfitability({
      period: 'quarter',
      from: '2026-10-01',
      to: '2027-01-01',
      timezone: 'Australia/Brisbane',
      rows: sampleRows,
    })

    expect(result.summary.jobsCount).toBe(3)
    expect(result.summary.revenueCents).toBe(385000)
    expect(result.summary.recordedCostCents).toBe(94000)
    expect(result.summary.grossMarginCents).toBe(291000)
    expect(result.summary.jobsWithCostCount).toBe(2)
    expect(result.summary.incompleteCostCount).toBe(1)
    expect(result.summary.jobsWithTimeCount).toBe(2)
    expect(result.summary.incompleteTimeCount).toBe(1)

    expect(result.byJobType).toHaveLength(2)
    expect(result.byJobType[0]).toMatchObject({
      name: 'Hot water replacement',
      jobsCount: 2,
      revenueCents: 340000,
      recordedCostCents: 82000,
      grossMarginCents: 258000,
      avgQuotedMinutes: 120,
      avgActualMinutes: 120,
      incompleteCostCount: 1,
      incompleteTimeCount: 1,
    })
    expect(result.byJobType[1]).toMatchObject({
      jobTypeId: null,
      name: 'Uncategorised',
      jobsCount: 1,
      revenueCents: 45000,
      recordedCostCents: 12000,
      avgActualMinutes: 75,
      incompleteCostCount: 0,
      incompleteTimeCount: 0,
    })
  })

  it('aggregates suburbs case-insensitively and counts jobs missing a suburb separately', () => {
    const result = computeSuburbs({
      period: 'quarter',
      from: '2026-10-01',
      to: '2027-01-01',
      timezone: 'Australia/Brisbane',
      rows: sampleRows,
    })

    expect(result.unassignedSuburbJobsCount).toBe(1)
    expect(result.suburbs).toHaveLength(1)
    expect(result.suburbs[0]).toMatchObject({
      suburb: 'Paddington',
      jobsCount: 2,
      revenueCents: 340000,
      avgJobCents: 170000,
      avgTravelMinutes: 18,
      avgActualMinutes: 120,
      incompleteTimeCount: 1,
    })
  })

  it('computes the previous local Monday–Sunday week window accurately across weekdays', () => {
    // 2027-01-01 is a Friday -> current week Mon 2026-12-28 -> last week Mon 2026-12-21..Sun 2026-12-27
    expect(computeDigestWeekWindow('2027-01-01')).toEqual({
      weekStart: '2026-12-21',
      weekEnd: '2026-12-27',
    })
    // 2027-01-04 is a Monday -> last week Mon 2026-12-28..Sun 2027-01-03
    expect(computeDigestWeekWindow('2027-01-04')).toEqual({
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
    })
  })

  it('builds at most 3 real digest priorities and returns empty array when nothing needs action', () => {
    expect(buildDigestPriorities({
      overdueCount: 0,
      overdueCents: 0,
      staleQuotesCount: 0,
      staleQuotesCents: 0,
      expiringLicencesCount: 0,
    })).toEqual([])

    const full = buildDigestPriorities({
      overdueCount: 2,
      overdueCents: 128000,
      staleQuotesCount: 3,
      staleQuotesCents: 450000,
      expiringLicencesCount: 1,
    })
    expect(full).toHaveLength(3)
    expect(full.map(p => p.href)).toEqual([
      '/dashboard/payments',
      '/dashboard/quotes',
      '/dashboard/compliance',
    ])
  })
})
