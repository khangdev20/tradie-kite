import { createHash } from 'node:crypto'
import { and, desc, eq, gt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { missedCallsSchema } from '@tradiemate/contracts'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { db } from '../../config/db'
import { callLogs } from '../../db/schema/calls'
import { profiles } from '../../db/schema/profiles'
import { AppError } from '../../utils/errors'
import type { ResolvedOrg } from '../internal-org.service'
import { configuration } from '../sms/settings'
import { requirePanelActor } from '../panel-create.service'
import { voiceMessage, type ConfirmedMessage } from './message'

const envelope = z.object({
  kind: z.literal('confirmed-v1'), orgId: z.string().uuid(), profileId: z.string().uuid(), message: voiceMessage,
}).strict()

// ADR-0152 session.save only runs after read-back and explicit keypad confirmation.
// Do not connect this sink to raw provider events or the ADR-0170 direct-line test.
export function saveConfirmedMessage(input: ConfirmedMessage) {
  const { orgId, profileId, accountId } = input.scope
  const data = envelope.parse({ kind: 'confirmed-v1', orgId, profileId, message: input.message })
  const callSid = 'confirmed:' + createHash('sha256').update(JSON.stringify([orgId, profileId, input.providerCallId])).digest('hex')
  return withTenant(orgId, () => db.transaction(async tx => {
    const [profile] = await tx.select({ id: profiles.id }).from(profiles).where(and(
      eq(profiles.id, profileId), eq(profiles.orgId, orgId), eq(profiles.accountId, accountId), eq(profiles.status, 'active'),
    )).for('share')
    if (!profile) throw new AppError('Voice profile unavailable.', 403, 'FORBIDDEN_ROLE')
    const when = new Date(input.confirmedAt)
    await tx.insert(callLogs).values({
      tradieId: accountId, callSid, from: '[hidden]', to: '[hidden]',
      callStartedAt: when, processedAt: when, extractedData: data,
    }).onConflictDoNothing({ target: callLogs.callSid })
    const [row] = await tx.select({ id: callLogs.id }).from(callLogs)
      .where(and(eq(callLogs.callSid, callSid), eq(callLogs.tradieId, accountId)))
    return row.id
  }))
}

const confirmed = sql`${callLogs.callSid} like 'confirmed:%' and ${callLogs.extractedData}->>'kind' = 'confirmed-v1'`
const cutoff = sql`now() - interval '7 days'`

export function expireCallMessages() {
  return db.update(callLogs).set({ extractedData: null }).where(and(confirmed, sql`${callLogs.processedAt} <= ${cutoff}`))
}

// Only acknowledge after the Panel has durably copied the reviewed request into the org inbox.
export function archiveCall(org: ResolvedOrg, profileId: string, id: string) {
  return db.transaction(async tx => {
    const actor = await requirePanelActor(tx, org, profileId)
    await tx.update(callLogs).set({ extractedData: null }).where(and(
      confirmed, eq(callLogs.id, id), eq(callLogs.tradieId, actor.accountId),
      sql`${callLogs.extractedData}->>'orgId' = ${org.orgId}`,
      sql`${callLogs.extractedData}->>'profileId' = ${profileId}`,
    ))
    return { id }
  })
}

export function listConfirmedCalls(org: ResolvedOrg, profileId: string, id?: string) {
  return db.transaction(async tx => {
    await requirePanelActor(tx, org, profileId)
    const messages = await tx.select({
      id: callLogs.id, data: callLogs.extractedData, time: callLogs.processedAt,
    }).from(callLogs).innerJoin(profiles, and(
      eq(profiles.accountId, callLogs.tradieId), eq(profiles.orgId, org.orgId),
      sql`${profiles.id}::text = ${callLogs.extractedData}->>'profileId'`,
    )).where(and(
      sql`${callLogs.extractedData}->>'orgId' = ${org.orgId}`,
      confirmed, eq(profiles.id, profileId), gt(callLogs.processedAt, cutoff), id ? eq(callLogs.id, id) : undefined,
    )).orderBy(desc(callLogs.processedAt), desc(callLogs.id)).limit(100)
    const { settings } = await configuration(tx, org.orgId)
    return missedCallsSchema.parse({ textBackEnabled: settings.active, items: messages.flatMap(row => {
      const checked = envelope.safeParse(row.data)
      if (!checked.success || !row.time) return []
      const m = checked.data.message
      return [{ id: row.id, confirmedAt: row.time.toISOString(), name: m.name, phone: m.callback,
        message: m.request, preferredTime: m.preferredTime, suburb: m.suburb }]
    }) })
  })
}
