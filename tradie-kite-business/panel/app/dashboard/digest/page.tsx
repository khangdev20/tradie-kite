'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { LinkButton } from '../../../components/action-button'
import { PanelPage } from '../../../components/panel-page'
import { EmptyState, ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '../../../components/ui/card'
import { Separator } from '../../../components/ui/separator'
import { useLatestDigest } from '../../../lib/queries/facade'
import { formatAUD, formatDate } from '../../../lib/format'
import { usePanelSession } from '../../panel-session'

export default function DigestPage() {
  if (usePanelSession().role !== 'owner') {
    return (
      <PanelPage title="Monday Morning Digest" className="max-w-3xl">
        <ForbiddenState message="Only the business owner can open the Monday Morning Digest." />
      </PanelPage>
    )
  }
  return <OwnerDigest />
}

function OwnerDigest() {
  const session = usePanelSession()
  const digest = useLatestDigest()
  const data = digest.error ? undefined : digest.data

  return (
    <PanelPage
      title="Monday Morning Digest"
      description={
        data
          ? `${session.orgName ?? 'Your business'} · ${formatDate(data.weekStart, 'UTC')} – ${formatDate(data.weekEnd, 'UTC')} (${data.timezone})`
          : 'Weekly owner summary of paid revenue, BAS set-aside, overdue balances, and top priorities.'
      }
      actions={
        <Button variant="outline" asChild>
          <Link href="/dashboard/insights">View Insights</Link>
        </Button>
      }
      className="max-w-3xl"
    >
      {digest.isLoading && <LoadingState label="Loading Monday digest" rows={4} />}
      {digest.error && <ErrorState message={digest.error.message} onRetry={() => digest.refetch()} />}

      {data && (
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border px-6 py-4">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Image src="/brand/tradiekite-mark-on-light.svg" alt="" width={24} height={24} unoptimized />
              <span>TradieKite</span>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatDate(data.weekStart, 'UTC')} – {formatDate(data.weekEnd, 'UTC')}
            </span>
          </CardHeader>

          <CardContent className="space-y-6 px-6 py-6">
            <dl className="grid grid-cols-1 divide-y divide-border rounded-lg border border-border bg-surface-container sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3.5">
                <dt className="text-xs text-muted-foreground">Paid last week (ex GST)</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">
                  {formatAUD(data.summary.paidLastWeekCents)}
                </dd>
              </div>
              <div className="px-4 py-3.5">
                <dt className="text-xs text-muted-foreground">Jobs completed</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">
                  {data.summary.jobsCompletedLastWeek}
                </dd>
              </div>
              <div className="px-4 py-3.5">
                <dt className="text-xs text-muted-foreground">Overdue ({data.summary.overdueCount})</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">
                  {formatAUD(data.summary.overdueCents)}
                </dd>
              </div>
              <div className="px-4 py-3.5">
                <dt className="text-xs text-muted-foreground">Estimated BAS set-aside</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums text-foreground">
                  {data.summary.estimatedBasSetAsideCents != null
                    ? formatAUD(Math.max(0, data.summary.estimatedBasSetAsideCents))
                    : 'Not GST registered'}
                </dd>
              </div>
            </dl>

            <section aria-labelledby="digest-priorities-title" className="space-y-3">
              <h2 id="digest-priorities-title" className="text-base font-semibold tracking-tight text-foreground">
                Top priorities for this week
              </h2>
              {data.priorities.length > 0 ? (
                <ol className="divide-y divide-border border-y border-border">
                  {data.priorities.map((item, index) => (
                    <li key={item.id} className="flex gap-3 py-3.5">
                      <span
                        aria-hidden="true"
                        className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums"
                      >
                        {index + 1}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                        <p className="text-xs text-muted-foreground">{item.detail}</p>
                        <Button variant="link" size="sm" asChild className="h-auto px-0">
                          <Link href={item.href}>
                            {item.actionLabel}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState
                  title="All caught up this Monday"
                  message="No overdue invoices, stale quotes, or expiring licences need immediate attention."
                />
              )}
            </section>

            <LinkButton href="/dashboard" className="w-full">Open Overview</LinkButton>
          </CardContent>

          <Separator />
          <CardFooter className="px-6 py-4 text-xs text-muted-foreground">
            <p>{data.basNote}</p>
          </CardFooter>
        </Card>
      )}
    </PanelPage>
  )
}
