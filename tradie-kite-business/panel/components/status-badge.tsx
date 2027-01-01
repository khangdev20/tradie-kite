import type { ReactNode } from 'react'
import { Badge } from './ui/badge'
import { cn } from '../lib/utils'

export type StatusTone = 'positive' | 'warning' | 'danger' | 'neutral'

const dotClasses: Record<StatusTone, string> = {
  positive: 'bg-emerald-600',
  warning: 'bg-amber-600',
  danger: 'bg-destructive',
  neutral: 'bg-muted-foreground/60',
}

const badgeToneClasses: Record<StatusTone, string> = {
  positive: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  danger: 'border-destructive/30 bg-destructive/10 text-destructive',
  neutral: 'border-border bg-secondary text-secondary-foreground',
}

export function StatusBadge({
  tone = 'neutral',
  dot = true,
  className,
  children,
}: {
  tone?: StatusTone
  dot?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-medium', badgeToneClasses[tone], className)}
    >
      {dot && <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dotClasses[tone])} />}
      {children}
    </Badge>
  )
}
