'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AlertTriangle, ArrowRight, CalendarClock, MapPin, TrendingUp } from 'lucide-react'
import { PanelPage } from '../../../components/panel-page'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { Alert, AlertDescription } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../../../components/ui/table'
import { useInsightsProfitability, useInsightsSuburbs, useLatestDigest } from '../../../lib/queries/facade'
import type { InsightsPeriod } from '../../../lib/api/facade'
import { formatAUD, formatDate } from '../../../lib/format'
import { usePanelSession } from '../../panel-session'

const PERIOD_OPTIONS: Array<{ value: InsightsPeriod; label: string }> = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'Financial year' },
]

function formatDuration(minutes: number | null): string {
  if (minutes == null) return 'Not recorded'
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export default function InsightsMoneyPage() {
  if (usePanelSession().role !== 'owner') {
    return (
      <PanelPage title="Insights & Monday Digest">
        <ForbiddenState message="Only the business owner can view profitability insights and the Monday digest." />
      </PanelPage>
    )
  }
  return <OwnerInsights />
}

function OwnerInsights() {
  const [period, setPeriod] = useState<InsightsPeriod>('quarter')
  const profitability = useInsightsProfitability(period)
  const suburbs = useInsightsSuburbs(period)
  const digest = useLatestDigest()

  const prof = profitability.error ? undefined : profitability.data
  const sub = suburbs.error ? undefined : suburbs.data
  const dig = digest.error ? undefined : digest.data

  const hasIncomplete = prof != null
    && (prof.summary.incompleteCostCount > 0 || prof.summary.incompleteTimeCount > 0)

  return (
    <PanelPage
      title="Insights & Monday Digest"
      description="Job profitability by service, top suburbs by revenue and travel time, and your Monday briefing."
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            label="Insights period"
            options={PERIOD_OPTIONS}
            value={period}
            onChange={(next) => setPeriod(next as InsightsPeriod)}
          />
          <Button variant="outline" asChild>
            <Link href="/dashboard/digest">
              <CalendarClock className="size-4" aria-hidden="true" />
              Monday Digest
            </Link>
          </Button>
        </div>
      }
    >
      {profitability.isLoading && <LoadingState label="Loading profitability insights" rows={3} />}
      {profitability.error && (
        <ErrorState message={profitability.error.message} onRetry={() => profitability.refetch()} />
      )}

      {prof && (
        <>
          <div className="space-y-2">
            <SummaryMetrics
              label="Profitability summary in AUD, excluding GST"
              items={[
                {
                  label: 'Revenue (ex GST)',
                  value: formatAUD(prof.summary.revenueCents),
                  note: `${prof.summary.jobsCount} ${prof.summary.jobsCount === 1 ? 'job' : 'jobs'}`,
                  noteTone: 'neutral',
                },
                {
                  label: 'Recorded job costs (ex GST)',
                  value: formatAUD(prof.summary.recordedCostCents),
                  note: prof.summary.incompleteCostCount > 0
                    ? `${prof.summary.incompleteCostCount} missing cost`
                    : 'All jobs costed',
                  noteTone: prof.summary.incompleteCostCount > 0 ? 'warning' : 'positive',
                  warn: prof.summary.incompleteCostCount > 0,
                },
                {
                  label: 'Gross margin (ex GST)',
                  value: prof.summary.grossMarginPct != null ? `${prof.summary.grossMarginPct}%` : '—',
                  note: formatAUD(prof.summary.grossMarginCents),
                  noteTone: prof.summary.grossMarginCents >= 0 ? 'positive' : 'danger',
                },
                {
                  label: 'Time records',
                  value: `${prof.summary.jobsWithTimeCount}/${prof.summary.jobsCount}`,
                  note: prof.summary.incompleteTimeCount > 0
                    ? `${prof.summary.incompleteTimeCount} incomplete`
                    : 'Complete',
                  noteTone: prof.summary.incompleteTimeCount > 0 ? 'warning' : 'positive',
                },
              ]}
            />
            <p className="text-xs text-muted-foreground">
              {formatDate(prof.from, 'UTC')} – {formatDate(prof.to, 'UTC')} · {prof.timezone} · Figures in AUD, excluding GST.
            </p>
          </div>

          {hasIncomplete && (
            <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription className="text-warning-container-foreground">
                <strong className="font-semibold">Incomplete cost/time data:</strong>{' '}
                {prof.summary.incompleteCostCount > 0 && `${prof.summary.incompleteCostCount} completed ${prof.summary.incompleteCostCount === 1 ? 'job has' : 'jobs have'} no linked expenses. `}
                {prof.summary.incompleteTimeCount > 0 && `${prof.summary.incompleteTimeCount} ${prof.summary.incompleteTimeCount === 1 ? 'job is' : 'jobs are'} missing start or completion timestamps. `}
                Margins below reflect only recorded costs and are flagged per service.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid min-w-0 gap-6 xl:grid-cols-12">
            <section aria-labelledby="profitability-title" className="min-w-0 xl:col-span-8">
              <Card className="gap-0 overflow-hidden py-0">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
                  <div className="space-y-0.5">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold">
                      <TrendingUp className="size-4 text-primary" aria-hidden="true" />
                      <h2 id="profitability-title">Job Profitability by Service</h2>
                    </CardTitle>
                    <CardDescription>Paid revenue vs. job-linked expenses (AUD, ex GST).</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {prof.byJobType.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        title="No completed jobs in this period"
                        message="Profitability by service appears once jobs are completed and invoiced."
                      />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableCaption className="sr-only">Job profitability grouped by service type</TableCaption>
                        <TableHeader>
                          <TableRow>
                            <TableHead scope="col">Service</TableHead>
                            <TableHead scope="col" className="text-right">Jobs</TableHead>
                            <TableHead scope="col" className="text-right">Revenue</TableHead>
                            <TableHead scope="col" className="text-right">Margin</TableHead>
                            <TableHead scope="col" className="text-right">Quoted / Actual</TableHead>
                            <TableHead scope="col">Data quality</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {prof.byJobType.map((row) => {
                            const rowIncomplete = row.incompleteCostCount > 0 || row.incompleteTimeCount > 0
                            return (
                              <TableRow key={row.jobTypeId ?? row.name}>
                                <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                                <TableCell className="text-right tabular-nums">{row.jobsCount}</TableCell>
                                <TableCell className="text-right font-medium tabular-nums">
                                  {formatAUD(row.revenueCents)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {row.grossMarginPct != null ? `${row.grossMarginPct}%` : '—'}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                                  {formatDuration(row.avgQuotedMinutes)} / {formatDuration(row.avgActualMinutes)}
                                </TableCell>
                                <TableCell>
                                  {rowIncomplete ? (
                                    <StatusBadge tone="warning">Incomplete cost/time data</StatusBadge>
                                  ) : (
                                    <StatusBadge tone="positive">Complete</StatusBadge>
                                  )}
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            <section aria-labelledby="digest-preview-title" className="min-w-0 xl:col-span-4">
              <Card className="gap-0 overflow-hidden py-0">
                <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-5 py-4">
                  <div className="space-y-0.5">
                    <h2 id="digest-preview-title" className="text-base font-semibold text-foreground">
                      Monday Digest
                    </h2>
                    {dig && (
                      <p className="text-xs text-muted-foreground">
                        Last week · {formatDate(dig.weekStart, 'UTC')} – {formatDate(dig.weekEnd, 'UTC')}
                      </p>
                    )}
                  </div>
                  <Button variant="link" size="sm" asChild className="px-0">
                    <Link href="/dashboard/digest">
                      Open
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4 px-5 py-4">
                  {digest.isLoading && <LoadingState label="Loading Monday digest" rows={2} />}
                  {digest.error && (
                    <ErrorState message={digest.error.message} onRetry={() => digest.refetch()} />
                  )}
                  {dig && (
                    <>
                      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-container p-3.5 text-sm">
                        <div>
                          <dt className="text-xs text-muted-foreground">Paid last week</dt>
                          <dd className="mt-0.5 font-bold tabular-nums text-foreground">
                            {formatAUD(dig.summary.paidLastWeekCents)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Overdue</dt>
                          <dd className="mt-0.5 font-bold tabular-nums text-foreground">
                            {formatAUD(dig.summary.overdueCents)}
                          </dd>
                        </div>
                      </dl>

                      {dig.priorities.length > 0 ? (
                        <ol className="divide-y divide-border">
                          {dig.priorities.map((item, idx) => (
                            <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                              <span
                                aria-hidden="true"
                                className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums"
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-medium text-foreground">{item.title}</p>
                                <p className="text-xs text-muted-foreground">{item.detail}</p>
                                <Link
                                  href={item.href}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                                >
                                  {item.actionLabel}
                                  <ArrowRight className="size-3" aria-hidden="true" />
                                </Link>
                              </div>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Nothing urgent flagged for Monday — all caught up.
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">{dig.basNote}</p>
                    </>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        </>
      )}

      <section aria-labelledby="suburbs-title" className="min-w-0">
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
            <div className="space-y-0.5">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <MapPin className="size-4 text-primary" aria-hidden="true" />
                <h2 id="suburbs-title">Top Suburbs</h2>
              </CardTitle>
              <CardDescription>
                Completed jobs, revenue (AUD, ex GST), average job value, and recorded commute time by suburb.
              </CardDescription>
            </div>
            {sub && sub.unassignedSuburbJobsCount > 0 && (
              <StatusBadge tone="neutral">
                {sub.unassignedSuburbJobsCount} {sub.unassignedSuburbJobsCount === 1 ? 'job' : 'jobs'} without suburb
              </StatusBadge>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {suburbs.isLoading && <div className="p-5"><LoadingState label="Loading suburb insights" rows={3} /></div>}
            {suburbs.error && (
              <div className="p-5">
                <ErrorState message={suburbs.error.message} onRetry={() => suburbs.refetch()} />
              </div>
            )}
            {sub && (
              sub.suburbs.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No suburb breakdown yet"
                    message="Suburb revenue and drive times appear once jobs with suburbs are completed."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableCaption className="sr-only">Revenue and average travel time by suburb</TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Suburb</TableHead>
                        <TableHead scope="col" className="text-right">Jobs</TableHead>
                        <TableHead scope="col" className="text-right">Revenue (ex GST)</TableHead>
                        <TableHead scope="col" className="text-right">Avg. job</TableHead>
                        <TableHead scope="col" className="text-right">Avg. drive</TableHead>
                        <TableHead scope="col" className="text-right">Avg. on-site</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sub.suburbs.map((row) => (
                        <TableRow key={row.suburb}>
                          <TableCell className="font-medium text-foreground">{row.suburb}</TableCell>
                          <TableCell className="text-right tabular-nums">{row.jobsCount}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatAUD(row.revenueCents)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.avgJobCents != null ? formatAUD(row.avgJobCents) : '—'}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                            {formatDuration(row.avgTravelMinutes)}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                            {formatDuration(row.avgActualMinutes)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )
            )}
          </CardContent>
        </Card>
      </section>
    </PanelPage>
  )
}
