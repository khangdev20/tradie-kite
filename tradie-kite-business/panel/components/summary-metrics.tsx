import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

const noteColours = {
  positive: 'bg-success-container text-success-container-foreground',
  warning: 'bg-warning-container text-warning-container-foreground',
  danger: 'bg-destructive-container text-destructive-container-foreground',
  info: 'bg-info-container text-info-container-foreground',
  neutral: 'bg-surface-container text-muted-foreground',
}

export type SummaryMetric = {
  label: string
  value: ReactNode
  note?: ReactNode
  noteTone?: keyof typeof noteColours | null
  warn?: boolean
}

type SummaryMetricsProps = {
  label: string
  items: readonly SummaryMetric[]
  className?: string
}

/**
 * Airy SaaS flat hairline KPI strip directly on the #FFFFFF main canvas (ADR-0183).
 */
export function SummaryMetrics({ label, items, className }: SummaryMetricsProps) {
  if (!items.length) return null

  return (
    <dl
      aria-label={label}
      className={cn(
        'grid grid-cols-1 divide-y divide-border border-y border-border bg-background sm:grid-cols-2 sm:divide-y-0 sm:divide-x',
        items.length === 3 && 'lg:grid-cols-3',
        items.length >= 4 && 'lg:grid-cols-4',
        className,
      )}
    >
      {items.map(({ label: title, value, note, noteTone, warn }) => (
        <div key={title} className="flex flex-col gap-1.5 px-4 py-4 first:sm:pl-0 last:sm:pr-0">
          <dt className="text-xs font-medium text-muted-foreground">{title}</dt>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dd
              className={cn(
                'text-[26px] leading-[32px] font-bold tracking-[-0.02em] tabular-nums',
                warn ? 'text-warning' : 'text-foreground',
              )}
            >
              {value}
            </dd>
            {note != null && (
              <dd
                className={cn(
                  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums',
                  noteColours[noteTone ?? 'neutral'],
                )}
              >
                {note}
              </dd>
            )}
          </div>
        </div>
      ))}
    </dl>
  )
}
