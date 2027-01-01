import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { Card } from './ui/card'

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

export function SummaryMetrics({ label, items, className }: SummaryMetricsProps) {
  if (!items.length) return null

  return (
    <dl
      aria-label={label}
      className={cn(
        'grid grid-cols-1 gap-4 sm:grid-cols-2',
        items.length === 3 && 'lg:grid-cols-3',
        items.length >= 4 && 'lg:grid-cols-4',
        className,
      )}
    >
      {items.map(({ label: title, value, note, noteTone, warn }) => (
        <Card key={title} className="gap-2 px-5 py-4 shadow-card">
          <dt className="text-xs font-medium text-muted-foreground">{title}</dt>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dd
              className={cn(
                'text-[28px] leading-[34px] font-bold tracking-[-0.02em] tabular-nums',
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
        </Card>
      ))}
    </dl>
  )
}
