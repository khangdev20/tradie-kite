import type { ComponentProps } from 'react'
import { focusRing } from '@tradiemate/ui'
import { cn } from '../../lib/utils'

// shadcn/ui Native Select (radix-nova). Keep the platform arrow and the select as the flex item.
export function NativeSelect({ className, unstyled, ...props }: ComponentProps<'select'> & { unstyled?: boolean }) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        !unstyled && 'min-h-11 min-w-0 rounded-tm-os-control border border-tm-os-control-line bg-tm-surface px-2 text-base text-tm-ink sm:text-sm',
        !unstyled && focusRing,
        className,
      )}
      {...props}
    />
  )
}
