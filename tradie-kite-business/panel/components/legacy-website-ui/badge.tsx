import type { ComponentProps, ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Icon, type IconName, type StatusTone, onSoft } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

const badgeVariants = cva('group/badge inline-flex items-center whitespace-nowrap font-medium', {
  variants: {
    variant: {
      site: 'panel-badge',
      positive: 'bg-tm-os-tag-green-bg text-tm-forest',
      warning: 'bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text',
      danger: 'bg-tm-danger-tint text-tm-danger-text',
      neutral: 'bg-tm-os-row-line text-tm-os-tag-neutral-text',
      solid: 'bg-primary text-primary-foreground',
      outline: 'border border-tm-hairline-strong bg-card font-semibold text-tm-ink',
      ink: 'bg-tm-ink font-semibold text-white',
      soft: cn('bg-tm-fill-soft text-tm-ink', onSoft),
    },
  },
  defaultVariants: { variant: 'site' },
})

export function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />
}

const tagDots = {
  positive: 'bg-tm-cta',
  warning: 'bg-tm-os-tag-amber-dot',
  danger: 'bg-tm-os-tag-red-dot',
  neutral: 'bg-tm-os-tag-neutral-dot',
}

export function Tag({ tone = 'neutral', dot = true, className, children }: {
  tone?: StatusTone
  dot?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Badge variant={tone} className={cn('tm-tag h-5 shrink-0 gap-[5px] rounded-[10px] px-2 text-[12px]', className)}>
      {dot && <i aria-hidden className={cn('size-1.5 rounded-full', tagDots[tone])} />}
      {children}
    </Badge>
  )
}

export function Pill({ tone = 'solid', icon, className, children }: {
  tone?: 'solid' | 'outline' | 'ink' | 'soft'
  icon?: IconName
  className?: string
  children: ReactNode
}) {
  return (
    <Badge variant={tone} data-tone={tone} className={cn('tm-pill gap-1.5 rounded-full px-3 py-2 text-[13px] leading-none', className)}>
      {icon && <Icon name={icon} size={14} strokeWidth={2} />}
      {children}
    </Badge>
  )
}
