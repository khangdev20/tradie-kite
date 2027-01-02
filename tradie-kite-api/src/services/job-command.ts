import { and, eq, gt, sql } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import type { DbTransaction } from '../config/db'
import { env } from '../config/env'
import { session } from '../db/schema/better-auth'
import { jobs } from '../db/schema/jobs'
import { profiles } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { requireTenant } from '../utils/tenant'

// Compatibility is an explicit, temporary deployment phase before old clients are retired.
export function commandVersion(value: unknown): number | undefined {
  if (value === undefined && env.JOB_COMMAND_MODE === 'compat') return
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw new AppError('Review the latest job before continuing.', 422, 'JOB_VERSION_REQUIRED')
  }
  return value
}

export function checkVersion(current: number, expected: number | undefined) {
  if (expected !== undefined && current !== expected) {
    throw new AppError('This job changed. Review it before continuing.', 409, 'JOB_VERSION_CONFLICT')
  }
}

export async function lockJob(tx: DbTransaction, request: FastifyRequest, id: string, queued = false) {
  const { accountId, profileId, orgId, role } = requireTenant(request)
  const proof = request.authSession
  if (!queued && !request.headers['x-expected-profile-id'] && env.JOB_COMMAND_MODE !== 'compat') {
    throw new AppError('Confirm the current profile.', 422, 'EXPECTED_PROFILE_REQUIRED')
  }
  if (!proof) throw new AppError('Sign in again.', 401, 'UNAUTHORIZED')
  // Recheck under locks, including when replaying a committed result. The request
  // may have waited behind another write since the original middleware check.
  const [active] = await tx.select({ kind: organisations.kind, owner: organisations.ownerId })
    .from(organisations).innerJoin(profiles, eq(profiles.orgId, organisations.id))
    .innerJoin(session, eq(session.activeProfileId, profiles.id))
    .where(and(eq(organisations.id, orgId), eq(organisations.isActive, true),
      eq(profiles.id, profileId), eq(profiles.accountId, accountId), eq(profiles.role, role),
      eq(profiles.status, 'active'), eq(session.id, proof.id), eq(session.userId, proof.userId),
      gt(session.expiresAt, sql`statement_timestamp()`))).for('share')
  if (!active) throw new AppError('Check your active profile.', 409, 'PROFILE_ENDED')
  const [job] = await tx.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.orgId, orgId))).for('update')
  if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
  const allowed = active.kind === 'personal'
    ? role === 'owner' && active.owner === accountId && job.tradieId === accountId
    : role === 'owner' || role === 'manager' ||
      (job.assignedProfileId ? job.assignedProfileId === profileId : job.tradieId === accountId)
  if (!allowed) throw new AppError('You cannot change this job.', 403, 'FORBIDDEN')
  return job
}
