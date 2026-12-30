import type { ComponentProps, ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const cardVariants = cva('group/card border bg-card', {
  variants: {
    variant: {
      surface: 'tm-card box-border rounded-tm-card border-tm-hairline p-6',
      fill: 'tm-card box-border rounded-tm-card border-tm-hairline bg-tm-fill p-6',
      outline: 'tm-card box-border rounded-tm-card border-tm-hairline-strong p-6',
      group: 'tm-grp overflow-hidden rounded-tm-os-card border-tm-os-line',
      metric: 'tm-metric rounded-tm-card border-tm-hairline px-5 py-[18px]',
      state: 'rounded-tm-os-card border-tm-os-line px-4 py-4 sm:px-[18px]',
    },
  },
  defaultVariants: { variant: 'surface' },
})

type CardProps = ComponentProps<'div'> & VariantProps<typeof cardVariants> & {
  as?: 'div' | 'article' | 'section'
}

export function Card({ as: Root = 'div', variant, className, ...props }: CardProps) {
  return <Root data-slot="card" data-tone={variant} className={cn(cardVariants({ variant }), className)} {...props} />
}

export function DashCard({ tone = 'surface', ...props }: Omit<CardProps, 'variant'> & {
  tone?: 'surface' | 'fill' | 'outline'
}) {
  return <Card variant={tone} {...props} />
}

export function Group({ as = 'section', ...props }: Omit<CardProps, 'variant'>) {
  return <Card as={as} variant="group" {...props} />
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('group/card-header', className)} {...props} />
}

export function CardHeading({ lead, children, className }: {
  lead?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <CardHeader className={className}>
      <h2 data-slot="card-title" className="tm-h2 text-[17px] font-semibold tracking-tight">{children}</h2>
      {lead && <p data-slot="card-description" className="mt-1 text-[13px] text-tm-muted">{lead}</p>}
    </CardHeader>
  )
}

export function GroupHeader({ actions, className, children }: ComponentProps<'div'> & { actions?: ReactNode }) {
  return (
    <CardHeader className={cn('tm-gh flex h-10 items-center justify-between gap-2 border-b border-tm-os-row-line px-3.5 text-[13px] font-semibold', className)}>
      <span data-slot="card-title" className="min-w-0 truncate">{children}</span>
      {actions && <span data-slot="card-action" className="flex shrink-0 items-center gap-2">{actions}</span>}
    </CardHeader>
  )
}

export function MetricCards({ items }: { items: { label: string; value: string; note: ReactNode }[] }) {
  return (
    <dl className={cn('grid gap-3.5 sm:grid-cols-2', items.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4')}>
      {items.map(({ label, value, note }) => (
        <Card key={label} variant="metric">
          <dt className="text-[13px] text-tm-muted">{label}</dt>
          <dd className="tm-metric-v mt-1.5 text-[26px] font-semibold leading-tight tracking-tight tabular-nums">{value}</dd>
          <dd className="mt-1.5 text-[13px] text-tm-muted">{note}</dd>
        </Card>
      ))}
    </dl>
  )
}
