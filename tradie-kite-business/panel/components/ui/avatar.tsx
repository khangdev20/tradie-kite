'use client'

import { Avatar as AvatarPrimitive } from 'radix-ui'
import { initialsOf } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

const font = {
  28: 'text-[11px]', 32: 'text-[12px]', 40: 'text-[14px]', 44: 'text-[15px]',
  48: 'text-[16px]', 56: 'text-[18px]', 96: 'text-[32px] tracking-[-0.6px]',
}

export function Avatar({ name, size = 48, tone = 'ink', className }: {
  name: string
  size?: keyof typeof font
  tone?: 'ink' | 'soft'
  className?: string
}) {
  return (
    <AvatarPrimitive.Root aria-hidden data-slot="avatar" data-size={size}
      style={{ width: size, height: size }}
      className={cn('tm-avatar inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        tone === 'ink' ? 'bg-tm-ink text-white' : 'bg-tm-fill-soft text-tm-ink', font[size], className)}>
      <AvatarPrimitive.Fallback data-slot="avatar-fallback">{initialsOf(name)}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}
