import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

// The caller owns the scroll region. It can also be an accessible, visually hidden table.
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('border-collapse', className)} {...props} />
}

export function TableHeader(props: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" {...props} />
}

export function TableBody(props: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" {...props} />
}

export function TableRow(props: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" {...props} />
}

export function TableHead(props: ComponentProps<'th'>) {
  return <th data-slot="table-head" {...props} />
}

export function TableCell(props: ComponentProps<'td'>) {
  return <td data-slot="table-cell" {...props} />
}

export function TableCaption(props: ComponentProps<'caption'>) {
  return <caption data-slot="table-caption" {...props} />
}
