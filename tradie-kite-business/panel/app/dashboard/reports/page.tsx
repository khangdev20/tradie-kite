'use client'

import { useState } from 'react'
import { cn } from '../../../lib/utils'
import { PanelPage } from '../../../components/panel-page'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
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
    return (
      <PanelPage title="Reports">
        <ForbiddenState message="Only the business owner can open reports." />
      </PanelPage>
    )
  }
  return <OwnerReports />
}

function OwnerReports() {
  const [period, setPeriod] = useState('quarter')
  const reports = useReports(period)
  const data = reports.error ? undefined : reports.data
  const empty = data && !data.revenueCents && !data.jobsCount && !data.repeatRate

  return (
    <PanelPage title="Reports">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            label="Report period"
            options={periods}
            value={period}
            onChange={setPeriod}
          />
          {data?.from && data.to && (
            <p role="status" className="text-sm font-medium text-foreground">
              {formatDate(data.from, 'UTC')} – {formatDate(data.to, 'UTC')}
            </p>
          )}
        </div>

        {reports.isLoading && <LoadingState label="Loading reports" rows={2} />}
        {reports.error && <ErrorState message={reports.error.message} onRetry={() => reports.refetch()} />}

        {data && (
          <>
            {empty ? (
              <EmptyState
                title="No revenue or completed jobs this period"
                message="Choose another period or check back after an invoice is paid or a job is completed."
              />
            ) : (
              <>
                <div className="space-y-2">
                  <SummaryMetrics label="Period totals in AUD" items={reportMetrics(data)} />
                  <p className="text-xs text-muted-foreground">
                    Revenue counts paid invoices in AUD, excluding GST.{' '}
                    {data.previous && `Compared with ${formatDate(data.previous.from, 'UTC')} – ${formatDate(data.previous.to, 'UTC')}.`}
                  </p>
                </div>

                <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                  <WeeklyRevenue weekly={data.weeklyRevenueCents} />
                  <RevenueByPerson people={data.byProfile} />
                </div>
              </>
            )}

            <BasEstimate bas={data.bas} />

            {data.exclusions.length > 0 && (
              <details className="text-sm">
                <summary className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                  How these figures are calculated
                </summary>
                <ul className="mt-2 list-disc space-y-1 ps-5 text-muted-foreground">
                  {data.exclusions.map(line => <li key={line}>{line}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </PanelPage>
  )
}

function WeeklyRevenue({ weekly }: { weekly: number[] }) {
  const interval = Math.max(1, Math.ceil(weekly.length / 8))
  const max = Math.max(0, ...weekly)
  const hasValues = weekly.some(value => value !== 0)

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle>
          <h2 className="text-base font-semibold tracking-tight">Revenue each week</h2>
        </CardTitle>
        <span className="text-xs text-muted-foreground">Ex GST</span>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasValues ? (
          <>
            <div
              role="img"
              aria-label={`Weekly revenue in AUD, excluding GST, across ${weekly.length} weeks. See weekly amounts below.`}
              className="flex h-40 items-end gap-1.5 pt-4"
            >
              {weekly.map((value, i) => {
                const pct = max > 0 ? Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100)) : 0
                const isLast = i === weekly.length - 1
                const showTick = i % interval === 0
                return (
                  <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className={cn(
                          'w-full rounded-t-sm transition-all',
                          isLast ? 'bg-primary' : 'bg-primary/30',
                        )}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="h-4 text-[11px] tabular-nums text-muted-foreground">
                      {showTick ? `W${i + 1}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
            <details className="text-sm">
              <summary className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                Weekly amounts
              </summary>
              <ol className="mt-2 divide-y border-t">
                {weekly.map((value, i) => (
                  <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
                    <span className="text-muted-foreground">Week {i + 1}</span>
                    <span className="font-medium tabular-nums text-foreground">{formatAUD(value)}</span>
                  </li>
                ))}
              </ol>
            </details>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {weekly.length ? 'No revenue recorded this period.' : 'Weekly figures are unavailable.'}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function RevenueByPerson({ people }: { people: ReportsSummary['byProfile'] }) {
  const max = people?.reduce((m, person) => Math.max(m, person.revenueCents), 0) ?? 0
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle>
          <h2 className="text-base font-semibold tracking-tight">By person</h2>
        </CardTitle>
        <CardDescription>Revenue by the person assigned to each job.</CardDescription>
      </CardHeader>
      <CardContent>
        {people?.length ? (
          <ul className="divide-y">
            {people.map((person, i) => (
              <li className="py-3 first:pt-0 last:pb-0" key={person.profileId ?? `none-${i}`}>
                <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                  <span className="min-w-0 break-words text-foreground">{person.name ?? 'No one assigned'}</span>
                  <span className="font-medium tabular-nums text-foreground">{formatAUD(person.revenueCents)}</span>
                </div>
                {max > 0 && (
                  <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${(person.revenueCents / max) * 100}%` }}
                    />
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {people ? 'No revenue to split yet.' : 'The breakdown by person is unavailable.'}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function BasEstimate({ bas }: { bas: ReportsSummary['bas'] }) {
  if (!bas) {
    return (
      <p className="text-sm text-muted-foreground">
        {bas === null ? 'Not registered for GST, so there is no BAS estimate.' : 'The BAS estimate is unavailable.'}
      </p>
    )
  }

  return (
    <Card>
      <CardContent className="grid gap-6 py-6 sm:grid-cols-2">
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">BAS estimate</h2>
          <p className="text-sm font-medium text-foreground">
            BAS quarter · {formatDate(bas.from, 'UTC')} – {formatDate(bas.to, 'UTC')}
          </p>
          <p className="max-w-prose text-xs text-muted-foreground">
            Based on paid invoices in AUD for the current quarter. This is a guide only, not tax advice. Monthly lodgers are not covered.
          </p>
        </div>
        <dl className="min-w-0 divide-y text-sm tabular-nums">
          <div className="flex flex-wrap justify-between gap-2 py-2 first:pt-0">
            <dt className="text-muted-foreground">Sales, inc GST</dt>
            <dd className="font-medium text-foreground">{formatAUD(bas.salesInclGstCents)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-2">
            <dt className="text-muted-foreground">GST collected</dt>
            <dd className="font-medium text-foreground">{formatAUD(bas.gstCollectedCents)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-2">
            <dt className="text-muted-foreground">GST on expenses</dt>
            <dd className="font-medium text-foreground">{formatAUD(bas.gstOnExpensesCents)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 pt-3 font-semibold text-foreground">
            <dt>{bas.basGstToPayCents < 0 ? 'GST refund so far' : 'GST to pay so far'}</dt>
            <dd>{formatAUD(Math.abs(bas.basGstToPayCents))}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  )
}
