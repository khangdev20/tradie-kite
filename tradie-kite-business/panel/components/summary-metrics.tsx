import type { ReactNode } from 'react'
import { cn } from '../lib/utils'

const noteColours = {
  positive: 'text-tm-cta',
  warning: 'text-tm-warn-text',
  danger: 'text-tm-danger-text',
  neutral: 'text-tm-os-muted',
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
    <div className={cn('@container', className)}>
      <dl aria-label={label} className={cn(
        'grid gap-px overflow-hidden rounded-tm-os-card border border-tm-os-line bg-tm-os-line',
        items.length === 3 ? '@min-[510px]:grid-cols-3' : items.length > 1 && '@min-[320px]:grid-cols-2',
        items.length === 4 && '@min-[720px]:grid-cols-4',
      )}>
        {items.map(({ label: title, value, note, noteTone, warn }) => (
          <div key={title} className={cn(
            'grid min-w-0 grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 bg-tm-surface px-4 py-3 wrap-anywhere',
            items.length === 3 ? '@min-[510px]:block' : '@min-[320px]:block',
          )}>
            <dt className="text-[13px] font-medium text-tm-os-muted">{title}</dt>
            <dd className={cn('text-lg font-semibold tracking-tight tabular-nums @min-[720px]:text-xl', warn ? 'text-tm-warn-text' : 'text-tm-ink')}>{value}</dd>
            {note != null && <dd className={cn('col-span-full text-[13px]', noteColours[noteTone ?? 'neutral'])}>{note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  )
}
