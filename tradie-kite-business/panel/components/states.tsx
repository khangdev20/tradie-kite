'use client'

import type { ReactNode } from 'react'
import { AlertCircle, ShieldAlert, WifiOff } from 'lucide-react'
import { cn } from '../lib/utils'
import { LinkButton } from './action-button'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from './ui/empty'
import { Skeleton } from './ui/skeleton'

export function LoadingState({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <Card role="status" aria-busy="true" aria-label={label}>
      <CardContent className="space-y-3 py-6">
        <span className="sr-only">{label}…</span>
        <div className="flex flex-col gap-3" aria-hidden="true">
          {Array.from({ length: rows }).map((_, i) => (
            <Skeleton
              key={i}
              className={cn(
                'h-4',
                i === 0 ? 'w-[88%]' : i === 1 ? 'w-[76%]' : i === 2 ? 'w-[64%]' : 'w-[52%]',
              )}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <Empty role="status" className="border bg-card py-10">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {message && <EmptyDescription>{message}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

export function ErrorState({ message, onRetry, retryLabel = 'Retry' }: {
  message: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <Alert variant="destructive">
      <AlertCircle className="size-4" aria-hidden="true" />
      <AlertTitle>Something went wrong</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>{message}</p>
        {onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            {retryLabel}
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}

export function ForbiddenState({ message = 'Only the owner can see this.' }: { message?: string }) {
  return (
    <Alert variant="destructive">
      <ShieldAlert className="size-4" aria-hidden="true" />
      <AlertTitle>Access restricted</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}

export function PlanMissingState({ plan, role = 'owner' }: {
  plan: 'website' | 'insights'
  role?: 'owner' | 'manager'
}) {
  return (
    <EmptyState
      title={plan === 'website' ? 'Website plan required' : 'Insights plan required'}
      message={role === 'manager'
        ? `Ask the business owner about adding the ${plan} plan.`
        : `Your current plan doesn’t include ${plan === 'website' ? 'a website' : 'insights'}. Plan changes are unavailable here.`}
      action={<LinkButton href="/dashboard" size="sm" variant="outline">Back to overview</LinkButton>}
    />
  )
}

export function StaleBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <Alert role="status" className="mb-3">
      <WifiOff className="size-4" aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>You’re offline. Showing the last loaded data, which may be out of date.</span>
        {onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        )}
      </AlertDescription>
    </Alert>
  )
}

/** Visible marker for screens that still read sample data (no approved route). */
export function SampleDataTag({ label = 'Sample data' }: { label?: string }) {
  return (
    <Badge variant="secondary" title="This screen shows sample data, not live figures.">
      {label}
    </Badge>
  )
}
