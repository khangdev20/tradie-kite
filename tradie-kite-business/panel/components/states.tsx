'use client'

import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { Button, ButtonLink } from './ui/button'
import { Badge } from './ui/badge'
import { Card } from './ui/card'
import { Alert } from './ui/alert'
import { Skeleton } from './ui/skeleton'

function StateCard({
  children,
  role,
  className,
  busy,
  label,
}: {
  children: ReactNode
  role?: 'status' | 'alert'
  className?: string
  busy?: boolean
  label?: string
}) {
  return (
    <Card variant="state"
      role={role}
      aria-busy={busy || undefined}
      aria-label={label}
      className={className}
    >
      {children}
    </Card>
  )
}

export function LoadingState({ label = 'Loading', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <StateCard role="status" busy label={label}>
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
    </StateCard>
  )
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <StateCard role="status">
      <p className="text-[15px] font-semibold tracking-[-0.2px] text-tm-ink">{title}</p>
      {message ? <p className="mt-1 text-[13px] leading-[19px] text-tm-os-muted">{message}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </StateCard>
  )
}

export function ErrorState({ message, onRetry, retryLabel = 'Retry' }: {
  message: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <Alert variant="destructive" className="rounded-tm-os-card p-4 sm:px-[18px]">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">{message}</p>
      {onRetry ? (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </Alert>
  )
}

export function ForbiddenState({ message = 'Only the owner can see this.' }: { message?: string }) {
  return (
    <StateCard role="alert">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">{message}</p>
    </StateCard>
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
      action={<ButtonLink href="/dashboard" size="sm" variant="secondary">Back to overview</ButtonLink>}
    />
  )
}

export function StaleBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <StateCard role="status" className="mb-3">
      <p className="m-0 text-[13px] leading-[19px] text-tm-ink">
        You’re offline. Showing the last loaded data, which may be out of date.
      </p>
      {onRetry ? (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </StateCard>
  )
}

/** Visible marker for screens that still read sample data (no approved route). */
export function SampleDataTag({ label = 'Sample data' }: { label?: string }) {
  return (
    <Badge className="panel-badge-draft" title="This screen shows sample data, not live figures.">
      {label}
    </Badge>
  )
}
