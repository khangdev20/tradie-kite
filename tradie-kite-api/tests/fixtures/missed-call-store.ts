import { randomUUID } from 'node:crypto'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { sql } from 'drizzle-orm'
import type postgres from 'postgres'
import { z } from 'zod'
import { db, type DbTransaction } from '../../src/config/db'
import { closeAccount } from '../../src/services/account-deletion.service'
import { JobService } from '../../src/services/job.service'
import type { VoiceScope } from '../../src/services/missed-call/eligibility'
import { voiceMessage, type ConfirmedMessage, type VoiceMessage } from '../../src/services/missed-call/message'

const approval = z.object({
  customerId: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  scheduledAt: z.string().datetime({ offset: true }),
}).strict()

type Alert = { type: 'MISSED_CALL_MESSAGE'; messageId: string }
type Push = (scope: VoiceScope, alert: Alert) => Promise<void>
const week = 7 * 86400_000
const audience = ({ orgId, profileId, accountId }: VoiceScope) =>
  sql`org_id = ${orgId} and profile_id = ${profileId} and tradie_id = ${accountId}`

// ADR-0152 rehearsal only. Shadow the three shared tables in a disposable schema.
// Session, membership, customers, job writes and entitlements use actual Core tables.
export async function missedCallStore(owner: postgres.Sql, push: Push, clock = Date.now) {
  if (process.env.NODE_ENV !== 'test') throw Error('Test-only fixture')
  const schema = 'pilot_' + randomUUID().replaceAll('-', '')
  const namespace = owner(schema)
  await owner.begin(async tx => {
    await tx`create schema ${namespace}`
    await tx`set local search_path to ${namespace}, public`
    await tx`create table voice_agent_configs (
      like public.voice_agent_configs including all,
      org_id uuid not null, profile_id uuid not null, session_id text not null,
      pilot_enabled boolean default false not null, verified_line text not null unique
    )`
    await tx`create table call_logs (
      like public.call_logs including all,
      org_id uuid not null, profile_id uuid not null, expires_at timestamptz not null,
      status text not null default 'pending' check (status in ('pending','approved','dismissed','expired')),
      unique (job_id), foreign key (tradie_id) references public.tradies(id) on delete cascade,
      check (transcript is null and recording_url is null and recording_sid is null
        and "from" in ('[hidden]', 'removed') and "to" in ('[hidden]', 'removed'))
    )`
    await tx`create table notifications (
      like public.notifications including all,
      profile_id uuid not null, message_id uuid unique not null references call_logs(id) on delete cascade
    )`
    await tx`alter table notifications alter column type type text using type::text`
    await tx`grant usage on schema ${namespace} to tm_core_runtime`
    await tx`grant select, insert, update, delete on all tables in schema ${namespace} to tm_core_runtime`
  })

  // The fixture binds a single signed-in device to the pilot. Lock the authority
  // rows for the transaction so a revoked session cannot race the final write.
  function scoped<T>(scope: VoiceScope, run: (tx: DbTransaction) => Promise<T>) {
    return withTenant(scope.orgId, () => db.transaction(async tx => {
      await tx.execute(sql`set local search_path to ${sql.identifier(schema)}, public`)
      const [member] = await tx.execute(sql`
        select p.id from voice_agent_configs v
        join organisations o on o.id = v.org_id and o.is_active
        join profiles p on p.id = v.profile_id and p.org_id = o.id and p.status = 'active'
        join tradies t on t.id = p.account_id and t.id = v.tradie_id and t.is_active
        join "session" s on s.id = v.session_id and s.user_id = t.auth_user_id::text
          and s.active_profile_id = p.id and s.expires_at > now()
        where v.org_id = ${scope.orgId} and v.profile_id = ${scope.profileId}
          and v.tradie_id = ${scope.accountId} and v.pilot_enabled
        for share`)
      if (!member) throw Error('Pilot access denied')
      return run(tx)
    }))
  }

  async function save({ scope, providerCallId, message, confirmedAt }: ConfirmedMessage) {
    const parsed = voiceMessage.safeParse(message)
    if (!parsed.success || !/^[A-Za-z0-9_:-]{1,256}$/.test(providerCallId)) throw Error('Invalid message')
    const timestamp = new Date(confirmedAt).toISOString()
    const expires = new Date(confirmedAt + week).toISOString()
    const now = clock()
    if (confirmedAt > now || now >= confirmedAt + week) throw Error('Invalid confirmation time')
    const sid = 'telnyx:' + providerCallId
    const result = await scoped(scope, async tx => {
      const [created] = await tx.execute<{ id: string }>(sql`
        insert into call_logs (org_id, profile_id, tradie_id, call_sid, "from", "to",
          call_started_at, extracted_data, expires_at)
        values (${scope.orgId}, ${scope.profileId}, ${scope.accountId}, ${sid}, '[hidden]', '[hidden]',
          ${timestamp}, ${JSON.stringify(parsed.data)}::json, ${expires})
        on conflict (call_sid) do nothing returning id`)
      if (!created) {
        const [prior] = await tx.execute<{ id: string }>(sql`
          select id from call_logs where call_sid = ${sid} and ${audience(scope)}`)
        if (!prior) throw Error('Pilot access denied')
        return { id: prior.id }
      }
      const alert: Alert = { type: 'MISSED_CALL_MESSAGE', messageId: created.id }
      await tx.execute(sql`
        insert into notifications (org_id, profile_id, tradie_id, message_id, type, title, body, data)
        values (${scope.orgId}, ${scope.profileId}, ${scope.accountId}, ${created.id},
          ${alert.type}, 'Missed call', 'A message is ready to review.', ${JSON.stringify(alert)}::json)`)
      return { id: created.id, alert }
    })
    if (result.alert) {
      try { await push(scope, result.alert) } catch { /* The inbox is already committed. */ }
    }
    return result.id
  }

  function inbox(scope: VoiceScope) {
    return scoped(scope, async tx => {
      const messages = await tx.execute<{ id: string; details: VoiceMessage; read: boolean }>(sql`
        select c.id, c.extracted_data as details, n.is_read as read from call_logs c
        join notifications n on n.message_id = c.id and n.org_id = c.org_id
          and n.profile_id = c.profile_id and n.tradie_id = c.tradie_id
        where c.org_id = ${scope.orgId} and c.profile_id = ${scope.profileId}
          and c.tradie_id = ${scope.accountId} and c.status = 'pending'
          and c.expires_at > ${new Date(clock()).toISOString()} order by c.created_at desc`)
      return { messages, unread: messages.filter(m => !m.read).length }
    })
  }

  function review(scope: VoiceScope, id: string, action: 'read' | 'dismiss' | 'approve', input?: unknown) {
    return scoped(scope, async tx => {
      const [row] = await tx.execute<{ status: string; job_id: string | null; expires_at: string }>(sql`
        select status, job_id, expires_at from call_logs where id = ${id} and ${audience(scope)} for update`)
      if (action === 'approve' && row?.job_id) return row.job_id
      if (!row || row.status !== 'pending' || !(new Date(row.expires_at).getTime() > clock())) {
        throw Error('Message unavailable')
      }
      if (action === 'read') {
        await tx.execute(sql`update notifications set is_read = true, read_at = coalesce(read_at, now())
          where message_id = ${id} and ${audience(scope)}`)
        return null
      }
      let jobId: string | null = null
      if (action === 'approve') {
        const fields = approval.parse(input)
        const [customer] = await tx.execute(sql`select id from customers
          where id = ${fields.customerId} and org_id = ${scope.orgId} for key share`)
        if (!customer) throw Error('Customer unavailable')
        // insertJob claims the slot inside this transaction. No inline customer,
        // external geocoding, booking SMS, transcript or AI-generated schedule.
        const { job } = await JobService.insertJob(tx, scope.accountId,
          { ...fields, source: 'PHONE_CALL' }, scope.orgId, { lat: null, lng: null })
        jobId = job.id
      }
      await tx.execute(sql`update call_logs set status = ${jobId ? 'approved' : 'dismissed'},
        extracted_data = null, processed_at = now(), job_created = ${!!jobId}, job_id = ${jobId}
        where id = ${id} and ${audience(scope)}`)
      await tx.execute(sql`delete from notifications where message_id = ${id} and ${audience(scope)}`)
      return jobId
    })
  }

  // Exercise Core's real cleanup against the shadow tables and only the
  // disposable, signed-in test owner. The HTTP account-control flow stays off.
  function closeFixtureAccount(scope: VoiceScope) {
    return scoped(scope, async tx => {
      const [owner] = await tx.execute<{ auth_id: string }>(sql`
        select t.auth_user_id::text as auth_id from tradies t
        join "session" s on s.user_id = t.auth_user_id::text and s.active_profile_id = ${scope.profileId}
        join organisations o on o.owner_id = t.id and o.kind = 'personal'
        where t.id = ${scope.accountId} and o.id = ${scope.orgId} and t.email like '%@example.test' for update`)
      if (!owner) throw Error('Disposable fixture account required')
      await closeAccount(tx, scope.accountId, owner.auth_id, scope.orgId)
    })
  }

  // Rehearse retention without registering a production worker.
  async function purge() {
    await owner`with expired as (
      update ${namespace}.call_logs c set extracted_data = null, status = 'expired'
      where status = 'pending' and (expires_at <= ${new Date(clock())}
        or not exists (select from public.tradies t where t.id = c.tradie_id and t.is_active))
      returning id
    ) delete from ${namespace}.notifications where message_id in (select id from expired)`
  }

  return {
    save, inbox, review, purge, closeFixtureAccount, namespace,
    close: () => owner`drop schema ${namespace} cascade`,
  }
}
