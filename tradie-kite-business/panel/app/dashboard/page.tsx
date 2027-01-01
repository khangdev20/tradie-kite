'use client'

import Link from 'next/link'
import { ArrowRight, ChevronDown, ChevronRight, CreditCard, MessageSquare, Star } from 'lucide-react'
import { NewJobButton } from '../../components/new-job'
import { PanelPage } from '../../components/panel-page'
import { ErrorState, LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { SummaryMetrics } from '../../components/summary-metrics'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader } from '../../components/ui/card'
import { usePanelSession } from '../panel-session'
import { useOverview } from '../../lib/queries/facade'
import {
  overviewTiles, overviewToday, overviewTasks, overviewPayments, overviewWebsite,
  type OverviewJob, type OverviewTask,
} from '../../lib/adapters/wave23'
import { BUSINESS_TZ } from '../../lib/format'
import { editorHref } from './_links'

const TASK_ICON = {
  message: MessageSquare,
  card: CreditCard,
  star: Star,
}

const CHIP = {
  neutral: 'bg-secondary text-secondary-foreground',
  red: 'bg-destructive/10 text-destructive',
  amber: 'bg-amber-50 text-amber-900 border border-amber-200',
}

function Today({ jobs }: { jobs: OverviewJob[] }) {
  return (
    <section aria-labelledby="today-title" className="min-w-0">
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
          <h2 id="today-title" className="text-base font-semibold tracking-tight text-foreground">Today</h2>
          <Button variant="link" size="sm" asChild className="px-0">
            <Link href="/dashboard/schedule">View schedule</Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {jobs.length ? (
            <ul className="divide-y">
              {jobs.map(job => (
                <li key={job.id}>
                  <Link
                    href={job.href}
                    className="grid min-h-14 grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1.5 px-5 py-3 text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[5.25rem_1fr_auto_auto] sm:gap-x-3"
                  >
                    <span className="font-medium tabular-nums text-foreground">{job.time}</span>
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
        <CardHeader className="flex flex-row items-center justify-between border-b px-5 py-3.5">
          <h2 id="attention-title" className="text-base font-semibold tracking-tight text-foreground">Needs attention</h2>
        </CardHeader>
        <CardContent className="p-0">
          {tasks.length ? (
            <ul className="divide-y">
              {tasks.map(task => {
                const TaskIcon = TASK_ICON[task.icon]
                return (
                  <li key={task.id}>
                    <Link
                      href={task.href}
                      aria-label={`${task.action}: ${task.title}${task.detail ? ' · ' + task.detail : ''}`}
                      className="flex min-h-14 items-start gap-3 px-5 py-3.5 text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <span aria-hidden="true" className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-md ${CHIP[task.chip]}`}>
                        <TaskIcon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium text-foreground">{task.title}</span>
                        {task.detail && <span className="block break-words text-xs text-muted-foreground">{task.detail}</span>}
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-foreground underline underline-offset-4">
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

export default function OverviewPage() {
  const overview = useOverview()
  const session = usePanelSession()
  const timeZone = session.timezone ?? BUSINESS_TZ
  const core = overview.data?.core
  const native = overview.data?.native
  const data = core && session.role !== 'owner' ? { ...core, money: null } : core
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
  const date = new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const shortDate = new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }).format(now)

  return (
    <PanelPage
      title="Overview"
      description={
        <>
          <span className="max-[380px]:hidden">{date}</span>
          <span className="min-[380px]:hidden">{shortDate}</span>
        </>
      }
      actions={<NewJobButton />}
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

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.75fr)_minmax(320px,1fr)]">
            <Today jobs={overviewToday(data, timeZone)} />
            <Attention tasks={tasks} />
          </div>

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
                  <CardHeader className="border-b px-5 py-3.5">
                    <h3 id="payments-title" className="text-sm font-semibold text-foreground">Recent payments</h3>
                  </CardHeader>
                  <CardContent className="p-0">
                    <ul className="divide-y">
                      {overviewPayments(data).map(payment => (
                        <li key={payment.id}>
                          <Link
                            href={`/dashboard/payments?invoice=${encodeURIComponent(payment.id)}`}
                            className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
