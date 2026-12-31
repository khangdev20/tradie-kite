'use client'

import { DashboardPage, Icon } from '@tradiemate/ui'
import { ButtonLink, TextLink } from '../../components/ui/button'
import { Group, CardHeader } from '../../components/ui/card'
import { Tag } from '../../components/ui/badge'
import { NewJobButton } from '../../components/new-job'
import { SummaryMetrics } from '../../components/summary-metrics'
import { usePanelSession } from '../panel-session'
import { useOverview } from '../../lib/queries/facade'
import {
  overviewTiles, overviewToday, overviewTasks, overviewPayments, overviewWebsite,
  type OverviewJob, type OverviewTask,
} from '../../lib/adapters/wave23'
import { ErrorState, LoadingState } from '../../components/states'
import { BUSINESS_TZ } from '../../lib/format'
import { editorHref } from './_links'

const CHIP = {
  neutral: 'bg-tm-os-row-line text-tm-os-tag-neutral-text',
  red: 'bg-tm-danger-tint text-tm-danger-text',
  amber: 'bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text',
}
const header = 'flex min-h-14 flex-wrap items-center justify-between gap-x-3 border-b border-tm-os-row-line px-4 py-1.5'
const heading = 'font-semibold tracking-tight'
const rows = 'divide-y divide-tm-os-row-line'
const row = 'px-4 py-3 text-[14px] leading-5 wrap-anywhere hover:bg-tm-fill-soft'
const note = 'text-[13px] text-tm-os-muted'
const empty = 'px-4 py-5 text-[14px] text-tm-os-muted'

function Today({ jobs }: { jobs: OverviewJob[] }) {
  return (
    <Group aria-labelledby="today-title">
      <CardHeader className={header}>
        <h2 id="today-title" className={heading}>Today</h2>
        <TextLink href="/dashboard/schedule">View schedule</TextLink>
      </CardHeader>
      {jobs.length ? (
        <ul className={rows}>
          {jobs.map(job => (
            <li key={job.id}>
              <ButtonLink href={job.href} unstyled className={`${row} grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1.5 sm:grid-cols-[5rem_1fr_auto_auto] sm:gap-x-3`}>
                <span className="font-medium tabular-nums">{job.time}</span>
                <span className="col-span-full row-start-2 min-w-0 sm:col-span-1 sm:row-auto">
                  <span className="block font-medium">{job.work}</span>
                  <span className={note}>{job.suburb && `${job.suburb} · `}{job.person}</span>
                </span>
                <Tag tone={job.tone}>{job.status}</Tag>
                <Icon name="chevronRight" size={16} className="text-tm-os-muted" />
              </ButtonLink>
            </li>
          ))}
        </ul>
      ) : <p className={empty}>No jobs scheduled today.</p>}
    </Group>
  )
}

function Attention({ tasks }: { tasks: OverviewTask[] }) {
  return (
    <Group id="attention" tabIndex={-1} aria-labelledby="attention-title">
      <CardHeader className={header}>
        <h2 id="attention-title" className={heading}>Needs attention</h2>
      </CardHeader>
      {tasks.length ? (
        <ul className={rows}>
          {tasks.map(task => (
            <li key={task.id}>
              <ButtonLink href={task.href} unstyled aria-label={`${task.action}: ${task.title}${task.detail ? ' · ' + task.detail : ''}`}
                className={`${row} flex items-start gap-3`}>
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-lg ${CHIP[task.chip]}`}>
                  <Icon name={task.icon} size={17} />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{task.title}</span>
                  {task.detail && <span className={`block ${note}`}>{task.detail}</span>}
                  <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-tm-cta">
                    {task.action}<Icon name="arrowRight" size={14} />
                  </span>
                </span>
              </ButtonLink>
            </li>
          ))}
        </ul>
      ) : <p className={empty}>No follow-ups pending.</p>}
    </Group>
  )
}

export default function OverviewPage() {
  const overview = useOverview()
  const session = usePanelSession()
  const timeZone = session.timezone ?? BUSINESS_TZ
  const core = overview.data?.core
  const native = overview.data?.native
  // Also guard the view while a previously cached profile is being replaced.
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
    <DashboardPage title="Overview" actions={<NewJobButton />}>
      {overview.isLoading && <LoadingState label="Loading overview" />}
      {overview.error && <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />}
      {data && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2 text-[14px] text-tm-os-muted">
            <p><span className="max-[380px]:hidden">{date}</span><span className="min-[380px]:hidden">{shortDate}</span></p>
            {tasks.length > 0 && (
              <a className="inline-flex min-h-11 items-center gap-1 font-medium text-tm-cta hover:underline xl:hidden" href="#attention">
                Needs attention <Icon name="chevronDown" size={16} />
              </a>
            )}
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(320px,1fr)]">
            <Today jobs={overviewToday(data, timeZone)} />
            <Attention tasks={tasks} />
          </div>
          {data.money && (
            <section className="mt-4" aria-labelledby="money-title">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                <h2 id="money-title" className={heading}>Money <span className={`${note} font-normal`}>(AUD)</span></h2>
                <TextLink href="/dashboard/payments">All payments</TextLink>
              </div>
              <SummaryMetrics label="Money summary" items={overviewTiles(data).map(({ label, value, sub, subTone }) => ({
                label, value, note: sub, noteTone: subTone,
              }))} />
              {data.recentPayments.length > 0 && (
                <Group className="mt-4" aria-labelledby="payments-title">
                  <CardHeader className={header}>
                    <h3 id="payments-title" className={heading}>Recent payments</h3>
                  </CardHeader>
                  <ul className={rows}>
                    {overviewPayments(data).map(payment => (
                      <li key={payment.id}>
                        <ButtonLink unstyled href={`/dashboard/payments?invoice=${encodeURIComponent(payment.id)}`}
                          className={`${row} flex items-center justify-between gap-3`}>
                          <span className="min-w-0 font-medium">
                            {payment.name}
                            {payment.meta && <span className={`block font-normal ${note}`}>{payment.meta}</span>}
                          </span>
                          <span className="text-right font-medium tabular-nums">
                            {payment.amount}<span className={`block font-normal ${note}`}>{payment.when}</span>
                          </span>
                        </ButtonLink>
                      </li>
                    ))}
                  </ul>
                </Group>
              )}
            </section>
          )}
          {website && website.length > 0 && (
            <section className="mt-4" aria-labelledby="website-title">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                <h2 id="website-title" className={heading}>Your website</h2>
                <div className="flex gap-4">
                  <TextLink href={editorHref}>Edit site</TextLink>
                  <TextLink href="/dashboard/traffic">Traffic</TextLink>
                </div>
              </div>
              <SummaryMetrics label="Website activity" items={website} />
            </section>
          )}
        </>
      )}
    </DashboardPage>
  )
}
