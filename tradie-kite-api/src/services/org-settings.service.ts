import { and, desc, eq, gte, lt, or, sql } from 'drizzle-orm'
import {
  type ActivityLogEntry,
  type ActivityLogPage,
  type ActivityLogQuery,
  type InvoiceDueDays,
  type OrgSettings,
  type OrgSettingsUpdate,
} from '@tradiemate/contracts'
import { db } from '../config/db'
import { auditLog } from '../db/schema/audit'
import { profiles } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { ABNService } from './abn.service'
import type { ResolvedOrg } from './internal-org.service'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RETENTION_MONTHS = 12 as const

export function normalizeDueDays(value: number | null | undefined): InvoiceDueDays {
  return value === 14 || value === 30 ? value : 7
}

export function activityRetentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now.getTime())
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS)
  return cutoff
}

export function encodeActivityCursor(at: Date, id: string): string {
  return `${at.toISOString()}|${id}`
}

export function decodeActivityCursor(cursor: string): { at: Date; id: string } {
  const parts = cursor.split('|')
  if (parts.length !== 2) {
    throw new AppError('Invalid activity cursor.', 422, 'VALIDATION_ERROR')
  }
  const [iso, id] = parts
  const at = new Date(iso!)
  if (Number.isNaN(at.getTime()) || !id || !UUID_RE.test(id)) {
    throw new AppError('Invalid activity cursor.', 422, 'VALIDATION_ERROR')
  }
  return { at, id }
}

const ACTION_LABELS: Record<string, string> = {
  'settings.invoice_terms_updated': 'Updated default invoice payment terms',
  'invoice.created': 'Created invoice',
  'invoice.issued': 'Issued invoice',
  'invoice.reminded': 'Sent invoice payment reminder',
  'invoice.shared': 'Shared invoice link',
  'quote.created': 'Created quote',
  'quote.updated': 'Updated quote',
  'quote.sent': 'Sent quote',
  'quote.shared': 'Shared quote link',
  'quote.nudge_batch': 'Sent quote follow-up reminders',
  'quote.nudged': 'Sent quote reminder',
  'job.created': 'Created job',
  'job.assigned': 'Assigned job',
  'job.scheduled': 'Scheduled job',
  'customer.created': 'Added customer',
  'customer.notes_updated': 'Updated customer notes',
  'customer.imported': 'Imported customers',
  'review.replied': 'Replied to review',
  'review_settings.updated': 'Updated review request settings',
  'sms_settings.updated': 'Updated missed-call SMS settings',
  'compliance.updated': 'Updated compliance settings',
  'intake_link.rotated': 'Rotated enquiry form link',
  'intake_link.revoked': 'Disabled enquiry form link',
  'price_book.created': 'Added price book item',
  'price_book.updated': 'Updated price book item',
  'price_book.archived': 'Archived price book item',
  'repeat_work.updated': 'Updated repeat work schedule',
  'team.invited': 'Invited team member',
  'team.invite_revoked': 'Revoked pending team invite',
  'team.join_code_rotated': 'Generated new 24-hour team join code',
  'team.join_code_revoked': 'Disabled team join code',
  'team.removed': 'Removed team member',
  'team.role_changed': 'Changed team member role',
}

/**
 * Produces a clean, privacy-safe human summary from an audit row without ever
 * exposing raw changes payloads, secrets, tokens, phone numbers, or emails (ADR-0176).
 */
export function formatActivitySummary(
  action: string,
  entity: string,
  changes: Record<string, unknown> | null | undefined,
): string {
  const base = ACTION_LABELS[action] ?? `${action.replace(/[._]+/g, ' ')} (${entity})`
  if (!changes || typeof changes !== 'object') return base

  if (action === 'settings.invoice_terms_updated') {
    const prev = changes.previousDueDays
    const next = changes.defaultInvoiceDueDays
    if (typeof prev === 'number' && typeof next === 'number') {
      return `Changed default invoice payment terms from ${prev} days to ${next} days`
    }
    if (typeof next === 'number') {
      return `Set default invoice payment terms to ${next} days`
    }
  }

  if (action === 'quote.nudge_batch' && typeof changes.nudged === 'number') {
    return `Sent follow-up reminders for ${changes.nudged} open ${changes.nudged === 1 ? 'quote' : 'quotes'}`
  }

  if (action === 'intake_link.rotated' && typeof changes.version === 'number') {
    return `Rotated enquiry form link (version ${changes.version})`
  }

  if (typeof changes.enabled === 'boolean') {
    return `${base} (${changes.enabled ? 'enabled' : 'disabled'})`
  }

  return base
}

export async function readOrgSettings(org: ResolvedOrg): Promise<OrgSettings> {
  const [row] = await db
    .select({
      id: organisations.id,
      name: organisations.name,
      abn: organisations.abn,
      gstRegistered: organisations.gstRegistered,
      timezone: organisations.timezone,
      publicPhone: organisations.publicPhone,
      publicAddress: organisations.publicAddress,
      defaultInvoiceDueDays: organisations.defaultInvoiceDueDays,
      settingsRevision: organisations.settingsRevision,
    })
    .from(organisations)
    .where(eq(organisations.id, org.orgId))
    .limit(1)

  if (!row) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')

  const abnVerified = Boolean(row.abn && ABNService.validateLuhn(row.abn))
  return {
    orgId: row.id,
    name: row.name,
    abn: row.abn ?? null,
    abnVerified,
    gstRegistered: row.gstRegistered === true,
    timezone: row.timezone ?? 'Australia/Brisbane',
    publicPhone: row.publicPhone ?? null,
    publicAddress: row.publicAddress ?? null,
    defaultInvoiceDueDays: normalizeDueDays(row.defaultInvoiceDueDays),
    settingsRevision: row.settingsRevision,
  }
}

export async function updateOrgSettings(
  org: ResolvedOrg,
  input: OrgSettingsUpdate,
): Promise<{ settings: OrgSettings; previousDueDays: InvoiceDueDays }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        id: organisations.id,
        defaultInvoiceDueDays: organisations.defaultInvoiceDueDays,
        settingsRevision: organisations.settingsRevision,
      })
      .from(organisations)
      .where(eq(organisations.id, org.orgId))
      .limit(1)
      .for('update')

    if (!current) throw new AppError('Organisation not found.', 404, 'ORG_NOT_FOUND')
    if (current.settingsRevision !== input.revision) {
      throw new AppError(
        'Settings changed in another session. Reload to review the latest payment terms.',
        409,
        'SETTINGS_CONFLICT',
      )
    }

    const previousDueDays = normalizeDueDays(current.defaultInvoiceDueDays)
    const [updated] = await tx
      .update(organisations)
      .set({
        defaultInvoiceDueDays: input.defaultInvoiceDueDays,
        settingsRevision: sql`${organisations.settingsRevision} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(organisations.id, org.orgId), eq(organisations.settingsRevision, input.revision)))
      .returning({
        id: organisations.id,
        name: organisations.name,
        abn: organisations.abn,
        gstRegistered: organisations.gstRegistered,
        timezone: organisations.timezone,
        publicPhone: organisations.publicPhone,
        publicAddress: organisations.publicAddress,
        defaultInvoiceDueDays: organisations.defaultInvoiceDueDays,
        settingsRevision: organisations.settingsRevision,
      })

    if (!updated) {
      throw new AppError(
        'Settings changed in another session. Reload to review the latest payment terms.',
        409,
        'SETTINGS_CONFLICT',
      )
    }

    return {
      previousDueDays,
      settings: {
        orgId: updated.id,
        name: updated.name,
        abn: updated.abn ?? null,
        abnVerified: Boolean(updated.abn && ABNService.validateLuhn(updated.abn)),
        gstRegistered: updated.gstRegistered === true,
        timezone: updated.timezone ?? 'Australia/Brisbane',
        publicPhone: updated.publicPhone ?? null,
        publicAddress: updated.publicAddress ?? null,
        defaultInvoiceDueDays: normalizeDueDays(updated.defaultInvoiceDueDays),
        settingsRevision: updated.settingsRevision,
      },
    }
  })
}

export async function listOrgActivity(
  org: ResolvedOrg,
  query: ActivityLogQuery,
  now: Date = new Date(),
): Promise<ActivityLogPage> {
  const limit = query.limit ?? 25
  const cutoff = activityRetentionCutoff(now)
  const decodedCursor = query.cursor ? decodeActivityCursor(query.cursor) : null

  const conditions = [
    eq(auditLog.orgId, org.orgId),
    gte(auditLog.at, cutoff),
  ]

  if (decodedCursor) {
    conditions.push(
      or(
        lt(auditLog.at, decodedCursor.at),
        and(eq(auditLog.at, decodedCursor.at), lt(auditLog.id, decodedCursor.id)),
      )!,
    )
  }

  const [orgRow] = await db
    .select({ timezone: organisations.timezone })
    .from(organisations)
    .where(eq(organisations.id, org.orgId))
    .limit(1)

  const rows = await db
    .select({
      id: auditLog.id,
      at: auditLog.at,
      action: auditLog.action,
      entity: auditLog.entity,
      entityId: auditLog.entityId,
      changes: auditLog.changes,
      source: auditLog.source,
      profileId: auditLog.profileId,
      actorName: profiles.displayName,
      actorRole: profiles.role,
    })
    .from(auditLog)
    .leftJoin(
      profiles,
      and(eq(profiles.id, auditLog.profileId), eq(profiles.orgId, org.orgId)),
    )
    .where(and(...conditions))
    .orderBy(desc(auditLog.at), desc(auditLog.id))
    .limit(limit + 1)

  const hasMore = rows.length > limit
  const pageRows = hasMore ? rows.slice(0, limit) : rows

  const items: ActivityLogEntry[] = pageRows.map((row) => {
    const source = (['app', 'panel', 'website', 'webhook', 'worker'].includes(row.source)
      ? row.source
      : 'panel') as ActivityLogEntry['source']
    const actorName = row.actorName
      ?? (source === 'worker' || source === 'webhook' ? 'System' : row.profileId ? 'Former member' : 'System')
    return {
      id: row.id,
      at: row.at.toISOString(),
      actorName,
      actorRole: row.actorRole ?? null,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId ?? null,
      summary: formatActivitySummary(row.action, row.entity, row.changes),
      source,
      outcome: 'recorded',
    }
  })

  const last = pageRows[pageRows.length - 1]
  const nextCursor = hasMore && last ? encodeActivityCursor(last.at, last.id) : null

  return {
    items,
    nextCursor,
    retentionMonths: RETENTION_MONTHS,
    windowFrom: cutoff.toISOString(),
    timezone: orgRow?.timezone ?? 'Australia/Brisbane',
  }
}
