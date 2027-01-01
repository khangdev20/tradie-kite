import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './ui/table'

export type DataColumn = {
  header: string
  width?: string
  numeric?: boolean
  srOnly?: boolean
}

type TableProps = {
  label: string
  columns: DataColumn[]
}

export function DataTable({ label, columns, children, className }: TableProps & {
  children: ReactNode
  className?: string
}) {
  return (
    <Table className={cn('w-full text-sm', className)}>
      <TableCaption className="sr-only">{label}</TableCaption>
      <TableHeader>
        <TableRow>
          {columns.map(c => (
            <TableHead
              key={c.header}
              scope="col"
              style={c.width ? { width: c.width } : undefined}
              className={cn(c.numeric ? 'text-right' : 'text-left')}
            >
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
  columns: DataColumn[]
  selected?: boolean
  onSelect?: () => void
}) {
  return (
    <TableRow
      data-interactive={!!onSelect}
      data-state={selected ? 'selected' : undefined}
      className={cn(onSelect && 'cursor-pointer')}
    >
      {cells.map((cell, i) => {
        const column = columns[i]!
        return (
          <TableCell
            key={i}
            style={column.width ? { width: column.width } : undefined}
            className={cn(
              'align-middle',
              column.numeric ? 'text-right tabular-nums' : 'text-left',
              onSelect && i === 0 && 'p-0',
            )}
          >
            {onSelect && i === 0 ? (
              <button
                type="button"
                onClick={onSelect}
                aria-pressed={!!selected}
                className="block min-h-12 w-full rounded-sm px-2 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {cell}
              </button>
            ) : cell}
          </TableCell>
        )
      })}
    </TableRow>
  )
}

export function DashboardTable({ label, columns, rows }: TableProps & { rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto border-y border-border bg-background">
      <DataTable label={label} columns={columns}>
        {rows.map((cells, index) => <DataRow key={index} cells={cells} columns={columns} />)}
      </DataTable>
    </div>
  )
}
