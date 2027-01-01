import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { Card, CardHeader } from './ui/card'

const noteColours = {
  positive: 'text-emerald-800',
  warning: 'text-amber-800',
  danger: 'text-destructive',
  neutral: 'text-muted-foreground',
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
        <Card key={title} className="gap-2 py-4 shadow-xs">
          <CardHeader className="gap-1.5 px-5 py-0">
            <dt className="text-sm font-medium text-muted-foreground">{title}</dt>
            <dd
              className={cn(
                'text-2xl font-semibold tracking-tight tabular-nums',
                warn ? 'text-amber-800' : 'text-foreground',
              )}
            >
              {value}
            </dd>
            {note != null && (
              <dd className={cn('text-xs font-medium', noteColours[noteTone ?? 'neutral'])}>
                {note}
              </dd>
            )}
          </CardHeader>
        </Card>
      ))}
    </dl>
  )
}
