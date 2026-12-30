import type { ComponentProps } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Icon, type IconName } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

const alertVariants = cva('group/alert', {
  variants: {
    variant: {
      default: 'border border-tm-hairline bg-card',
      warning: 'bg-tm-warn-tint text-tm-warn-text',
      positive: 'bg-tm-cta-tint text-tm-cta-tint-text',
      destructive: 'border border-tm-danger-text/40 bg-tm-danger-tint',
    },
  },
  defaultVariants: { variant: 'default' },
})

export function Alert({ variant, className, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}

export function DashboardNote({ children, icon = 'info', tone = 'neutral', className }: ComponentProps<'div'> & {
  icon?: IconName
  tone?: 'neutral' | 'positive' | 'warning'
}) {
  return (
    <Alert role="note" data-tone={tone} variant={tone === 'neutral' ? 'default' : tone}
      className={cn('tm-note flex items-start gap-3 rounded-tm-control px-4 py-3.5 text-tm-small', className)}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <div data-slot="alert-description">{children}</div>
    </Alert>
  )
}
