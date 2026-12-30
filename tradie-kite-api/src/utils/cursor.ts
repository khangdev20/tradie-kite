import { sql } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { AppError } from './errors'

export type CreatedCursor = { createdAt: string; id: string }

export function encodeCreatedCursor(value: CreatedCursor): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
}

export function decodeCreatedCursor(raw: string | undefined): CreatedCursor | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as CreatedCursor
    if (!parsed?.createdAt || !parsed?.id) {
      throw new Error('incomplete')
    }
    return parsed
  } catch {
    throw new AppError('Invalid cursor.', 422, 'VALIDATION_ERROR')
  }
}

// A Date drops the last three digits. Keep the full PostgreSQL value only for pagination.
export const cursorTime = (column: AnyPgColumn) =>
  sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`

type CreatedTable = PgTable & { createdAt: AnyPgColumn; id: AnyPgColumn; orgId: AnyPgColumn }
const cursorSchema = z.object({ createdAt: z.string().datetime(), id: z.string().uuid() })

export function beforeCreatedCursor(table: CreatedTable, orgId: string, cursor: CreatedCursor) {
  if (!cursorSchema.safeParse(cursor).success) {
    throw new AppError('Invalid cursor.', 422, 'VALIDATION_ERROR')
  }
  const time = sql`${cursor.createdAt}::timestamptz`
  // Old cursors only carried milliseconds. Recover the exact time if the same row still exists.
  const anchor = /\.\d{3}Z$/.test(cursor.createdAt)
    ? sql`coalesce((select ${table.createdAt} from ${table}
        where ${table.orgId} = ${orgId} and ${table.id} = ${cursor.id}
          and date_trunc('milliseconds', ${table.createdAt}) = ${time}), ${time})`
    : time
  return sql`(${table.createdAt}, ${table.id}) < (${anchor}, ${cursor.id}::uuid)`
}

export function createdPage<T extends { id: string; cursorTime: string }>(rows: T[], limit: number) {
  const last = rows[limit - 1]
  return {
    items: rows.slice(0, limit).map(({ cursorTime: _, ...item }) => item),
    nextCursor: rows.length > limit ? encodeCreatedCursor({ createdAt: last.cursorTime, id: last.id }) : null,
  }
}

export function nextCreatedCursor<T extends { createdAt: Date | string; id: string }>(
  rows: T[],
  limit: number,
): string | null {
  if (rows.length < limit) return null
  const last = rows[rows.length - 1]
  const createdAt = last.createdAt instanceof Date ? last.createdAt.toISOString() : String(last.createdAt)
  return encodeCreatedCursor({ createdAt, id: last.id })
}
