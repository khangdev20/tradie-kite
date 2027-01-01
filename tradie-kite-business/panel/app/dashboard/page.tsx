'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, CreditCard, MessageSquare, Star } from 'lucide-react'
import { NewJobButton } from '../../components/new-job'
import { PanelPage } from '../../components/panel-page'
import { SegmentedControl } from '../../components/segmented-control'
import { ErrorState, LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { SummaryMetrics } from '../../components/summary-metrics'
import { WeeklyRevenueChart } from '../../components/weekly-revenue-chart'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader } from '../../components/ui/card'
import { usePanelSession } from '../panel-session'
import { useOverview, useReports } from '../../lib/queries/facade'
import {
  overviewTiles, overviewToday, overviewTasks, overviewPayments, overviewWebsite, reportMetrics,
  type OverviewJob, type OverviewTask,
} from '../../lib/adapters/wave23'
import { BUSINESS_TZ, formatDate } from '../../lib/format'
import { editorHref } from './_links'

const TASK_ICON = {
  message: MessageSquare,
  card: CreditCard,
  star: Star,
}

const CHIP = {
  neutral: 'border border-border bg-surface-container text-muted-foreground',
  red: 'border border-destructive/20 bg-destructive-container text-destructive-container-foreground',
  amber: 'border border-warning/20 bg-warning-container text-warning-container-foreground',
}

const PERIOD_OPTIONS = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'Financial year' },
]

function Today({ jobs }: { jobs: OverviewJob[] }) {
  return (
    <section aria-labelledby="today-title" className="min-w-0">
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <h2 id="today-title" className="text-base font-semibold tracking-tight text-foreground">
              Today&apos;s schedule
            </h2>
            <span className="inline-flex items-center rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
            </span>
          </div>
          <Button variant="link" size="sm" asChild className="px-0">
            <Link href="/dashboard/schedule">
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {jobs.length ? (
            <ul className="divide-y divide-border">
              {jobs.map(job => (
                <li key={job.id}>
                  <Link
                    href={job.href}
                    className="grid min-h-14 grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1.5 px-5 py-3 text-sm transition-colors duration-150 outline-none hover:bg-surface-container/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[5.25rem_1fr_auto_auto]"
                  >
                    <span className="font-semibold tabular-nums text-foreground">{job.time}</span>
                    <span className="col-span-full row-start-2 min-w-0 sm:col-span-1 sm:row-auto">
                      <span className="block break-words font-medium text-foreground">{job.work}</span>
                      <span className="block break-words text-xs text-muted-foreground">
                        {job.suburb && `${job.suburb} · `}{job.person}
                      </span>
                    </span>
                    <StatusBadge tone={job.tone}>{job.status}</StatusBadge>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted-foreground">No jobs scheduled today.</p>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function Attention({ tasks }: { tasks: OverviewTask[] }) {
  return (
    <section id="attention" tabIndex={-1} aria-labelledby="attention-title" className="min-w-0 outline-none">
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h2 id="attention-title" className="text-base font-semibold tracking-tight text-foreground">
            Needs attention
          </h2>
          {tasks.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-container px-2.5 py-0.5 text-xs font-medium text-warning-container-foreground tabular-nums">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
              {tasks.length} {tasks.length === 1 ? 'item' : 'items'}
            </span>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length ? (
            <ul className="divide-y divide-border">
              {tasks.map(task => {
                const TaskIcon = TASK_ICON[task.icon]
                return (
                  <li key={task.id}>
                    <Link
                      href={task.href}
                      aria-label={`${task.action}: ${task.title}${task.detail ? ' · ' + task.detail : ''}`}
                      className="flex min-h-14 items-start gap-3 px-5 py-3.5 text-sm transition-colors duration-150 outline-none hover:bg-surface-container/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <span aria-hidden="true" className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${CHIP[task.chip]}`}>
                        <TaskIcon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium text-foreground">{task.title}</span>
                        {task.detail && <span className="block break-words text-xs text-muted-foreground">{task.detail}</span>}
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary">
                          {task.action}
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-5 py-6 text-sm text-muted-foreground">No follow-ups pending.</p>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function OwnerAnalytics({
  period,
  tasks,
}: {
  period: string
  tasks: OverviewTask[]
}) {
  const reports = useReports(period)
  const reportData = reports.error ? undefined : reports.data

  return (
    <div className="flex flex-col gap-6">
      {reportData && (
        <div className="order-2 space-y-2 xl:order-1">
          <SummaryMetrics label="Period KPI summary" items={reportMetrics(reportData)} />
          {reportData.from && reportData.to && (
            <p className="text-xs text-muted-foreground">
              Paid invoices in AUD, excluding GST · {formatDate(reportData.from, 'UTC')} – {formatDate(reportData.to, 'UTC')}.
            </p>
          )}
        </div>
      )}

      {reports.error && (
        <div className="order-2 xl:order-1">
          <ErrorState
            message={`Couldn’t load period revenue summary: ${reports.error.message}`}
            onRetry={() => reports.refetch()}
          />
        </div>
      )}

      <div className="order-1 grid items-start gap-6 xl:order-2 xl:grid-cols-12">
        {reportData && (
          <div className="order-2 min-w-0 xl:order-1 xl:col-span-8">
            <WeeklyRevenueChart weekly={reportData.weeklyRevenueCents} />
          </div>
        )}
        <div className={reportData ? 'order-1 min-w-0 xl:order-2 xl:col-span-4' : 'min-w-0 xl:col-span-12'}>
          <Attention tasks={tasks} />
        </div>
      </div>
    </div>
  )
}

export default function OverviewPage() {
  const overview = useOverview()
  const session = usePanelSession()
  const [period, setPeriod] = useState('quarter')
  const isOwner = session.role === 'owner'
  const timeZone = session.timezone ?? BUSINESS_TZ
  const core = overview.data?.core
  const native = overview.data?.native
  const data = core && !isOwner ? { ...core, money: null } : core
  const enquiryTask: OverviewTask[] = native && native.enquiriesNew > 0
    ? [{
        id: 'enquiries:new',
        title: `${native.enquiriesNew} new ${native.enquiriesNew === 1 ? 'enquiry' : 'enquiries'}`,
        detail: native.enquiriesThisMonth != null
          ? `${native.enquiriesThisMonth} received this month`
          : null,
        href: '/dashboard/enquiries',
        action: 'View enquiries',
        icon: 'message',
        chip: 'amber',
      }]
    : []
  const tasks = data ? [...enquiryTask, ...overviewTasks(data)] : []
  const showWebsite = session.websiteAddonEnabled === true && native?.websiteEnabled === true && Boolean(native?.sitesLive)
  const website = showWebsite && native ? overviewWebsite(native, timeZone) : null
  const now = new Date()
  const date = new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)
  const shortDate = new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(now)

  return (
    <PanelPage
      title="Overview"
      description={
        <>
          <span className="max-[380px]:hidden">{date} · {timeZone}</span>
          <span className="min-[380px]:hidden">{shortDate}</span>
        </>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2.5">
          {isOwner && (
            <SegmentedControl
              label="Overview period"
              options={PERIOD_OPTIONS}
              value={period}
              onChange={setPeriod}
            />
          )}
          <NewJobButton />
        </div>
      }
    >
      {overview.isLoading && <LoadingState label="Loading overview" />}
      {overview.error && <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />}

      {data && (
        <>
          {tasks.length > 0 && (
            <div className="xl:hidden">
              <Button variant="link" size="sm" asChild className="px-0">
                <a href="#attention">
                  Needs attention
                  <ChevronDown className="size-4" aria-hidden="true" />
                </a>
              </Button>
            </div>
          )}

          {isOwner ? (
            <div className="flex flex-col gap-6">
              <div className="order-2 xl:order-1">
                <OwnerAnalytics period={period} tasks={tasks} />
              </div>
              <div className="order-1 xl:order-2">
                <Today jobs={overviewToday(data, timeZone)} />
              </div>
            </div>
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.75fr)_minmax(320px,1fr)]">
              <Today jobs={overviewToday(data, timeZone)} />
              <Attention tasks={tasks} />
            </div>
          )}

          {data.money && (
            <section className="space-y-4" aria-labelledby="money-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="money-title" className="text-base font-semibold tracking-tight text-foreground">
                  Money <span className="text-sm font-normal text-muted-foreground">(AUD)</span>
                </h2>
                <Button variant="link" size="sm" asChild className="px-0">
                  <Link href="/dashboard/payments">All payments</Link>
                </Button>
              </div>
              <SummaryMetrics
                label="Money summary"
                items={overviewTiles(data).map(({ label, value, sub, subTone }) => ({
                  label, value, note: sub, noteTone: subTone,
                }))}
              />
              {data.recentPayments.length > 0 && (
                <Card className="gap-0 overflow-hidden py-0" aria-labelledby="payments-title">
                  <CardHeader className="border-b border-border px-5 py-3.5">
                    <h3 id="payments-title" className="text-sm font-semibold text-foreground">Recent payments</h3>
                  </CardHeader>
                  <CardContent className="p-0">
                    <ul className="divide-y divide-border">
                      {overviewPayments(data).map(payment => (
                        <li key={payment.id}>
                          <Link
                            href={`/dashboard/payments?invoice=${encodeURIComponent(payment.id)}`}
                            className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-sm transition-colors duration-150 outline-none hover:bg-surface-container/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <span className="min-w-0 font-medium text-foreground">
                              {payment.name}
                              {payment.meta && (
                                <span className="block text-xs font-normal text-muted-foreground">{payment.meta}</span>
                              )}
                            </span>
                            <span className="text-right font-medium tabular-nums text-foreground">
                              {payment.amount}
                              <span className="block text-xs font-normal text-muted-foreground">{payment.when}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </section>
          )}

          {website && website.length > 0 && (
            <section className="space-y-4" aria-labelledby="website-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="website-title" className="text-base font-semibold tracking-tight text-foreground">Your website</h2>
                <div className="flex gap-4">
                  <Button variant="link" size="sm" asChild className="px-0">
                    <Link href={editorHref}>Edit site</Link>
                  </Button>
                  <Button variant="link" size="sm" asChild className="px-0">
                    <Link href="/dashboard/traffic">Traffic</Link>
                  </Button>
                </div>
              </div>
              <SummaryMetrics label="Website activity" items={website} />
            </section>
          )}
        </>
      )}
    </PanelPage>
  )
}
