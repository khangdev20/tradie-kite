import { and, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, uuid } from 'drizzle-orm/pg-core'
import { db, type DbTransaction } from '../config/db'
import { organisations as org } from '../db/schema/teams'
import { type MatchHours, validZone } from './match-hours'
import { AppError } from '../utils/errors'

// Private projection of the existing table. Keep hours out of generic tradie selects
// (including sync) and allow older databases to keep serving phase 1 during rollout.
export const privateHours = pgTable('tradies', {
  id: uuid('id').primaryKey(),
  hours: jsonb('match_hours').$type<MatchHours>(),
})

let ready = false
export async function hoursInstalled() {
  if (!ready) {
    const [result] = await db.execute<{ installed: boolean }>(sql`select exists(
      select 1 from information_schema.columns where table_schema='public' and table_name='tradies'
      and column_name='match_hours') as installed`)
    ready = result.installed
  }
  return ready
}

export async function ownerHours(
  tx: DbTransaction | typeof db,
  id: string,
  installed: boolean,
  change?: MatchHours | null,
) {
  if (!installed) {
    if (change) throw new AppError('Schedule matching is not available yet.', 409, 'MATCH_HOURS_UNAVAILABLE')
    return { matchHours: null, matchTimezone: null }
  }
  const [personal] = await tx
    .select({ timezone: org.timezone })
    .from(org)
    .where(and(eq(org.ownerId, id), eq(org.kind, 'personal'), eq(org.isActive, true)))
  const matchTimezone = personal?.timezone && validZone(personal.timezone) ? personal.timezone : null
  if (change !== undefined) {
    if (change && change.timezone !== matchTimezone)
      throw new AppError('Confirm your current personal time zone.', 422, 'MATCH_TIMEZONE')
    await tx.update(privateHours).set({ hours: change }).where(eq(privateHours.id, id))
    return { matchHours: change, matchTimezone }
  }
  const [record] = await tx.select().from(privateHours).where(eq(privateHours.id, id))
  return { matchHours: record?.hours ?? null, matchTimezone }
}
