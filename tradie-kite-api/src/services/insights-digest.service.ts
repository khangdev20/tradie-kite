import { and, eq, gte, inArray, isNotNull, isNull, lt, lte, sql } from 'drizzle-orm'
import {
  insightsProfitabilitySchema,
  insightsSuburbsSchema,
  mondayDigestSchema,
  type InsightsProfitability,
  type InsightsProfitabilityRow,
  type InsightsQuery,
  type InsightsSuburbRow,
  type InsightsSuburbs,
  type MondayDigest,
  type MondayDigestPriority,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { tradeDocuments } from '../db/schema/documents'
import { invoices } from '../db/schema/invoices'
import { jobTypes } from '../db/schema/job-types'
import { jobs } from '../db/schema/jobs'
import { expenses } from '../db/schema/org-payments'
import { profiles } from '../db/schema/profiles'
import { quotes } from '../db/schema/quotes'
import type { ResolvedOrg } from './internal-org.service'
import { dayInTimezone, periodStartDay } from './internal-facade.service'
import { invoiceDates } from './invoice-dates'
import { basQuarterForOrg } from './tax-report.service'

const DAY_MS = 24 * 60 * 60 * 1000

const audFormatter = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  maximumFractionDigits: 0,
})

export interface RawInsightJob {
  id: string
  jobTypeId: string | null
  jobTypeName: string | null
  suburb: string | null
  quotedMinutes: number | null
  commutingStartedAt: Date | null
  arrivedAt: Date | null
  startedAt: Date | null
  completedAt: Date | null
  revenueExGstCents: number
  recordedCostExGstCents: number
  hasRecordedCost: boolean
}

function durationMinutes(start: Date | null, end: Date | null): number | null {
  if (!start || !end) return null
  const diffMin = Math.round((end.getTime() - start.getTime()) / 60_000)
  if (!Number.isFinite(diffMin) || diffMin <= 0 || diffMin > 24 * 60) return null
  return diffMin
}

/** Pure profitability aggregation by job type, flagging incomplete cost/time honestly (ADR-0173 Wave 4). */
export function computeProfitability(
  input: {
    period: InsightsQuery['period']
    from: string
    to: string
    timezone: string
    rows: RawInsightJob[]
  },
): InsightsProfitability {
  const buckets = new Map<string, {
    jobTypeId: string | null
    name: string
    jobsCount: number
    revenueCents: number
    recordedCostCents: number
    quotedSum: number
    quotedCount: number
    actualSum: number
    actualCount: number
    incompleteCostCount: number
    incompleteTimeCount: number
  }>()

  let totalRevenueCents = 0
  let totalCostCents = 0
  let jobsWithCostCount = 0
  let jobsWithTimeCount = 0
  let totalIncompleteCost = 0
  let totalIncompleteTime = 0

  for (const row of input.rows) {
    const cleanName = row.jobTypeName?.trim() || 'Uncategorised'
    const key = row.jobTypeId ?? `name:${cleanName.toLowerCase()}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        jobTypeId: row.jobTypeId,
        name: cleanName,
        jobsCount: 0,
        revenueCents: 0,
        recordedCostCents: 0,
        quotedSum: 0,
        quotedCount: 0,
        actualSum: 0,
        actualCount: 0,
        incompleteCostCount: 0,
        incompleteTimeCount: 0,
      }
      buckets.set(key, bucket)
    }

    bucket.jobsCount += 1
    bucket.revenueCents += row.revenueExGstCents
    bucket.recordedCostCents += row.recordedCostExGstCents
    totalRevenueCents += row.revenueExGstCents
    totalCostCents += row.recordedCostExGstCents

    if (row.hasRecordedCost) {
      jobsWithCostCount += 1
    } else {
      bucket.incompleteCostCount += 1
      totalIncompleteCost += 1
    }

    if (row.quotedMinutes != null && row.quotedMinutes > 0) {
      bucket.quotedSum += row.quotedMinutes
      bucket.quotedCount += 1
    }

    const actualMin = durationMinutes(row.startedAt, row.completedAt)
    if (actualMin != null) {
      bucket.actualSum += actualMin
      bucket.actualCount += 1
      jobsWithTimeCount += 1
    } else {
      bucket.incompleteTimeCount += 1
      totalIncompleteTime += 1
    }
  }

  const byJobType: InsightsProfitabilityRow[] = Array.from(buckets.values())
    .map((b) => {
      const grossMarginCents = b.revenueCents - b.recordedCostCents
      const grossMarginPct = b.revenueCents > 0
        ? Math.round((grossMarginCents / b.revenueCents) * 1000) / 10
        : null
      return {
        jobTypeId: b.jobTypeId,
        name: b.name,
        jobsCount: b.jobsCount,
        revenueCents: b.revenueCents,
        recordedCostCents: b.recordedCostCents,
        grossMarginCents,
        grossMarginPct,
        avgQuotedMinutes: b.quotedCount > 0 ? Math.round(b.quotedSum / b.quotedCount) : null,
        avgActualMinutes: b.actualCount > 0 ? Math.round(b.actualSum / b.actualCount) : null,
        incompleteCostCount: b.incompleteCostCount,
        incompleteTimeCount: b.incompleteTimeCount,
      }
    })
    .sort((a, b) => b.revenueCents - a.revenueCents || b.jobsCount - a.jobsCount)

  const grossMarginCents = totalRevenueCents - totalCostCents
  const grossMarginPct = totalRevenueCents > 0
    ? Math.round((grossMarginCents / totalRevenueCents) * 1000) / 10
    : null

  return insightsProfitabilitySchema.parse({
    period: input.period,
    from: input.from,
    to: input.to,
    timezone: input.timezone,
    summary: {
      revenueCents: totalRevenueCents,
      recordedCostCents: totalCostCents,
      grossMarginCents,
      grossMarginPct,
      jobsCount: input.rows.length,
      jobsWithCostCount,
      jobsWithTimeCount,
      incompleteCostCount: totalIncompleteCost,
      incompleteTimeCount: totalIncompleteTime,
    },
    byJobType,
  })
}

/** Pure suburb aggregation directly from Core jobs (never inferred from org_daily_facts). */
export function computeSuburbs(
  input: {
    period: InsightsQuery['period']
    from: string
    to: string
    timezone: string
    rows: RawInsightJob[]
  },
): InsightsSuburbs {
  const buckets = new Map<string, {
    suburb: string
    jobsCount: number
    revenueCents: number
    travelSum: number
    travelCount: number
    actualSum: number
    actualCount: number
    incompleteTimeCount: number
  }>()

  let unassignedSuburbJobsCount = 0

  for (const row of input.rows) {
    const rawSuburb = row.suburb?.trim()
    if (!rawSuburb) {
      unassignedSuburbJobsCount += 1
      continue
    }
    const key = rawSuburb.toLowerCase()
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        suburb: rawSuburb,
        jobsCount: 0,
        revenueCents: 0,
        travelSum: 0,
        travelCount: 0,
        actualSum: 0,
        actualCount: 0,
        incompleteTimeCount: 0,
      }
      buckets.set(key, bucket)
    }

    bucket.jobsCount += 1
    bucket.revenueCents += row.revenueExGstCents

    const travelMin = durationMinutes(row.commutingStartedAt, row.arrivedAt)
    if (travelMin != null) {
      bucket.travelSum += travelMin
      bucket.travelCount += 1
    }

    const actualMin = durationMinutes(row.startedAt, row.completedAt)
    if (actualMin != null) {
      bucket.actualSum += actualMin
      bucket.actualCount += 1
    } else {
      bucket.incompleteTimeCount += 1
    }
  }

  const suburbs: InsightsSuburbRow[] = Array.from(buckets.values())
    .map((b) => ({
      suburb: b.suburb,
      jobsCount: b.jobsCount,
      revenueCents: b.revenueCents,
      avgJobCents: b.jobsCount > 0 ? Math.round(b.revenueCents / b.jobsCount) : null,
      avgTravelMinutes: b.travelCount > 0 ? Math.round(b.travelSum / b.travelCount) : null,
      avgActualMinutes: b.actualCount > 0 ? Math.round(b.actualSum / b.actualCount) : null,
      incompleteTimeCount: b.incompleteTimeCount,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents || b.jobsCount - a.jobsCount)

  return insightsSuburbsSchema.parse({
    period: input.period,
    from: input.from,
    to: input.to,
    timezone: input.timezone,
    suburbs,
    unassignedSuburbJobsCount,
  })
}

/** Last completed local Monday–Sunday window for the Monday Morning Digest. */
export function computeDigestWeekWindow(todayYmd: string): { weekStart: string; weekEnd: string } {
  const todayUtc = Date.parse(`${todayYmd}T00:00:00Z`)
  const weekday = new Date(todayUtc).getUTCDay() // 0 Sun .. 6 Sat
  const daysSinceMonday = (weekday + 6) % 7
  const currentMonday = todayUtc - daysSinceMonday * DAY_MS
  const lastMonday = currentMonday - 7 * DAY_MS
  const lastSunday = currentMonday - DAY_MS
  return {
    weekStart: new Date(lastMonday).toISOString().slice(0, 10),
    weekEnd: new Date(lastSunday).toISOString().slice(0, 10),
  }
}

/** Builds up to 3 real priority actions (never invents placeholder tasks). */
export function buildDigestPriorities(input: {
  overdueCount: number
  overdueCents: number
  staleQuotesCount: number
  staleQuotesCents: number
  expiringLicencesCount: number
}): MondayDigestPriority[] {
  const items: MondayDigestPriority[] = []

  if (input.overdueCount > 0 && input.overdueCents > 0) {
    items.push({
      id: 'digest:overdue',
      kind: 'overdue_invoices',
      title: `${input.overdueCount} overdue ${input.overdueCount === 1 ? 'invoice' : 'invoices'} (${audFormatter.format(input.overdueCents / 100)} AUD)`,
      detail: 'Follow up open balances so cash lands this week.',
      actionLabel: 'Review overdue invoices',
      href: '/dashboard/payments',
    })
  }

  if (input.staleQuotesCount > 0) {
    items.push({
      id: 'digest:quotes',
      kind: 'stale_quotes',
      title: `${input.staleQuotesCount} sent ${input.staleQuotesCount === 1 ? 'quote' : 'quotes'} awaiting reply`,
      detail: input.staleQuotesCents > 0
        ? `${audFormatter.format(input.staleQuotesCents / 100)} AUD in open quotes sent over 48 hours ago.`
        : 'Sent over 48 hours ago with no customer decision yet.',
      actionLabel: 'Follow up quotes',
      href: '/dashboard/quotes',
    })
  }

  if (input.expiringLicencesCount > 0) {
    items.push({
      id: 'digest:licences',
      kind: 'expiring_licences',
      title: `${input.expiringLicencesCount} verified ${input.expiringLicencesCount === 1 ? 'licence' : 'licences'} expiring within 30 days`,
      detail: 'Upload renewed documents before crew assignments are blocked.',
      actionLabel: 'Check compliance',
      href: '/dashboard/compliance',
    })
  }

  return items.slice(0, 3)
}

async function fetchPeriodJobs(org: ResolvedOrg, period: InsightsQuery['period']): Promise<{
  from: string
  to: string
  rows: RawInsightJob[]
}> {
  const today = dayInTimezone(new Date(), org.timezone)
  const from = periodStartDay(period, today)
  const to = today
  const tz = sql`${org.timezone}::text`

  const jobRows = await db
    .select({
      id: jobs.id,
      jobTypeId: jobs.jobTypeId,
      jobTypeLabel: jobTypes.name,
      jobTypeText: jobs.jobType,
      suburb: jobs.suburb,
      quotedMinutes: jobs.quotedMinutes,
      commutingStartedAt: jobs.commutingStartedAt,
      arrivedAt: jobs.arrivedAt,
      startedAt: jobs.startedAt,
      completedAt: jobs.completedAt,
    })
    .from(jobs)
    .leftJoin(jobTypes, and(eq(jobTypes.orgId, jobs.orgId), eq(jobTypes.id, jobs.jobTypeId)))
    .where(and(
      eq(jobs.orgId, org.orgId),
      inArray(jobs.status, ['COMPLETED', 'INVOICED']),
      sql`((coalesce(${jobs.completedAt}, ${jobs.updatedAt}) at time zone ${tz})::date >= ${from}::date)`,
      sql`((coalesce(${jobs.completedAt}, ${jobs.updatedAt}) at time zone ${tz})::date <= ${to}::date)`,
    ))

  if (jobRows.length === 0) {
    return { from, to, rows: [] }
  }

  const jobIds = jobRows.map(j => j.id)

  const [invoiceTotals, expenseTotals] = await Promise.all([
    db
      .select({
        jobId: invoices.jobId,
        revenueExGstCents: sql<number>`coalesce(sum(${invoices.subtotalCents}), 0)::int`,
      })
      .from(invoices)
      .where(and(
        eq(invoices.orgId, org.orgId),
        eq(invoices.status, 'PAID'),
        inArray(invoices.jobId, jobIds),
      ))
      .groupBy(invoices.jobId),
    db
      .select({
        jobId: expenses.jobId,
        costExGstCents: sql<number>`coalesce(sum(${expenses.amountCents} - ${expenses.gstCents}), 0)::int`,
        expenseCount: sql<number>`count(*)::int`,
      })
      .from(expenses)
      .where(and(
        eq(expenses.orgId, org.orgId),
        isNull(expenses.deletedAt),
        inArray(expenses.jobId, jobIds),
      ))
      .groupBy(expenses.jobId),
  ])

  const revByJob = new Map(invoiceTotals.map(r => [r.jobId, Number(r.revenueExGstCents ?? 0)]))
  const costByJob = new Map(expenseTotals.map(r => [r.jobId, {
    cents: Math.max(0, Number(r.costExGstCents ?? 0)),
    count: Number(r.expenseCount ?? 0),
  }]))

  const rows: RawInsightJob[] = jobRows.map((j) => {
    const cost = costByJob.get(j.id)
    return {
      id: j.id,
      jobTypeId: j.jobTypeId,
      jobTypeName: j.jobTypeLabel ?? j.jobTypeText ?? null,
      suburb: j.suburb,
      quotedMinutes: j.quotedMinutes,
      commutingStartedAt: j.commutingStartedAt,
      arrivedAt: j.arrivedAt,
      startedAt: j.startedAt,
      completedAt: j.completedAt,
      revenueExGstCents: revByJob.get(j.id) ?? 0,
      recordedCostExGstCents: cost?.cents ?? 0,
      hasRecordedCost: (cost?.count ?? 0) > 0,
    }
  })

  return { from, to, rows }
}

export async function getInsightsProfitability(
  org: ResolvedOrg,
  query: InsightsQuery,
): Promise<InsightsProfitability> {
  const { from, to, rows } = await fetchPeriodJobs(org, query.period)
  return computeProfitability({ period: query.period, from, to, timezone: org.timezone, rows })
}

export async function getInsightsSuburbs(
  org: ResolvedOrg,
  query: InsightsQuery,
): Promise<InsightsSuburbs> {
  const { from, to, rows } = await fetchPeriodJobs(org, query.period)
  return computeSuburbs({ period: query.period, from, to, timezone: org.timezone, rows })
}

export async function getLatestMondayDigest(org: ResolvedOrg): Promise<MondayDigest> {
  const now = new Date()
  const today = dayInTimezone(now, org.timezone)
  const { weekStart, weekEnd } = computeDigestWeekWindow(today)
  const tz = sql`${org.timezone}::text`
  const staleCutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000)
  const expiryCutoff = new Date(now.getTime() + 30 * DAY_MS)
  const invDates = invoiceDates(org.orgId)

  const [[paidWeek], [jobsWeek], [overdue], [staleQuotes], [expiringDocs], bas] = await Promise.all([
    db
      .select({
        paidLastWeekCents: sql<number>`coalesce(sum(${invoices.subtotalCents}), 0)::int`,
      })
      .from(invoices)
      .where(and(
        eq(invoices.orgId, org.orgId),
        eq(invoices.status, 'PAID'),
        sql`((coalesce(${invoices.paidAt}, ${invoices.updatedAt}) at time zone ${tz})::date >= ${weekStart}::date)`,
        sql`((coalesce(${invoices.paidAt}, ${invoices.updatedAt}) at time zone ${tz})::date <= ${weekEnd}::date)`,
      )),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(jobs)
      .where(and(
        eq(jobs.orgId, org.orgId),
        inArray(jobs.status, ['COMPLETED', 'INVOICED']),
        sql`((coalesce(${jobs.completedAt}, ${jobs.updatedAt}) at time zone ${tz})::date >= ${weekStart}::date)`,
        sql`((coalesce(${jobs.completedAt}, ${jobs.updatedAt}) at time zone ${tz})::date <= ${weekEnd}::date)`,
      )),
    db
      .select({
        overdueCount: sql<number>`count(*)::int`,
        overdueCents: sql<number>`coalesce(sum(greatest(${invoices.totalCents} - ${invoices.paidCents}, 0)), 0)::int`,
      })
      .from(invoices)
      .where(and(
        eq(invoices.orgId, org.orgId),
        eq(invDates.status, 'OVERDUE'),
        sql`greatest(${invoices.totalCents} - ${invoices.paidCents}, 0) > 0`,
      )),
    db
      .select({
        count: sql<number>`count(*)::int`,
        totalCents: sql<number>`coalesce(sum(${quotes.totalCents}), 0)::int`,
      })
      .from(quotes)
      .where(and(
        eq(quotes.orgId, org.orgId),
        eq(quotes.status, 'sent'),
        lte(quotes.createdAt, staleCutoff),
      )),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(tradeDocuments)
      .innerJoin(profiles, and(
        eq(profiles.orgId, org.orgId),
        eq(profiles.accountId, tradeDocuments.tradieId),
        eq(profiles.status, 'active'),
        isNull(profiles.removedAt),
      ))
      .where(and(
        eq(tradeDocuments.status, 'VERIFIED'),
        isNotNull(tradeDocuments.expiresAt),
        gte(tradeDocuments.expiresAt, now),
        lt(tradeDocuments.expiresAt, expiryCutoff),
      )),
    basQuarterForOrg(org, now).catch(() => null),
  ])

  const overdueCount = Number(overdue?.overdueCount ?? 0)
  const overdueCents = Math.max(0, Number(overdue?.overdueCents ?? 0))
  const staleQuotesCount = Number(staleQuotes?.count ?? 0)
  const staleQuotesCents = Math.max(0, Number(staleQuotes?.totalCents ?? 0))
  const expiringLicencesCount = Number(expiringDocs?.count ?? 0)

  const priorities = buildDigestPriorities({
    overdueCount,
    overdueCents,
    staleQuotesCount,
    staleQuotesCents,
    expiringLicencesCount,
  })

  return mondayDigestSchema.parse({
    weekStart,
    weekEnd,
    timezone: org.timezone,
    generatedAt: now.toISOString(),
    summary: {
      paidLastWeekCents: Number(paidWeek?.paidLastWeekCents ?? 0),
      jobsCompletedLastWeek: Number(jobsWeek?.count ?? 0),
      estimatedBasSetAsideCents: bas ? bas.basGstToPayCents : null,
      overdueCents,
      overdueCount,
    },
    basNote: 'Estimated from paid invoices and active expenses in your business timezone. Guide only, not tax advice.',
    priorities,
  })
}
