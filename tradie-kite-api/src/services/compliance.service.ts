import { and, asc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import {
  complianceListSchema, publicComplianceSchema, type ComplianceResult, type ComplianceWrite,
  type PublicCompliance,
} from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { customerWebOrigin } from '../config/integrations'
import { customerLinkTokens as links } from '../db/schema/customer-links'
import { tradeDocuments as documents } from '../db/schema/documents'
import { profiles, profileDocumentShares as shares } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'
import { issueDocumentLink, resolveDocumentLink } from './customer-link.service'
import { InternalAuditService, InternalIdempotency } from './internal-audit.service'
import type { ResolvedOrg } from './internal-org.service'
import { panelWriteIntent, requirePanelActor, type PanelWriteContext } from './panel-create.service'

const unavailable = () => new AppError('This compliance profile is unavailable.', 404, 'COMPLIANCE_UNAVAILABLE')
const businessOwner = alias(tradies, 'business_owner')
const labels = {
  TRADE_LICENCE: 'Trade licence',
  PUBLIC_LIABILITY_INSURANCE: 'Public liability insurance',
  WORKERS_COMPENSATION: 'Workers compensation',
  WHITE_CARD: 'White card',
}

function maskedNumber(value: string | null) {
  const number = value?.replace(/[^a-zA-Z0-9]/g, '')
  if (!number) return null
  return number.length <= 4 ? 'Masked' : '**** ' + number.slice(-4)
}

// Never load storage paths, OCR, photos, contact fields or a member's unshared documents.
async function projection(tx: DbTransaction, orgId: string, profileId?: string) {
  const people = await tx.select({
    profileId: profiles.id, holder: profiles.displayName, businessName: organisations.name,
    abn: organisations.abn, timezone: organisations.timezone,
    expiresAt: links.expiresAt, fingerprint: links.tokenHash,
  }).from(profiles)
    .innerJoin(organisations, and(eq(organisations.id, profiles.orgId), eq(organisations.isActive, true)))
    .innerJoin(businessOwner, and(eq(businessOwner.id, organisations.ownerId), eq(businessOwner.isActive, true)))
    .innerJoin(tradies, and(eq(tradies.id, profiles.accountId), eq(tradies.isActive, true)))
    .leftJoin(links, and(eq(links.orgId, orgId), eq(links.profileId, profiles.id), eq(links.purpose, 'compliance'),
      isNull(links.revokedAt), sql`${links.expiresAt} > clock_timestamp()`))
    .where(and(eq(profiles.orgId, orgId), eq(profiles.status, 'active'), isNull(profiles.removedAt),
      profileId ? eq(profiles.id, profileId) : undefined))
    .orderBy(asc(profiles.displayName), asc(profiles.id))

  const records = new Map<string, PublicCompliance['documents']>()
  if (people.length) {
    const rows = await tx.select({
      id: profiles.id, type: documents.docType, issuer: documents.issuingAuthority,
      number: documents.docNumber, expiry: documents.expiresAt,
    }).from(profiles)
      .innerJoin(organisations, eq(organisations.id, profiles.orgId))
      .innerJoin(documents, eq(documents.tradieId, profiles.accountId))
      .leftJoin(shares, and(eq(shares.orgId, orgId), eq(shares.profileId, profiles.id), eq(shares.documentId, documents.id)))
      .where(and(eq(profiles.orgId, orgId), inArray(profiles.id, people.map(p => p.profileId)),
        or(eq(profiles.accountId, organisations.ownerId), isNotNull(shares.id)),
        eq(documents.status, 'VERIFIED'), sql`${documents.expiresAt} > clock_timestamp()`,
        inArray(documents.docType, ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE', 'WORKERS_COMPENSATION', 'WHITE_CARD'])))
      .orderBy(asc(documents.docType), asc(documents.expiresAt), asc(documents.id))
    for (const row of rows) {
      if (!row.expiry || !(row.type in labels)) continue
      const list = records.get(row.id) ?? []
      list.push({ label: labels[row.type as keyof typeof labels], issuer: row.issuer,
        number: maskedNumber(row.number), expiresAt: row.expiry.toISOString() })
      records.set(row.id, list)
    }
  }
  return people.map(({ fingerprint, expiresAt, ...person }) => {
    const data = { ...person, timezone: person.timezone ?? 'Australia/Brisbane',
      documents: records.get(person.profileId) ?? [], linkExpiresAt: expiresAt?.toISOString() ?? null }
    return { ...data, revision: InternalIdempotency.hashRequest([data, fingerprint]) }
  })
}

export function listCompliance(org: ResolvedOrg, actorId: string) {
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, actorId)
    return complianceListSchema.parse({ profiles: await projection(tx, org.orgId, actor.role === 'owner' ? undefined : actorId) })
  })
}

export function changeCompliance(org: ResolvedOrg, ctx: PanelWriteContext, profileId: string, input: ComplianceWrite) {
  const { orgId } = org
  const intent = panelWriteIntent(orgId, ctx, 'compliance', { profileId, ...input })
  return db.transaction(async (tx): Promise<ComplianceResult> => {
    const actor = await requirePanelActor(tx, org, ctx.profileId)
    if (actor.role !== 'owner' && profileId !== ctx.profileId) throw unavailable()
    if (await intent.claim(tx)) {
      if (input.action === 'revoke') return { action: 'revoke' }
      throw new AppError('The link was already created.', 409, 'LINK_ALREADY_ISSUED')
    }
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'compliance:' + orgId + ':' + profileId}, 0))`)
    const [record] = await projection(tx, orgId, profileId)
    if (!record) throw unavailable()
    if (input.revision !== record.revision)
      throw new AppError('Review the updated credentials.', 409, 'COMPLIANCE_CHANGED')
    await tx.update(links).set({ revokedAt: new Date() }).where(and(eq(links.orgId, orgId),
      eq(links.profileId, profileId), eq(links.purpose, 'compliance'), isNull(links.revokedAt)))
    let result: ComplianceResult = { action: 'revoke' }
    if (input.action === 'issue') {
      if (!record.documents.length) throw unavailable()
      const url = new URL('/compliance', customerWebOrigin())
      const issued = await issueDocumentLink(tx, orgId, profileId, 'compliance', new Date(Date.now() + input.days * 86400000))
      url.hash = issued.token
      result = { action: 'issue', url: url.href, expiresAt: issued.expiresAt.toISOString() }
    }
    await InternalAuditService.write({ orgId, profileId: ctx.profileId, accountId: actor.accountId,
      action: input.action === 'issue' ? 'compliance.issued' : 'compliance.revoked', entity: 'profile', entityId: profileId,
      requestId: ctx.requestId, changes: { count: record.documents.length, days: input.action === 'issue' ? input.days : null } }, tx)
    await intent.complete(tx, { action: input.action })
    return result
  })
}

export async function readCompliance(token: unknown) {
  const link = await resolveDocumentLink(token, 'compliance')
  if (!link) throw unavailable()
  return withTenant(link.orgId, () => db.transaction(async tx => {
    const [record] = await projection(tx, link.orgId, link.targetId)
    if (!record?.documents.length) throw unavailable()
    const [live] = await tx.select({ valid: links.expiresAt }).from(links)
      .where(and(eq(links.orgId, link.orgId), eq(links.profileId, link.targetId), eq(links.purpose, 'compliance'),
        eq(links.tokenHash, link.hash), isNull(links.revokedAt), gt(links.expiresAt, sql`clock_timestamp()`))).for('share')
    if (!live) throw unavailable()
    return publicComplianceSchema.parse(record)
  }))
}
