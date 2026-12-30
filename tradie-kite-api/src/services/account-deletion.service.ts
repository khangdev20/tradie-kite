import { sql } from 'drizzle-orm'
import type { DbTransaction } from '../config/db'
import { normalizeR2Key } from '../config/r2'
import { AppError } from '../utils/errors'

/** Caller holds the account and session locks. No network I/O in this transaction. */
export async function closeAccount(tx: DbTransaction, id: string, authId: string, personalId: string) {
  const owned = await tx.execute<{ id: string }>(sql`select id from organisations
    where owner_id = ${id} order by id for update`)
  const [shared] = await tx.execute(sql`select 1 from organisations o where owner_id = ${id} and (
    exists (select from profiles p where p.org_id=o.id and p.account_id <> ${id} and p.status <> 'removed')
    or exists (select from tradie_group_members m where m.group_id=o.id and m.tradie_id <> ${id}))`)
  if (shared) throw new AppError('Transfer ownership or close the organisation before deleting your account.', 409, 'ORG_HANDOVER_REQUIRED')

  const docs = await tx.execute<{ ref: string | null }>(sql`select coalesce(storage_path,storage_url) as ref
    from trade_documents where tradie_id = ${id} for update`)
  if (docs.some(doc => doc.ref && !normalizeR2Key(doc.ref)?.startsWith(`documents/${id}/`))) {
    throw new AppError('A legacy document needs support review before deletion.', 409, 'DOCUMENT_REVIEW_REQUIRED')
  }

  const profiles = await tx.execute<{ org_id: string; id: string }>(sql`select org_id,id from profiles
    where account_id = ${id} order by org_id for update`)
  await tx.execute(sql`delete from tradie_group_members where tradie_id = ${id}`)
  await tx.execute(sql`update profiles set status='removed', removed_at=coalesce(removed_at,now()),
    display_name='Former team member', phone=null, cost_rate_cents=null where account_id=${id}`)

  // Resolve tenant IDs only from locked ownership and membership records.
  for (const org of new Set([...profiles.map(p => p.org_id), ...owned.map(o => o.id)])) {
    await tx.execute(sql`select set_config('app.current_org_id', ${org}, true)`)
    await tx.execute(sql`delete from profile_document_shares where org_id=${org} and
      (profile_id in (select id from profiles where account_id=${id})
      or document_id in (select id from trade_documents where tradie_id=${id}))`)
    await tx.execute(sql`update customer_link_tokens set revoked_at=now() where org_id=${org}
      and revoked_at is null and target_id in (select id from jobs where org_id=${org} and tradie_id=${id})`)
    await tx.execute(sql`delete from tracking_sessions where tradie_id=${id}`)
    if (!owned.some(o => o.id === org)) continue
    await tx.execute(sql`update api_keys set revoked_at=now() where org_id=${org} and revoked_at is null`)
    await tx.execute(sql`update webhook_endpoints set is_active=false, revoked_at=now() where org_id=${org}`)
    await tx.execute(sql`update customer_link_tokens set revoked_at=now() where org_id=${org} and revoked_at is null`)
    await tx.execute(sql`update quotes set link_token=null where org_id=${org}`)
  }

  await tx.execute(sql`select set_config('app.current_org_id', ${personalId}, true)`)
  // Preserve financial records, invoice numbers, amounts and ledger references.
  await tx.execute(sql`update customers set name='Deleted customer', phone='', email=null,
    address=null, suburb=null, state=null, postcode=null, notes=null where org_id=${personalId}`)
  await tx.execute(sql`update jobs set title='Archived job', description=null, notes=null, address=null,
    suburb=null, state=null, postcode=null, lat=null, lng=null, photos=null where org_id=${personalId}`)
  // Cascades only to media references selected for these proofs. Other organisations keep their history.
  await tx.execute(sql`delete from job_completion_proofs where org_id=${personalId}`)
  await tx.execute(sql`delete from account_busy_times where account_id=${id}`)
  await tx.execute(sql`delete from trade_documents where tradie_id=${id}`)
  await tx.execute(sql`delete from licence_automation_runs where tradie_id=${id}`)
  await tx.execute(sql`delete from notifications where tradie_id=${id}`)
  await tx.execute(sql`delete from location_pings where tradie_id=${id}`)
  await tx.execute(sql`delete from location_events where tradie_id=${id}`)
  await tx.execute(sql`delete from onboarding_events where tradie_id=${id}`)
  await tx.execute(sql`delete from analytics_events where tradie_id=${id}`)
  await tx.execute(sql`delete from xero_connections where tradie_id=${id}`)
  await tx.execute(sql`delete from voice_agent_configs where tradie_id=${id}`)
  await tx.execute(sql`update call_logs set "from"='removed',"to"='removed',transcript=null,
    recording_url=null,recording_sid=null,extracted_data=null,processing_error=null where tradie_id=${id}`)
  await tx.execute(sql`delete from group_invitations where invited_by=${id}`)
  await tx.execute(sql`delete from tradie_auth_methods where tradie_id=${id}`)
  await tx.execute(sql`delete from verification where value=${authId} or identifier in
    (select 'phone-number-otp-' || phone_number from "user" where id=${authId})`)
  // Better Auth's account and session FKs cascade from this identity.
  await tx.execute(sql`delete from "user" where id=${authId}`)
  await tx.execute(sql`update organisations set is_active=false, name='Closed organisation',
    abn=null, public_phone=null, public_address=null, show_public_abn=false where owner_id=${id}`)
  await tx.execute(sql`update tradies set is_active=false,deleted_at=now(),auth_user_id=gen_random_uuid(),
    first_name='Former',last_name='team member',phone=null,email=null,avatar_url=null,bio=null,
    abn=null,abn_entity_name=null,business_name=null,has_password=false,last_active_profile_id=null,
    google_id=null,apple_id=null,public_profile_enabled=false,public_profile_slug=null,
    service_area_lat=null,service_area_lng=null,service_suburbs=null,available_now=false,
    vehicle_make=null,vehicle_model=null,vehicle_plate=null,vehicle_color=null,twilio_number=null,
    document_cleanup_due_at=now()+interval '6 minutes' where id=${id}`)
}
