import { addDays, format, startOfDay, startOfWeek } from 'date-fns'

export type Period = { kind: 'all' } | { kind: 'week' } | { kind: 'custom'; from: Date; to: Date }
export type Selection = { values: string[]; period: Period }
export type Heading = { heading: string; count: number; id: string }

export function dateLabel(date?: string | null) {
  return date && Number.isFinite(Date.parse(date)) ? format(new Date(date), 'EEE, d MMM yyyy') : 'Unknown date'
}

export function matchesPeriod(period: Period, date?: string | null, now = new Date()) {
  if (period.kind === 'all') return true
  if (!date) return false
  const from = period.kind === 'week' ? startOfWeek(now, { weekStartsOn: 1 }) : startOfDay(period.from)
  const end = period.kind === 'week' ? addDays(from, 7) : addDays(startOfDay(period.to), 1)
  const value = new Date(date)
  return value >= from && value < end
}

// Preserve caller order and keep individual rows virtualized even in a large group.
export function grouped<T>(rows: T[], label: (row: T) => string): (T | Heading)[] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = label(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  return Array.from(groups, ([heading, items]) => [
    { heading, count: items.length, id: 'group-' + heading },
    ...items,
  ]).flat()
}

export async function allPages<T extends { id: string }>(
  load: (cursor?: string) => Promise<{ rows: T[]; next?: string | null }>,
) {
  const seen = new Set<string>()
  const items = new Map<string, T>()
  let cursor: string | undefined
  do {
    const { rows, next } = await load(cursor)
    for (const row of rows) items.set(row.id, row)
    if (!next) break
    if (seen.has(next)) throw new Error('Repeated activity cursor')
    seen.add(next)
    cursor = next
  } while (cursor)
  return Array.from(items.values())
}
