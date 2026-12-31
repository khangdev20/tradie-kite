import { randomBytes, timingSafeEqual } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { OrgIntakeLink, ResolveIntakeLinkResponse } from '@tradiemate/contracts'
import { db } from '../config/db'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import type { ResolvedOrg } from './internal-org.service'

function toDto(row: {
  intakeEnabled: boolean
  intakeKey: string | null
  intakeKeyVersion: number
  intakeKeyRotatedAt: Date | null
}): OrgIntakeLink {
  return {
    enabled: row.intakeEnabled && Boolean(row.intakeKey),
    key: row.intakeEnabled ? row.intakeKey : null,
    version: row.intakeKeyVersion,
    rotatedAt: row.intakeKeyRotatedAt ? row.intakeKeyRotatedAt.toISOString() : null,
  }
}

export class OrgIntakeLinkService {
  static async get(org: ResolvedOrg): Promise<OrgIntakeLink> {
    const [row] = await db
      .select({
        intakeEnabled: organisations.intakeEnabled,
        intakeKey: organisations.intakeKey,
        intakeKeyVersion: organisations.intakeKeyVersion,
        intakeKeyRotatedAt: organisations.intakeKeyRotatedAt,
      })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)
    if (!row) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    return toDto(row)
  }

  static async rotate(org: ResolvedOrg): Promise<OrgIntakeLink> {
    // 24 random bytes -> 32 URL-safe chars (192 bits of entropy). Never log this key.
    const key = randomBytes(24).toString('base64url')
    const now = new Date()
    const [row] = await db
      .update(organisations)
      .set({
        intakeEnabled: true,
        intakeKey: key,
        intakeKeyVersion: sql`${organisations.intakeKeyVersion} + 1`,
        intakeKeyRotatedAt: now,
        updatedAt: now,
      })
      .where(eq(organisations.id, org.orgId))
      .returning({
        intakeEnabled: organisations.intakeEnabled,
        intakeKey: organisations.intakeKey,
        intakeKeyVersion: organisations.intakeKeyVersion,
        intakeKeyRotatedAt: organisations.intakeKeyRotatedAt,
      })
    if (!row) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    return toDto(row)
  }

  static async revoke(org: ResolvedOrg): Promise<OrgIntakeLink> {
    const now = new Date()
    const [row] = await db
      .update(organisations)
      .set({
        intakeEnabled: false,
        intakeKey: null,
        intakeKeyVersion: sql`${organisations.intakeKeyVersion} + 1`,
        intakeKeyRotatedAt: now,
        updatedAt: now,
      })
      .where(eq(organisations.id, org.orgId))
      .returning({
        intakeEnabled: organisations.intakeEnabled,
        intakeKey: organisations.intakeKey,
        intakeKeyVersion: organisations.intakeKeyVersion,
        intakeKeyRotatedAt: organisations.intakeKeyRotatedAt,
      })
    if (!row) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    return toDto(row)
  }

  static async resolve(rawKey: string): Promise<ResolveIntakeLinkResponse> {
    const key = rawKey.trim()
    if (key.length < 16 || key.length > 128) {
      throw new AppError('Request link is unavailable.', 404, 'INTAKE_LINK_UNAVAILABLE')
    }

    const [row] = await db
      .select({
        orgId: organisations.id,
        orgName: organisations.name,
        intakeKey: organisations.intakeKey,
        intakeKeyVersion: organisations.intakeKeyVersion,
        intakeEnabled: organisations.intakeEnabled,
        orgActive: organisations.isActive,
        ownerActive: tradies.isActive,
      })
      .from(organisations)
      .innerJoin(tradies, eq(organisations.ownerId, tradies.id))
      .where(and(eq(organisations.intakeKey, key), eq(organisations.intakeEnabled, true)))
      .limit(1)

    if (!row || !row.intakeKey || !row.intakeEnabled || !row.orgActive || !row.ownerActive || row.intakeKeyVersion < 1) {
      throw new AppError('Request link is unavailable.', 404, 'INTAKE_LINK_UNAVAILABLE')
    }

    const a = Buffer.from(row.intakeKey)
    const b = Buffer.from(key)
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError('Request link is unavailable.', 404, 'INTAKE_LINK_UNAVAILABLE')
    }

    return {
      orgId: row.orgId,
      orgName: row.orgName,
      version: row.intakeKeyVersion,
    }
  }
}
