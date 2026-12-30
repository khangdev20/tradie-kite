import type { ComponentProps, ReactNode } from 'react'
import Link from 'next/link'
import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { Icon, type IconName, focusRing, focusRingOnDark, onSoft } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

export const buttonVariants = cva(
  'tm-btn inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap select-none transition-colors duration-150 motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed aria-disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-tm-cta-hover',
        secondary: cn('bg-secondary text-secondary-foreground hover:bg-tm-hairline', onSoft),
        outline: 'border border-tm-hairline-strong bg-transparent text-foreground hover:bg-tm-fill',
        text: 'bg-transparent text-primary hover:underline underline-offset-4 px-0!',
        onForest: 'bg-white text-tm-forest hover:bg-tm-on-forest-muted',
        outlineOnForest: 'bg-transparent text-white border border-white/40 hover:bg-white/10',
      },
      size: {
        xl: 'min-h-14 px-8 rounded-[16px] text-tm-body',
        lg: 'min-h-14 px-6 rounded-tm-control text-tm-body',
        sm: 'min-h-11 px-4 rounded-lg text-[14px]',
      },
      fullWidth: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'lg' },
  },
)

// Sites, standalone session prompts and confirm dialogs use the larger Panel
// control with a green outline, including when opened from a compact page.
const panelVariants = cva('panel-btn', {
  variants: { variant: { panel: '', panelSecondary: 'panel-btn-secondary' } },
})

type Appearance = Omit<VariantProps<typeof buttonVariants>, 'variant'> & {
  variant?: NonNullable<VariantProps<typeof buttonVariants>['variant'] | VariantProps<typeof panelVariants>['variant']>
  icon?: IconName
  iconPosition?: 'start' | 'end'
  /** Keep the hit area and layout of composite controls such as a job on the schedule. */
  unstyled?: boolean
}

export type ButtonProps = ComponentProps<'button'> & Appearance & {
  asChild?: boolean
  loading?: boolean
}

function buttonStyle({ variant = 'primary', size = 'lg', fullWidth, unstyled, className }: Appearance & { className?: string }) {
  if (variant === 'panel' || variant === 'panelSecondary') {
    return { 'data-slot': 'button', 'data-variant': variant, className: cn(panelVariants({ variant }), className) }
  }
  const onDark = variant === 'onForest' || variant === 'outlineOnForest'
  return {
    'data-slot': 'button',
    'data-variant': unstyled ? undefined : variant,
    'data-size': unstyled ? undefined : size,
    className: unstyled ? className : cn(buttonVariants({ variant, size, fullWidth }), onDark ? focusRingOnDark : focusRing, className),
  }
}

function Content({ icon, iconPosition = 'start', children }: Appearance & { children: ReactNode }) {
  const glyph = icon && <Icon name={icon} size={18} strokeWidth={2} />
  return <>{iconPosition === 'start' && glyph}{children}{iconPosition === 'end' && glyph}</>
}

export function Button({
  variant, size, fullWidth, className, unstyled, icon, iconPosition,
  asChild, loading, disabled, type = 'button', children, ...props
}: ButtonProps) {
  const style = buttonStyle({ variant, size, fullWidth, className, unstyled })
  if (asChild) return <Slot.Root {...style} {...props}>{children}</Slot.Root>
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} {...style} {...props}>
      {loading && <span className="size-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />}
      <Content icon={loading ? undefined : icon} iconPosition={iconPosition}>{children}</Content>
    </button>
  )
}

export function ButtonLink({ variant, size, fullWidth, className, unstyled, icon, iconPosition, children, ...props }: ComponentProps<typeof Link> & Appearance) {
  return (
    <Link {...buttonStyle({ variant, size, fullWidth, className, unstyled })} {...props}>
      <Content icon={icon} iconPosition={iconPosition}>{children}</Content>
    </Link>
  )
}

type PanelLinkProps = { href: string; children: ReactNode }

export function TextLink({ href, children }: PanelLinkProps) {
  return (
    <ButtonLink href={href} unstyled className={cn(
      'tm-textlink inline-flex min-h-11 min-w-11 items-center font-medium text-tm-cta underline-offset-4 hover:underline', focusRing,
    )}>{children}</ButtonLink>
  )
}

export function BackLink({ href, children }: PanelLinkProps) {
  return (
    <ButtonLink href={href} unstyled icon="chevronLeft" className={cn(
      'inline-flex min-h-11 items-center gap-2 text-tm-small text-tm-muted hover:text-tm-ink', focusRing,
    )}>{children}</ButtonLink>
  )
}

type IconButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  icon: IconName
  'aria-label': string
  appearance?: 'plain' | 'soft'
}

export function IconButton({ icon, appearance, className, ...props }: IconButtonProps) {
  return (
    <Button unstyled className={cn(
      'tm-icon-btn inline-flex size-11 items-center justify-center rounded-tm-control text-tm-ink motion-safe:transition-colors',
      appearance === 'soft' ? cn('rounded-full bg-tm-fill hover:bg-tm-fill-button', onSoft) : 'hover:bg-tm-fill',
      focusRing, className,
    )} {...props}>
      <Icon name={icon} />
    </Button>
  )
}

export function SampleAction({ className, ...props }: ButtonProps) {
  return <Button {...props} aria-disabled className={cn('aria-disabled:opacity-100 aria-disabled:cursor-default', className)} />
}

export function FilterChipCount({ children, count, selected, onSelect }: {
  children: ReactNode
  count: number
  selected: boolean
  onSelect: () => void
}) {
  return (
    <Button unstyled aria-pressed={selected} onClick={onSelect} data-on={selected}
      className={cn(
        'tm-chip inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[13px] font-medium whitespace-nowrap motion-safe:transition-colors',
        selected ? 'bg-tm-ink text-white' : 'bg-tm-fill-button text-tm-ink hover:bg-tm-hairline',
        focusRing,
      )}>
      {children}
      <span className={cn('font-normal', selected ? 'text-white/60' : 'text-tm-subtle')}>{count}</span>
    </Button>
  )
}
