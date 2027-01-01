'use client'

// shadcn/ui radix-nova Dropdown Menu, with the Panel's account menu tokens.
import { useState, type ComponentProps } from 'react'
import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

export const DropdownMenu = DropdownMenuPrimitive.Root

export function DropdownMenuTrigger(props: ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  return <DropdownMenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />
}

export function DropdownMenuContent({
  className,
  align = 'start',
  sideOffset = 6,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content>) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      {/* Keep menu items in the same accessible subtree as a trigger inside a Sheet. */}
      <div className="contents" ref={setContainer} />
      <DropdownMenuPrimitive.Portal container={container}>
        <DropdownMenuPrimitive.Content
          data-slot="dropdown-menu-content"
          sideOffset={sideOffset}
          collisionPadding={8}
          align={align}
          className={cn(
            'z-[60] max-h-(--radix-dropdown-menu-content-available-height) min-w-[220px] max-w-(--radix-dropdown-menu-content-available-width) overflow-x-hidden overflow-y-auto rounded-tm-control border border-tm-hairline bg-popover p-1 text-popover-foreground',
            className,
          )}
          {...props}
        />
      </DropdownMenuPrimitive.Portal>
    </>
  )
}

export function DropdownMenuItem({
  className,
  variant = 'default',
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  variant?: 'default' | 'destructive'
}) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-variant={variant}
      className={cn(
        'relative flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-[13px] select-none',
        'data-[highlighted]:bg-tm-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta',
        'data-[variant=destructive]:text-destructive data-[disabled]:pointer-events-none data-[disabled]:opacity-55',
        className,
      )}
      {...props}
    />
  )
}
