import { and, asc, eq, inArray, lt, ne, sql } from 'drizzle-orm'
import type { DbTransaction } from '../config/db'
import { jobs } from '../db/schema/jobs'
import { InternalIdempotency } from './internal-audit.service'
import { durationOf } from './schedule-travel'
import { AppError } from '../utils/errors'

export async function appointmentOverlap(tx: DbTransaction, orgId: string, jobId: string, version: number,
  profileId: string, start: Date, estimate: number | null) {
  // Different job rows can race for the same vacant slot. Take the person's lock
  // before the READ COMMITTED overlap query, including for cross-midnight jobs.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'schedule:' + orgId + ':' + profileId}, 0))`)
  const duration = durationOf(estimate)
  const rows = await tx.select({
    id: jobs.id, title: jobs.title, version: jobs.version, time: jobs.scheduledAt, minutes: jobs.estimatedDurationMin,
  }).from(jobs).where(and(
    eq(jobs.orgId, orgId), eq(jobs.assignedProfileId, profileId), ne(jobs.id, jobId),
    inArray(jobs.status, ['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS']),
    lt(jobs.scheduledAt, new Date(start.getTime() + duration * 60_000)),
    sql`${jobs.scheduledAt} + (case when ${jobs.estimatedDurationMin} > 0 then ${jobs.estimatedDurationMin}
        else 60 end) * interval '1 minute' > ${start.toISOString()}::timestamptz`,
  )).orderBy(asc(jobs.scheduledAt), asc(jobs.id))
  const first = rows[0]
  if (!first) return
  const revision = InternalIdempotency.hashRequest({ orgId, jobId, version, profileId, start, duration, rows })
  return { revision, count: rows.length, title: first.title,
    scheduledAt: first.time!.toISOString(), durationMinutes: durationOf(first.minutes) }
}

export function requireOverride(conflict: Awaited<ReturnType<typeof appointmentOverlap>>, revision?: string) {
  if (conflict && revision !== conflict.revision)
    throw new AppError('This team member already has an appointment at this time.', 409, 'SCHEDULE_OVERLAP', conflict)
}
