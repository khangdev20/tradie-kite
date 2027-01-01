import { and, eq } from 'drizzle-orm'
import { smsSettingsSchema, type SmsSettings, type SmsSettingsWrite } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../../config/db'
import { env } from '../../config/env'
import { organisations as orgs } from '../../db/schema/teams'
import { tradies } from '../../db/schema/tradies'
import { AppError } from '../../utils/errors'
import { InternalAuditService } from '../internal-audit.service'
import type { ResolvedOrg } from '../internal-org.service'
import { panelWriteIntent, requirePanelActor, requirePanelOwner, type PanelWriteContext } from '../panel-create.service'
import { keys, lines, origin } from './config'
import { readable } from './preferences'

export async function configuration(tx: DbTransaction, orgId: string, lock = false) {
  const query = tx.select({
    name: orgs.name, enabledAt: orgs.missedCallSmsEnabledAt, revision: orgs.missedCallSmsRevision,
    link: orgs.intakeKey, linkEnabled: orgs.intakeEnabled, version: orgs.intakeKeyVersion, timezone: orgs.timezone,
  }).from(orgs).innerJoin(tradies, eq(tradies.id, orgs.ownerId)).where(and(
    eq(orgs.id, orgId), eq(orgs.isActive, true), eq(tradies.isActive, true),
  ))
  const [row] = await (lock ? query.for('share') : query)
  if (!row) throw new AppError('Business unavailable.', 403, 'ORG_INACTIVE')
  const line = lines().find(l => l.orgId === orgId)
  const panel = origin(env.BUSINESS_PANEL_URL)
  let reason: SmsSettings['reason'] = null
  if (env.SMS_TEXT_BACK_ENABLED !== 'true') reason = 'paused'
  else if (!panel || !line?.verified || !line.optOutVerified || !line.historyReviewed ||
    !origin(env.SMS_WEBHOOK_ORIGIN) || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_ACCOUNT_SID ||
    !row.name.trim() || row.name.length > 100 || /[\r\n]/.test(row.name)) reason = 'configuration'
  else if (!row.linkEnabled || !row.link || row.version < 1) reason = 'request_link'
  else if (!row.timezone || !Intl.supportedValuesOf('timeZone').includes(row.timezone)) reason = 'timezone'
  else {
    try {
      if (!keys().length || !await readable(tx, orgId)) reason = 'preferences'
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'SMS_UNAVAILABLE') throw error
      reason = 'preferences'
    }
  }
  const settings: SmsSettings = {
    enabled: !!row.enabledAt, active: !!row.enabledAt && !reason, revision: row.revision,
    timezone: row.timezone, reason, oneWay: !!line?.senderId,
  }
  return { ...row, line, panel, settings }
}

export function readSmsSettings(org: ResolvedOrg, profileId: string) {
  return db.transaction(async tx => {
    await requirePanelActor(tx, org, profileId)
    return (await configuration(tx, org.orgId)).settings
  })
}

export function changeSmsSettings(org: ResolvedOrg, ctx: PanelWriteContext, body: SmsSettingsWrite) {
  const { orgId } = org
  const intent = panelWriteIntent(orgId, ctx, 'missed_call_sms.settings', body)
  return db.transaction(async tx => {
    await tx.select({ id: orgs.id }).from(orgs).where(eq(orgs.id, orgId)).for('update')
    const owner = await requirePanelOwner(tx, org, ctx.profileId)
    const previous = await intent.claim(tx)
    if (previous) return smsSettingsSchema.parse(previous.response)
    const before = (await configuration(tx, orgId)).settings
    if (body.revision !== before.revision) {
      throw new AppError('Settings changed. Refresh before saving.', 409, 'VERSION_CONFLICT')
    }
    if (body.enabled && before.reason) {
      throw new AppError('Text-back is not available for this business.', 409, 'SMS_NOT_READY')
    }
    await tx.update(orgs).set({
      missedCallSmsEnabledAt: body.enabled ? new Date() : null,
      missedCallSmsRevision: before.revision + 1, updatedAt: new Date(),
    }).where(eq(orgs.id, orgId))
    const settings = (await configuration(tx, orgId)).settings
    await InternalAuditService.write({ orgId, entity: 'organisation', entityId: orgId,
      requestId: ctx.requestId, profileId: ctx.profileId, accountId: owner.accountId, action: 'sms.text_back_changed',
      changes: { enabled: settings.enabled, revision: settings.revision } }, tx)
    await intent.complete(tx, settings)
    return settings
  })
}
