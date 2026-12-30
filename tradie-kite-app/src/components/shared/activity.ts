import { addDays, format, startOfDay, startOfWeek } from 'date-fns'

export type Period = { kind: 'all' } | { kind: 'week' } | { kind: 'custom'; from: Date; to: Date }
export type Selection = { values: string[]; period: Period }
export type Heading = { heading: string; count: number; id: string }

export function dateLabel(date?: string | null) {
  return date && Number.isFinite(Date.parse(date)) ? format(new Date(date), 'EEE, d MMM yyyy') : 'Unknown date'
}

export function matchesPeriod(period: Period, date?: string | Date | null, now = new Date()) {
  if (period.kind === 'all') return true
  if (!date) return false
  const from = period.kind === 'week' ? startOfWeek(now, { weekStartsOn: 1 }) : startOfDay(period.from)
  const end = period.kind === 'week' ? addDays(from, 7) : addDays(startOfDay(period.to), 1)
  const value = new Date(date)
  return value >= from && value < end
}

function groupByKey<T>(rows: T[], keyFor: (row: T) => string) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = keyFor(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  return groups
}

// Preserve caller order and keep individual rows virtualized even in a large group.
export function grouped<T>(rows: T[], label: (row: T) => string): (T | Heading)[] {
  return Array.from(groupByKey(rows, label), ([heading, items]) => [
    { heading, count: items.length, id: 'group-' + heading }, ...items,
  ]).flat()
}

// Keep the original item (including its key) when filtering or paging adds/removes a heading.
export function compactGroups<T extends { id: string }>(items: T[], keyFor: (item: T) => string) {
  const rows: (T | Heading)[] = []
  const singletonIds = new Set<string>()
  for (const [heading, group] of groupByKey(items, keyFor)) {
    if (group.length === 1) singletonIds.add(group[0].id)
    else rows.push({ heading, count: group.length, id: 'group-' + heading })
    for (const item of group) rows.push(item)
  }
  return { rows, singletonIds }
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
