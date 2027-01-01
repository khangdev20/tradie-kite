'use client'

import Link from 'next/link'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { Button, type buttonVariants } from './ui/button'
import type { VariantProps } from 'class-variance-authority'
import { cn } from '../lib/utils'

type ButtonVariantProps = VariantProps<typeof buttonVariants>

export function LoadingButton({
  loading = false,
  disabled,
  onClick,
  children,
  className,
  ...props
}: ComponentProps<typeof Button> & { loading?: boolean }) {
  return (
    <Button
      {...props}
      className={className}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  )
}

export function LinkButton({
  href,
  variant = 'default',
  size = 'default',
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, 'className'> &
  ButtonVariantProps & {
    className?: string
    children: ReactNode
  }) {
  return (
    <Button variant={variant} size={size} className={className} asChild>
      <Link href={href} {...props}>
        {children}
      </Link>
    </Button>
  )
}

/** Explicit non-writing action button for sample screens (ADR-0178). */
export function SampleAction({
  label,
  message = 'Sample view only — changes are not saved here.',
  variant = 'outline',
  size = 'default',
  className,
}: {
  label: string
  message?: string
  variant?: ButtonVariantProps['variant']
  size?: ButtonVariantProps['size']
  className?: string
}) {
  const [noticed, setNoticed] = useState(false)
  return (
    <div className={cn('inline-flex flex-wrap items-center gap-2', className)}>
      <Button type="button" variant={variant} size={size} onClick={() => setNoticed(true)}>
        {label}
      </Button>
      {noticed && (
        <span role="status" className="text-xs text-muted-foreground">
          {message}
        </span>
      )}
    </div>
  )
}
