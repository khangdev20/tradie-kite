import { createHash } from 'node:crypto'
import { trackingSessions } from '../db/schema/location'
import { idempotencyKeys } from '../db/schema/audit'
import { optionalCreateKey } from '../utils/create-key'
import { db } from '../config/db'
import { JobService, type JobStatus } from './job.service'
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

export async function lockJob(tx: DbTransaction, request: FastifyRequest, id: string, mode: 'direct' | 'sync' | 'legacySchedule' = 'direct') {
  const { accountId, profileId, orgId, role } = requireTenant(request)
  const proof = request.authSession
  if (mode === 'direct' && !request.headers['x-expected-profile-id'] && env.JOB_COMMAND_MODE !== 'compat') {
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

type Receipt = { jobId: string; version: number; sessionId?: string; smsSent?: boolean }
type Claim = { id?: string; previous?: Receipt }

function commandScope(kind: 'trip' | 'status', org: string, account: string, profile: string) {
  return `job.${kind}:${org}:${account}:${profile}`
}

// A reconnect can inspect the outcome without calling start-commute. Never issue a
// link or claim a missing key from this read, even when the first request never arrived.
export async function readTripReceipt(request: FastifyRequest, id: string) {
  const key = optionalCreateKey(request.headers['x-trip-command-key'])
  if (!key) return
  const { orgId, accountId, profileId } = requireTenant(request)
  return db.transaction(async tx => {
    const job = await lockJob(tx, request, id)
    if (job.tradieId !== accountId) return null
    const [prior] = await tx.select().from(idempotencyKeys).where(and(
      eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.key, key),
      eq(idempotencyKeys.scope, commandScope('trip', orgId, accountId, profileId)),
      eq(idempotencyKeys.status, 'completed'), gt(idempotencyKeys.expiresAt, new Date())))
    const receipt = prior?.response as Receipt | undefined
    if (receipt?.jobId !== id || !receipt.sessionId) return null
    const [sessionRow] = await tx.select({ active: trackingSessions.isActive }).from(trackingSessions)
      .where(and(eq(trackingSessions.jobId, id), eq(trackingSessions.tradieId, accountId),
        eq(trackingSessions.id, receipt.sessionId)))
    return { appliedVersion: receipt.version, active: !!sessionRow?.active, smsSent: receipt.smsSent ?? null }
  })
}

// Called after membership and target locks and before the version check. Two
// deliveries of the same operation can legitimately see different job versions.
export async function claimCommand(tx: DbTransaction, request: FastifyRequest,
  jobId: string, kind: 'status' | 'trip', target: JobStatus, version: number | undefined, rawKey: unknown,
): Promise<Claim> {
  const key = optionalCreateKey(rawKey)
  if (!key) {
    if (env.JOB_COMMAND_MODE === 'compat') return {}
    throw new AppError('A job command key is required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
  }
  const { orgId, profileId, accountId } = requireTenant(request)
  const scope = commandScope(kind, orgId, accountId, profileId)
  const requestHash = createHash('sha256').update(JSON.stringify([jobId, target, version])).digest('hex')
  const [claim] = await tx.insert(idempotencyKeys).values({
    orgId, scope, key, requestHash, expiresAt: new Date(Date.now() + 30 * 86_400_000),
  }).onConflictDoNothing().returning({ id: idempotencyKeys.id })
  if (claim) return claim
  const [prior] = await tx.select().from(idempotencyKeys).where(and(
    eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key)))
  if (!prior || prior.requestHash !== requestHash) {
    throw new AppError('This key was used for a different change.', 409, 'IDEMPOTENCY_CONFLICT')
  }
  if (prior.expiresAt.getTime() <= Date.now() || prior.status !== 'completed' || !prior.response) {
    throw new AppError('Review the previous change before retrying.', 409, 'JOB_COMMAND_REVIEW')
  }
  return { previous: prior.response as Receipt }
}

export async function recordCommand(tx: DbTransaction | typeof db, claim: Claim, orgId: string, response: Receipt) {
  if (claim.id) await tx.update(idempotencyKeys).set({ status: 'completed', response })
    .where(and(eq(idempotencyKeys.id, claim.id), eq(idempotencyKeys.orgId, orgId)))
}

export async function changeStatus(request: FastifyRequest, id: string, target: JobStatus,
  version: number | undefined, queued?: { key?: string; timestamp?: string; newJob: boolean }) {
  return db.transaction(async tx => {
    const job = await lockJob(tx, request, id, queued ? 'sync' : 'direct')
    const claim = await claimCommand(tx, request, id, 'status', target, version,
      queued ? queued.key : request.headers['idempotency-key'])
    if (claim.previous) return { current: job, receipt: claim.previous, replay: true }
    checkVersion(job.version, version)
    if (version === undefined && queued && !queued.newJob &&
        !(queued.timestamp && job.updatedAt <= new Date(queued.timestamp))) {
      throw new AppError('Review this job.', 409, 'JOB_VERSION_CONFLICT')
    }
    const current = await JobService.transitionStatus(id, job.orgId, target, version, { tx, job })
    const receipt = { jobId: id, version: current.version }
    await recordCommand(tx, claim, job.orgId, receipt)
    return { current, receipt, replay: false }
  })
}
