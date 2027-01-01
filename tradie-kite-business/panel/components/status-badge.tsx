import type { ReactNode } from 'react'
import { Badge } from './ui/badge'
import { cn } from '../lib/utils'

export type StatusTone = 'positive' | 'warning' | 'danger' | 'info' | 'neutral'

const dotClasses: Record<StatusTone, string> = {
  positive: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
  neutral: 'bg-muted-foreground/70',
}

const badgeToneClasses: Record<StatusTone, string> = {
  positive: 'border-success/20 bg-success-container text-success-container-foreground',
  warning: 'border-warning/20 bg-warning-container text-warning-container-foreground',
  danger: 'border-destructive/20 bg-destructive-container text-destructive-container-foreground',
  info: 'border-info/20 bg-info-container text-info-container-foreground',
  neutral: 'border-border bg-surface-container text-muted-foreground',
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
