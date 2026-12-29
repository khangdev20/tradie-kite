import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../config/db'
import { organisations as o } from '../db/schema/teams'
import { tradies as t } from '../db/schema/tradies'
import { jobs as j } from '../db/schema/jobs'
import { hasHour, workingWindow, matchHoursSchema, type WindowChoice } from './match-hours'
import { hoursInstalled, privateHours } from './match-settings'
import { acceptsRequests, publicProfile } from './public-request.service'

async function candidates(ids: string[]) {
  return db
    .select({
      id: t.id,
      orgId: o.id,
      zone: o.timezone,
      hours: privateHours.hours,
      busyUntil: t.busyUntil,
      updatedAt: t.updatedAt,
    })
    .from(t)
    .innerJoin(o, and(eq(o.ownerId, t.id), eq(o.kind, 'personal'), eq(o.isActive, true)))
    .where(and(inArray(t.id, ids), publicProfile, acceptsRequests))
}

type Candidate = Awaited<ReturnType<typeof candidates>>[number]
async function free(candidate: Candidate, tomorrow: boolean, window: WindowChoice, now: Date) {
  const parsed = matchHoursSchema.safeParse(candidate.hours)
  if (!parsed.success || candidate.zone !== parsed.data.timezone) return false
  const slot = workingWindow(parsed.data, tomorrow, window, now, candidate.busyUntil)
  if (!slot) return false
  return withTenant(candidate.orgId, () =>
    db.transaction(async (tx) => {
      await tx.execute(sql`set local statement_timeout = '250ms'`)
      const times = await tx
        .select({
          scheduledAt: j.scheduledAt,
          estimatedDurationMin: j.estimatedDurationMin,
          status: j.status,
        })
        .from(j)
        .where(
          and(
            eq(j.orgId, candidate.orgId),
            eq(j.tradieId, candidate.id),
            inArray(j.status, ['UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS']),
            sql`(${j.status} <> 'UPCOMING' or ${j.scheduledAt} is null or
          (${j.scheduledAt} < ${new Date(slot.end).toISOString()}::timestamptz and
            (${j.estimatedDurationMin} is null or ${j.estimatedDurationMin} <= 0 or
             ${j.scheduledAt} + ${j.estimatedDurationMin} * interval '1 minute' > ${new Date(slot.start).toISOString()}::timestamptz)))`,
          ),
        )
        .limit(101)
      return times.length <= 100 && hasHour(slot, times, now)
    }),
  )
}

// At most two simultaneous personal transactions. Only IDs with a positive signal leave this service.
export async function possibleMatches(
  ids: string[],
  tomorrow: boolean,
  window: WindowChoice,
  now = new Date(),
) {
  const possible = new Set<string>()
  if (!ids.length || !(await hoursInstalled())) return possible
  const rows = await candidates(ids.slice(0, 8))
  const deadline = Date.now() + 1100
  for (let i = 0; i < rows.length && Date.now() < deadline; i += 2) {
    await Promise.all(
      rows.slice(i, i + 2).map(async (row) => {
        if (await free(row, tomorrow, window, now).catch(() => false)) possible.add(row.id)
      }),
    )
  }
  if (possible.size) {
    const confirmed = await candidates([...possible])
    for (const row of rows) {
      const current = confirmed.find((c) => c.id === row.id)
      if (
        !current ||
        current.orgId !== row.orgId ||
        current.zone !== row.zone ||
        JSON.stringify(current.hours) !== JSON.stringify(row.hours) ||
        current.updatedAt.getTime() !== row.updatedAt.getTime()
      )
        possible.delete(row.id)
    }
  }
  return possible
}
