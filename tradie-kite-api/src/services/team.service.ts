import { createHash, randomBytes } from 'node:crypto'
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import {
  type LicenceStatus,
  type TeamAssignableRole,
  type TeamCreateInviteBody,
  type TeamDirectory,
  type TeamInviteItem,
  type TeamJoinCodeActionBody,
  type TeamJoinCodeResult,
  type TeamRemoveResult,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { session as authSessions } from '../db/schema/better-auth'
import { tradeDocuments } from '../db/schema/documents'
import { jobs } from '../db/schema/jobs'
import { accountBusyTimes, profileDocumentShares, profiles } from '../db/schema/profiles'
import { groupInvitations, organisations, tradieGroupMembers } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { normalizeAustralianPhone } from './auth-otp-limiter'
import type { ResolvedOrg } from './internal-org.service'
import { requirePanelActor } from './panel-create.service'

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const JOIN_CODE_LENGTH = 6
const JOIN_CODE_TTL_MS = 24 * 60 * 60 * 1000
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const EXPIRING_SOON_MS = 60 * 24 * 60 * 60 * 1000

const OPEN_JOB_STATUSES = ['DRAFT', 'UPCOMING', 'COMMUTING', 'ARRIVED', 'IN_PROGRESS'] as const
const HANDOVER_JOB_STATUSES = ['COMMUTING', 'ARRIVED', 'IN_PROGRESS'] as const
const MONITORED_DOC_TYPES = [
  'TRADE_LICENCE',
  'PUBLIC_LIABILITY_INSURANCE',
  'WORKERS_COMPENSATION',
  'WHITE_CARD',
] as const

export function hashTeamSecret(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

export function generateJoinCode(): string {
  const bytes = randomBytes(JOIN_CODE_LENGTH)
  let out = ''
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
    out += JOIN_CODE_ALPHABET[bytes[i]! % JOIN_CODE_ALPHABET.length]
  }
  return out
}

export function maskPhoneEnding(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 4) return null
  return digits.slice(-4)
}

export type SharedDocSnapshot = {
  status: string
  expiresAt: Date | null
}

/**
 * Computes a member's licence/document readiness strictly from shared documents (ADR-0175).
 * Expired or rejected documents block new assignments; documents expiring within 60 days warn.
 */
export function computeMemberLicenceSummary(
  docs: SharedDocSnapshot[],
  now: Date = new Date(),
): {
  licenceStatus: LicenceStatus
  licenceExpiresAt: string | null
  sharedDocCount: number
  expiringSoonCount: number
  expiredCount: number
} {
  if (docs.length === 0) {
    return {
      licenceStatus: 'none_on_file',
      licenceExpiresAt: null,
      sharedDocCount: 0,
      expiringSoonCount: 0,
      expiredCount: 0,
    }
  }

  const nowMs = now.getTime()
  const soonMs = nowMs + EXPIRING_SOON_MS
  let expiredCount = 0
  let expiringSoonCount = 0
  let verifiedValidCount = 0
  let earliestExpiryMs: number | null = null

  for (const doc of docs) {
    const expMs = doc.expiresAt ? doc.expiresAt.getTime() : null
    if (expMs !== null && (earliestExpiryMs === null || expMs < earliestExpiryMs)) {
      earliestExpiryMs = expMs
    }
    const isExpired = doc.status === 'EXPIRED' || doc.status === 'REJECTED' || (expMs !== null && expMs <= nowMs)
    if (isExpired) {
      expiredCount += 1
      continue
    }
    if (doc.status === 'VERIFIED' || doc.status === 'EXPIRING_SOON') {
      verifiedValidCount += 1
      if (doc.status === 'EXPIRING_SOON' || (expMs !== null && expMs <= soonMs)) {
        expiringSoonCount += 1
      }
    }
  }

  let licenceStatus: LicenceStatus
  if (expiredCount > 0 || verifiedValidCount === 0) {
    licenceStatus = 'blocked'
  } else if (expiringSoonCount > 0) {
    licenceStatus = 'expiring'
  } else {
    licenceStatus = 'ok'
  }

  return {
    licenceStatus,
    licenceExpiresAt: earliestExpiryMs !== null ? new Date(earliestExpiryMs).toISOString() : null,
    sharedDocCount: docs.length,
    expiringSoonCount,
    expiredCount,
  }
}

export async function getTeamDirectory(
  org: ResolvedOrg,
  actorProfileId: string,
  now: Date = new Date(),
): Promise<TeamDirectory> {
  return db.transaction(async (tx) => {
    const actor = await requirePanelActor(tx, org, actorProfileId)

    const [orgRow] = await tx
      .select({
        id: organisations.id,
        name: organisations.name,
        ownerId: organisations.ownerId,
        timezone: organisations.timezone,
        seatLimit: organisations.seatLimit,
        joinCodeHash: organisations.joinCodeHash,
        joinCodeExpiresAt: organisations.joinCodeExpiresAt,
        joinCodeVersion: organisations.joinCodeVersion,
      })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)

    if (!orgRow) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')

    const memberRows = await tx
      .select({
        profileId: profiles.id,
        accountId: profiles.accountId,
        displayName: profiles.displayName,
        role: profiles.role,
        createdAt: profiles.createdAt,
        tradeType: tradies.tradeType,
      })
      .from(profiles)
      .innerJoin(tradies, and(eq(tradies.id, profiles.accountId), eq(tradies.isActive, true)))
      .where(and(
        eq(profiles.orgId, org.orgId),
        eq(profiles.status, 'active'),
        isNull(profiles.removedAt),
      ))
      .orderBy(asc(profiles.role), asc(profiles.displayName), asc(profiles.id))

    const profileIds = memberRows.map((m) => m.profileId)

    // Only load shared compliance/licence docs (or owner's own docs); never raw storage paths or OCR.
    const docsByProfile = new Map<string, SharedDocSnapshot[]>()
    if (profileIds.length > 0) {
      const docRows = await tx
        .select({
          profileId: profiles.id,
          status: tradeDocuments.status,
          expiresAt: tradeDocuments.expiresAt,
        })
        .from(profiles)
        .innerJoin(tradeDocuments, eq(tradeDocuments.tradieId, profiles.accountId))
        .leftJoin(
          profileDocumentShares,
          and(
            eq(profileDocumentShares.orgId, org.orgId),
            eq(profileDocumentShares.profileId, profiles.id),
            eq(profileDocumentShares.documentId, tradeDocuments.id),
          ),
        )
        .where(and(
          eq(profiles.orgId, org.orgId),
          inArray(profiles.id, profileIds),
          or(eq(profiles.accountId, orgRow.ownerId), isNotNull(profileDocumentShares.id)),
          inArray(tradeDocuments.docType, [...MONITORED_DOC_TYPES]),
        ))

      for (const row of docRows) {
        const list = docsByProfile.get(row.profileId) ?? []
        list.push({ status: row.status, expiresAt: row.expiresAt })
        docsByProfile.set(row.profileId, list)
      }
    }

    // Count open, in-progress, and this-week jobs per assigned profile.
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    const weekStart = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const jobCounts = new Map<string, { open: number; inProgress: number; week: number }>()
    if (profileIds.length > 0) {
      const openJobRows = await tx
        .select({
          assignedProfileId: jobs.assignedProfileId,
          status: jobs.status,
          scheduledAt: jobs.scheduledAt,
        })
        .from(jobs)
        .where(and(
          eq(jobs.orgId, org.orgId),
          inArray(jobs.assignedProfileId, profileIds),
          inArray(jobs.status, [...OPEN_JOB_STATUSES]),
        ))

      for (const job of openJobRows) {
        if (!job.assignedProfileId) continue
        const bucket = jobCounts.get(job.assignedProfileId) ?? { open: 0, inProgress: 0, week: 0 }
        bucket.open += 1
        if ((HANDOVER_JOB_STATUSES as readonly string[]).includes(job.status)) {
          bucket.inProgress += 1
        }
        if (job.scheduledAt && job.scheduledAt >= weekStart && job.scheduledAt <= weekEnd) {
          bucket.week += 1
        }
        jobCounts.set(job.assignedProfileId, bucket)
      }
    }

    const members = memberRows.map((m) => {
      const lic = computeMemberLicenceSummary(docsByProfile.get(m.profileId) ?? [], now)
      const counts = jobCounts.get(m.profileId) ?? { open: 0, inProgress: 0, week: 0 }
      return {
        profileId: m.profileId,
        displayName: m.displayName,
        role: m.role,
        tradeType: m.tradeType ?? null,
        ...lic,
        jobsThisWeek: counts.week,
        openJobsCount: counts.open,
        inProgressJobsCount: counts.inProgress,
        joinedAt: m.createdAt.toISOString(),
        isSelf: m.profileId === actorProfileId,
      }
    })

    // Invites and Join Code metadata are strictly Owner-only (ADR-0175).
    let invites: TeamInviteItem[] = []
    let joinCode: TeamDirectory['joinCode'] = null

    if (actor.role === 'owner') {
      const inviteRows = await tx
        .select({
          id: groupInvitations.id,
          displayName: groupInvitations.displayName,
          phone: groupInvitations.phone,
          role: groupInvitations.role,
          expiresAt: groupInvitations.expiresAt,
          createdAt: groupInvitations.createdAt,
        })
        .from(groupInvitations)
        .where(and(
          eq(groupInvitations.groupId, org.orgId),
          eq(groupInvitations.status, 'PENDING'),
          isNull(groupInvitations.revokedAt),
          gt(groupInvitations.expiresAt, now),
        ))
        .orderBy(desc(groupInvitations.createdAt))

      invites = inviteRows.map((inv) => ({
        id: inv.id,
        displayName: inv.displayName ?? null,
        phoneEnding: maskPhoneEnding(inv.phone),
        role: inv.role === 'manager' ? 'manager' : 'tradie',
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
      }))

      const codeActive = Boolean(
        orgRow.joinCodeHash && orgRow.joinCodeExpiresAt && orgRow.joinCodeExpiresAt.getTime() > now.getTime(),
      )
      joinCode = {
        active: codeActive,
        expiresAt: codeActive && orgRow.joinCodeExpiresAt ? orgRow.joinCodeExpiresAt.toISOString() : null,
        version: orgRow.joinCodeVersion,
      }
    }

    return {
      orgId: orgRow.id,
      orgName: orgRow.name,
      timezone: orgRow.timezone ?? 'Australia/Brisbane',
      seatLimit: orgRow.seatLimit ?? null,
      activeCount: members.length,
      members,
      invites,
      joinCode,
    }
  })
}

export async function createTeamInvite(
  org: ResolvedOrg,
  actorProfileId: string,
  body: TeamCreateInviteBody,
  now: Date = new Date(),
): Promise<TeamInviteItem> {
  const normalizedPhone = normalizeAustralianPhone(body.phone)
  if (!normalizedPhone) {
    throw new AppError('Enter a valid Australian mobile number (e.g. 0412 345 678).', 422, 'INVALID_PHONE_NUMBER')
  }

  return db.transaction(async (tx) => {
    const actor = await requirePanelActor(tx, org, actorProfileId)
    if (actor.role !== 'owner') {
      throw new AppError('Only the business owner can invite team members.', 403, 'FORBIDDEN_ROLE')
    }

    const [orgRow] = await tx
      .select({ id: organisations.id, seatLimit: organisations.seatLimit })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)
      .for('update')

    if (!orgRow) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')

    if (orgRow.seatLimit !== null) {
      const [active] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(and(eq(profiles.orgId, org.orgId), eq(profiles.status, 'active'), isNull(profiles.removedAt)))
      const [pending] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(groupInvitations)
        .where(and(
          eq(groupInvitations.groupId, org.orgId),
          eq(groupInvitations.status, 'PENDING'),
          isNull(groupInvitations.revokedAt),
          gt(groupInvitations.expiresAt, now),
        ))
      if ((active?.count ?? 0) + (pending?.count ?? 0) >= orgRow.seatLimit) {
        throw new AppError(
          `Team seat limit (${orgRow.seatLimit}) reached. Revoke a pending invite or remove a member first.`,
          409,
          'SEAT_LIMIT_REACHED',
        )
      }
    }

    // Revoke any previous pending invite for the same phone in this org (one active link at a time).
    await tx
      .update(groupInvitations)
      .set({ revokedAt: now, status: 'EXPIRED' })
      .where(and(
        eq(groupInvitations.groupId, org.orgId),
        eq(groupInvitations.phone, normalizedPhone),
        eq(groupInvitations.status, 'PENDING'),
        isNull(groupInvitations.revokedAt),
      ))

    const rawToken = randomBytes(32).toString('hex')
    const tokenHash = hashTeamSecret(rawToken)
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS)

    const [created] = await tx
      .insert(groupInvitations)
      .values({
        groupId: org.orgId,
        invitedBy: actor.accountId,
        phone: normalizedPhone,
        displayName: body.displayName?.trim() || null,
        role: body.role,
        status: 'PENDING',
        token: tokenHash,
        expiresAt,
      })
      .returning({
        id: groupInvitations.id,
        displayName: groupInvitations.displayName,
        phone: groupInvitations.phone,
        role: groupInvitations.role,
        expiresAt: groupInvitations.expiresAt,
        createdAt: groupInvitations.createdAt,
      })

    if (!created) throw new AppError('Could not create team invitation.', 500, 'INVITE_FAILED')

    return {
      id: created.id,
      displayName: created.displayName ?? null,
      phoneEnding: maskPhoneEnding(created.phone),
      role: created.role === 'manager' ? 'manager' : 'tradie',
      expiresAt: created.expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    }
  })
}

export async function revokeTeamInvite(
  org: ResolvedOrg,
  inviteId: string,
  now: Date = new Date(),
): Promise<{ ok: true }> {
  const [updated] = await db
    .update(groupInvitations)
    .set({ revokedAt: now, status: 'EXPIRED' })
    .where(and(
      eq(groupInvitations.id, inviteId),
      eq(groupInvitations.groupId, org.orgId),
      eq(groupInvitations.status, 'PENDING'),
      isNull(groupInvitations.revokedAt),
    ))
    .returning({ id: groupInvitations.id })

  if (!updated) {
    throw new AppError('Invitation not found or already closed.', 404, 'INVITE_NOT_FOUND')
  }
  return { ok: true }
}

export async function changeTeamJoinCode(
  org: ResolvedOrg,
  body: TeamJoinCodeActionBody,
  now: Date = new Date(),
): Promise<TeamJoinCodeResult> {
  return db.transaction(async (tx) => {
    const [orgRow] = await tx
      .select({ id: organisations.id, joinCodeVersion: organisations.joinCodeVersion })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)
      .for('update')

    if (!orgRow) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')

    const nextVersion = orgRow.joinCodeVersion + 1
    if (body.action === 'revoke') {
      await tx
        .update(organisations)
        .set({
          joinCodeHash: null,
          joinCodeExpiresAt: null,
          joinCodeVersion: nextVersion,
          updatedAt: now,
        })
        .where(eq(organisations.id, org.orgId))

      return { active: false, code: null, expiresAt: null, version: nextVersion }
    }

    const plainCode = generateJoinCode()
    const expiresAt = new Date(now.getTime() + JOIN_CODE_TTL_MS)
    await tx
      .update(organisations)
      .set({
        joinCodeHash: hashTeamSecret(`${org.orgId}:${plainCode}`),
        joinCodeExpiresAt: expiresAt,
        joinCodeVersion: nextVersion,
        updatedAt: now,
      })
      .where(eq(organisations.id, org.orgId))

    return {
      active: true,
      code: plainCode,
      expiresAt: expiresAt.toISOString(),
      version: nextVersion,
    }
  })
}

export async function changeTeamMemberRole(
  org: ResolvedOrg,
  actorProfileId: string,
  targetProfileId: string,
  nextRole: TeamAssignableRole,
  now: Date = new Date(),
): Promise<{ ok: true }> {
  return db.transaction(async (tx) => {
    if (actorProfileId === targetProfileId) {
      throw new AppError('You cannot change your own role here.', 409, 'OWNER_ROLE_PROTECTED')
    }

    const [target] = await tx
      .select({ id: profiles.id, accountId: profiles.accountId, role: profiles.role, status: profiles.status })
      .from(profiles)
      .where(and(eq(profiles.id, targetProfileId), eq(profiles.orgId, org.orgId), isNull(profiles.removedAt)))
      .limit(1)
      .for('update')

    if (!target || target.status !== 'active') {
      throw new AppError('Team member not found.', 404, 'MEMBER_NOT_FOUND')
    }
    if (target.role === 'owner') {
      throw new AppError('Owner role cannot be downgraded here.', 409, 'OWNER_ROLE_PROTECTED')
    }

    await tx
      .update(profiles)
      .set({ role: nextRole, updatedAt: now })
      .where(and(eq(profiles.id, targetProfileId), eq(profiles.orgId, org.orgId)))

    await tx
      .update(tradieGroupMembers)
      .set({ role: nextRole === 'manager' ? 'ADMIN' : 'MEMBER' })
      .where(and(
        eq(tradieGroupMembers.groupId, org.orgId),
        eq(tradieGroupMembers.tradieId, target.accountId),
      ))

    return { ok: true }
  })
}

export async function removeTeamMember(
  org: ResolvedOrg,
  actorProfileId: string,
  targetProfileId: string,
  now: Date = new Date(),
): Promise<TeamRemoveResult> {
  return db.transaction(async (tx) => {
    if (actorProfileId === targetProfileId) {
      throw new AppError('You cannot remove yourself from the organisation here.', 409, 'CANNOT_REMOVE_SELF')
    }

    const [target] = await tx
      .select({
        id: profiles.id,
        accountId: profiles.accountId,
        role: profiles.role,
        status: profiles.status,
      })
      .from(profiles)
      .where(and(eq(profiles.id, targetProfileId), eq(profiles.orgId, org.orgId), isNull(profiles.removedAt)))
      .limit(1)
      .for('update')

    if (!target || target.status !== 'active') {
      throw new AppError('Team member not found or already removed.', 404, 'MEMBER_NOT_FOUND')
    }

    if (target.role === 'owner') {
      const [ownerCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(profiles)
        .where(and(
          eq(profiles.orgId, org.orgId),
          eq(profiles.role, 'owner'),
          eq(profiles.status, 'active'),
          isNull(profiles.removedAt),
        ))
      if ((ownerCount?.count ?? 0) <= 1) {
        throw new AppError('At least one active business owner is required.', 409, 'LAST_OWNER_REQUIRED')
      }
    }

    // 1. Mark profile removed (keeps historical record intact).
    await tx
      .update(profiles)
      .set({ status: 'removed', removedAt: now, updatedAt: now })
      .where(and(eq(profiles.id, target.id), eq(profiles.orgId, org.orgId)))

    // 2. Remove legacy group membership row for compatibility.
    await tx
      .delete(tradieGroupMembers)
      .where(and(
        eq(tradieGroupMembers.groupId, org.orgId),
        eq(tradieGroupMembers.tradieId, target.accountId),
      ))

    // 3. Revoke sessions scoped to the removed profile (other organisations remain untouched).
    const revokedSessions = await tx
      .delete(authSessions)
      .where(eq(authSessions.activeProfileId, target.id))
      .returning({ id: authSessions.id })

    // 4. Unassign open jobs in this org while keeping job IDs, schedules, and history intact.
    const unassignedJobs = await tx
      .update(jobs)
      .set({
        assignedProfileId: null,
        version: sql`${jobs.version} + 1`,
        updatedAt: now,
      })
      .where(and(
        eq(jobs.orgId, org.orgId),
        eq(jobs.assignedProfileId, target.id),
        inArray(jobs.status, [...OPEN_JOB_STATUSES]),
      ))
      .returning({ id: jobs.id, status: jobs.status })

    const handoverInProgressCount = unassignedJobs.filter((j) =>
      (HANDOVER_JOB_STATUSES as readonly string[]).includes(j.status),
    ).length

    // 5. Release future cross-org busy times belonging to this organisation.
    await tx
      .delete(accountBusyTimes)
      .where(and(
        eq(accountBusyTimes.sourceOrgId, org.orgId),
        eq(accountBusyTimes.accountId, target.accountId),
        or(gt(accountBusyTimes.endsAt, now), lte(accountBusyTimes.startsAt, now)),
      ))

    return {
      ok: true,
      unassignedCount: unassignedJobs.length,
      handoverInProgressCount,
      revokedSessionsCount: revokedSessions.length,
    }
  })
}
