import type { ReactNode } from 'react'
import { type Column, TableScroll, focusRing } from '@tradiemate/ui'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './ui/table'

type TableProps = { label: string; columns: Column[] }

export function DataTable({ label, columns, children, className }: TableProps & {
  children: ReactNode
  className?: string
}) {
  return (
    <Table className={cn('tm-table w-full text-[14px]', className)}>
      <TableCaption className="sr-only">{label}</TableCaption>
      <TableHeader>
        <TableRow className="border-b border-tm-hairline-strong text-tm-muted">
          {columns.map(c => (
            <TableHead key={c.header} scope="col" style={c.width ? { width: c.width } : undefined}
              className={cn('px-4 pb-2.5 text-[13px] font-normal', c.numeric ? 'text-right' : 'text-left')}>
              {c.srOnly ? <span className="sr-only">{c.header}</span> : c.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  )
}

export function DataRow({ cells, columns, selected, onSelect }: {
  cells: ReactNode[]
  columns: Column[]
  selected?: boolean
  onSelect?: () => void
}) {
  return (
    <TableRow data-interactive={!!onSelect} data-selected={!!selected}
      className={cn('tm-tr border-b border-tm-hairline', selected && 'bg-tm-fill',
        onSelect && 'cursor-pointer hover:bg-tm-fill focus-within:bg-tm-fill')}>
      {cells.map((cell, i) => {
        const column = columns[i]!
        return (
          <TableCell key={i} style={column.width ? { width: column.width } : undefined}
            className={cn('px-4 align-middle', onSelect && i === 0 && 'tm-td-interactive',
              column.numeric ? 'text-right tabular-nums' : 'text-left', !onSelect && 'min-h-14 py-3.5')}>
            {onSelect && i === 0 ? (
              <Button unstyled onClick={onSelect} aria-pressed={!!selected}
                className={cn('tm-rowbtn block min-h-14 w-full rounded-sm py-2 text-left', focusRing)}>
                {cell}
              </Button>
            ) : cell}
          </TableCell>
        )
      })}
    </TableRow>
  )
}

export function DashboardTable({ label, columns, rows }: TableProps & { rows: ReactNode[][] }) {
  return (
    <TableScroll label={label}>
      <DataTable label={label} columns={columns}>
        {rows.map((cells, index) => <DataRow key={index} cells={cells} columns={columns} />)}
      </DataTable>
    </TableScroll>
  )
}
