import { sql } from 'drizzle-orm'
import { addDays } from 'date-fns'
import { fromZonedTime, toZonedTime } from 'date-fns-tz'
import { invoices } from '../db/schema/invoices'

export function invoiceDueAt(sentAt: Date, timeZone: string, dueDays: 7 | 14 | 30 = 7) {
  return fromZonedTime(addDays(toZonedTime(sentAt, timeZone), dueDays), timeZone)
}

/** ADR-0162. Compare calendar dates in the issuing organisation, before pagination.
 * The zone lookup is independent of the rows, so Postgres can evaluate it once. */
export function invoiceDates(orgId: string) {
  const timeZone = sql<string>`coalesce((select timezone from organisations where id = ${orgId}), 'Australia/Brisbane')`
  const days = sql`((${new Date().toISOString()}::timestamptz at time zone ${timeZone})::date
    - (${invoices.dueAt} at time zone ${timeZone})::date)`
  const open = sql`${invoices.status} in ('SENT', 'OVERDUE')`
  const owing = sql`${invoices.totalCents} > ${invoices.paidCents}`
  return {
    timeZone,
    dueAt: sql`case when ${invoices.status} <> 'DRAFT' then ${invoices.dueAt} end`.mapWith(invoices.dueAt),
    status: sql<typeof invoices.$inferSelect.status>`case
      when ${open} and ${owing} and coalesce(${days} > 0, ${invoices.status} = 'OVERDUE') then 'OVERDUE'
      when ${open} then 'SENT'
      else ${invoices.status} end`,
    overdueDays: sql<number | null>`case when ${open} and ${owing} then nullif(greatest(0, ${days}), 0) end`,
  }
}
