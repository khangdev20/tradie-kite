'use client'

import { useState } from 'react'
import { BarChart, DashboardPage, LeaderRow, cn, focusRing } from '@tradiemate/ui'
import { CardHeading, Group } from '../../../components/ui/card'
import { Segmented } from '../../../components/ui/radio-group'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { EmptyState, ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { useReports } from '../../../lib/queries/facade'
import type { ReportsSummary } from '../../../lib/api/facade'
import { reportMetrics } from '../../../lib/adapters/wave23'
import { formatAUD, formatDate } from '../../../lib/format'
import { usePanelSession } from '../../panel-session'

const periods = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'Financial year' },
]

export default function ReportsPage() {
  if (usePanelSession().role !== 'owner') {
    return <ForbiddenState message="Only the business owner can open reports." />
  }
  return <OwnerReports />
}

function OwnerReports() {
  const [period, setPeriod] = useState('quarter')
  const reports = useReports(period)
  const data = reports.error ? undefined : reports.data
  const empty = data && !data.revenueCents && !data.jobsCount && !data.repeatRate

  return (
    <DashboardPage currentHref="/dashboard/reports" title="Reports">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Segmented className="mb-0! max-w-full flex-wrap! [&_button]:min-h-11! max-sm:w-full max-sm:[&_button]:flex-auto! max-sm:[&_button]:px-2!"
            label="Report period" options={periods} value={period} onChange={setPeriod} />
          {data?.from && data.to && (
            <p role="status" className="text-sm font-medium">
              {formatDate(data.from, 'UTC')} – {formatDate(data.to, 'UTC')}
            </p>
          )}
        </div>
        {reports.isLoading && <LoadingState label="Loading reports" rows={2} />}
        {reports.error && <ErrorState message={reports.error.message} onRetry={() => reports.refetch()} />}
        {data && (
          <>
            {empty
              ? <EmptyState title="No revenue or completed jobs this period" message="Choose another period or check back after an invoice is paid or a job is completed." />
              : (
                <>
                  <div>
                    <SummaryMetrics label="Period totals in AUD" items={reportMetrics(data)} />
                    <p className="mt-2 text-[13px] text-tm-os-muted">
                      Revenue counts paid invoices in AUD, excluding GST. {data.previous &&
                        `Compared with ${formatDate(data.previous.from, 'UTC')} – ${formatDate(data.previous.to, 'UTC')}.`}
                    </p>
                  </div>
                  <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                    <WeeklyRevenue weekly={data.weeklyRevenueCents} />
                    <RevenueByPerson people={data.byProfile} />
                  </div>
                </>
              )}
            <BasEstimate bas={data.bas} />
            {data.exclusions.length > 0 && (
              <details className="text-[13px]">
                <summary className={cn('min-h-11 w-fit cursor-pointer rounded-sm py-3 font-medium text-tm-cta', focusRing)}>
                  How these figures are calculated
                </summary>
                <ul className="list-disc space-y-1 ps-5 text-tm-os-muted">
                  {data.exclusions.map(line => <li key={line}>{line}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </DashboardPage>
  )
}

function WeeklyRevenue({ weekly }: { weekly: number[] }) {
  // Label up to eight ticks so a full financial year fits the same chart as a month.
  const interval = Math.ceil(weekly.length / 8)
  return (
    <Group className="min-w-0 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardHeading>Revenue each week</CardHeading>
        <p className="text-[13px] text-tm-os-muted">Ex GST</p>
      </div>
      {weekly.some(value => value !== 0) ? (
        <>
          <BarChart className="mt-4" unit="dollars" highlightLast
            bars={weekly.map((value, i) => ({ value: value / 100, label: i % interval === 0 ? `W${i + 1}` : '' }))}
            ariaLabel={`Weekly revenue in AUD, excluding GST, across ${weekly.length} weeks. See weekly amounts below.`} />
          <details className="text-[13px]">
            <summary className={cn('min-h-11 w-fit cursor-pointer rounded-sm py-3 font-medium text-tm-cta', focusRing)}>Weekly amounts</summary>
            <ol className="divide-y divide-tm-os-row-line">
              {weekly.map((value, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                  <span>Week {i + 1}</span><span className="font-medium tabular-nums">{formatAUD(value)}</span>
                </li>
              ))}
            </ol>
          </details>
        </>
      ) : <p className="mt-2 text-[13px] text-tm-os-muted">{weekly.length ? 'No revenue recorded this period.' : 'Weekly figures are unavailable.'}</p>}
    </Group>
  )
}

function RevenueByPerson({ people }: { people: ReportsSummary['byProfile'] }) {
  const max = people?.reduce((m, person) => Math.max(m, person.revenueCents), 0) ?? 0
  return (
    <Group className="min-w-0 px-4 py-3">
      <CardHeading lead="Revenue by the person assigned to each job.">By person</CardHeading>
      {people?.length ? (
        <ul className="mt-2 divide-y divide-tm-os-row-line">
          {people.map((person, i) => (
            <li className="py-2.5" key={person.profileId ?? `none-${i}`}>
              <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                <span className="min-w-0 wrap-anywhere">{person.name ?? 'No one assigned'}</span>
                <span className="font-medium tabular-nums">{formatAUD(person.revenueCents)}</span>
              </div>
              {max > 0 && (
                <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-[3px] bg-tm-os-photo">
                  <span className="block h-full rounded-[3px] bg-tm-cta" style={{ width: `${(person.revenueCents / max) * 100}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[13px] text-tm-os-muted">{people ? 'No revenue to split yet.' : 'The breakdown by person is unavailable.'}</p>}
    </Group>
  )
}

function BasEstimate({ bas }: { bas: ReportsSummary['bas'] }) {
  if (!bas) {
    return (
      <p className="text-[13px] text-tm-os-muted">
        {bas === null ? 'Not registered for GST, so there is no BAS estimate.' : 'The BAS estimate is unavailable.'}
      </p>
    )
  }

  // The current BAS quarter stays independent of the report period (ADR-0042 B2).
  return (
    <Group className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:gap-6">
      <div>
        <CardHeading>BAS estimate</CardHeading>
        <p className="mt-1 text-sm font-medium">BAS quarter · {formatDate(bas.from, 'UTC')} – {formatDate(bas.to, 'UTC')}</p>
        <p className="mt-2 max-w-prose text-[13px] text-tm-os-muted">
          Based on paid invoices in AUD for the current quarter. This is a guide only, not tax advice. Monthly lodgers are not covered.
        </p>
      </div>
      <div className="min-w-0 wrap-anywhere">
        <LeaderRow label="Sales, inc GST" value={formatAUD(bas.salesInclGstCents)} />
        <LeaderRow label="GST collected" value={formatAUD(bas.gstCollectedCents)} />
        <LeaderRow label="GST on expenses" value={formatAUD(bas.gstOnExpensesCents)} />
        <LeaderRow strong className="mt-1 border-t border-tm-os-line"
          label={bas.basGstToPayCents < 0 ? 'GST refund so far' : 'GST to pay so far'}
          value={formatAUD(Math.abs(bas.basGstToPayCents))} />
      </div>
    </Group>
  )
}
