/** Cash-basis totals to date, in the organisation's timezone. */
import { and, eq, gte, lt, sql } from 'drizzle-orm'
import type { ReportPeriod, TaxReportResponse } from '@tradiemate/contracts'
import { db } from '../config/db'
import { invoices } from '../db/schema/invoices'
import { organisations } from '../db/schema/teams'
import type { ResolvedOrg } from './internal-org.service'
import { dayInTimezone, resolveReportWindow, windowLastDay } from './internal-facade.service'
import { activeExpenseTotals } from './expense.service'

async function periodFigures(org: ResolvedOrg, period: ReportPeriod, now: Date) {
  const { fromDay, days } = resolveReportWindow(period, undefined, now, org.timezone)
  const start = sql`(${fromDay}::date::timestamp at time zone ${org.timezone}::text)`
  const end = sql`((${fromDay}::date + ${days}::int)::timestamp at time zone ${org.timezone}::text)`
  const [[paid], spent] = await Promise.all([
    db.select({
      count: sql<number>`count(*)`.mapWith(Number),
      total: sql<number>`coalesce(sum(${invoices.totalCents}), 0)`.mapWith(Number),
      gst: sql<number>`coalesce(sum(${invoices.gstCents}), 0)`.mapWith(Number),
    }).from(invoices).where(and(
      eq(invoices.orgId, org.orgId), eq(invoices.status, 'PAID'),
      gte(invoices.paidAt, start), lt(invoices.paidAt, end),
    )),
    activeExpenseTotals(org.orgId, fromDay, days),
  ])
  return {
    from: fromDay, to: windowLastDay(fromDay, days),
    empty: !paid?.count && !spent.count,
    totals: {
      incomeCents: paid?.total ?? 0,
      expensesCents: spent.total,
      gstCollectedCents: paid?.gst ?? 0,
      gstOnExpensesCents: spent.gst,
      gstBalanceCents: (paid?.gst ?? 0) - spent.gst,
    },
  }
}

/** The BAS is always the current quarter. No BAS is shown for a non-registered org. */
export async function basQuarterForOrg(
  org: ResolvedOrg,
  now: Date = new Date(),
  currentQuarter?: Awaited<ReturnType<typeof periodFigures>>,
): Promise<TaxReportResponse['bas']> {
  const [registration] = await db.select({ gstRegistered: organisations.gstRegistered })
    .from(organisations).where(eq(organisations.id, org.orgId)).limit(1)
  if (registration?.gstRegistered !== true) return null
  const { from, to, totals } = currentQuarter ?? await periodFigures(org, 'quarter', now)
  return {
    from, to,
    salesInclGstCents: totals.incomeCents,
    gstCollectedCents: totals.gstCollectedCents,
    gstOnExpensesCents: totals.gstOnExpensesCents,
    basGstToPayCents: totals.gstBalanceCents,
  }
}

export async function buildAppTaxReport(
  org: ResolvedOrg,
  period: ReportPeriod,
  now: Date = new Date(),
): Promise<TaxReportResponse> {
  const figures = await periodFigures(org, period, now)
  const bas = await basQuarterForOrg(org, now, period === 'quarter' ? figures : undefined)
  return {
    period,
    ...figures,
    bas,
    exclusions: [
      'GST is counted on a cash basis, from paid invoices',
      'Draft, unpaid and void invoices are excluded',
      'Deleted expenses are excluded',
      ...(figures.totals.expensesCents ? [] : ['No expenses are recorded in this period']),
    ],
  }
}

export { dayInTimezone }
