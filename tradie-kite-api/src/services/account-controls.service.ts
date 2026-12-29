import { closeAccount } from './account-deletion.service'
import { sql } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { db } from '../config/db'
import { AppError } from '../utils/errors'
import { InternalAuditService } from './internal-audit.service'

export async function applyAccountControl(request: FastifyRequest, expectedAccount: string, action: 'logout_all' | 'delete') {
  const id = request.tradie.id
  const session = request.authSession
  if (!session || session.userId !== request.user.id || expectedAccount !== id) {
    throw new AppError('Sign in again to the same account.', 403, 'ACCOUNT_MISMATCH')
  }

  return db.transaction(async tx => {
    // Serialize destructive actions. A refresh only changes updated_at, never created_at.
    const [account] = await tx.execute(sql`select id from tradies
      where id = ${id} and auth_user_id = ${session.userId}::uuid and is_active and deleted_at is null for update`)
    if (!account) throw new AppError('Account unavailable.', 403, 'ACCOUNT_INACTIVE')
    const [proof] = await tx.execute(sql`select id from "session"
      where id = ${session.id} and user_id = ${session.userId} and expires_at > clock_timestamp()
        and created_at between clock_timestamp() - interval '10 minutes' and clock_timestamp()
      for update`)
    if (!proof) throw new AppError('Sign in again to continue.', 403, 'STEP_UP_REQUIRED')

    const [personal] = await tx.execute<{ id: string }>(sql`select id from organisations
      where owner_id = ${id} and kind = 'personal' for update`)
    if (!personal) throw new AppError('Personal account unavailable.', 409, 'ACCOUNT_UNAVAILABLE')
    await tx.execute(sql`select set_config('app.current_org_id', ${personal.id}, true)`)
    await tx.execute(sql`delete from fcm_tokens where tradie_id = ${id}`)
    await tx.execute(sql`update tradies set fcm_token = null, fcm_token_updated_at = null where id = ${id}`)
    await tx.execute(sql`delete from "session" where user_id = ${session.userId}`)
    if (action === 'delete') {
      await closeAccount(tx, id, session.userId, personal.id)
    } else {
      await tx.execute(sql`update customer_link_tokens set revoked_at=now()
        where org_id=${personal.id} and revoked_at is null`)
    }
    await InternalAuditService.write({
      orgId: personal.id, accountId: id, entity: 'account', entityId: id,
      action: action === 'delete' ? 'account.deleted' : 'account.logout_all', requestId: request.id, source: 'app',
    }, tx)
    return { status: action === 'delete' ? 'cleanup_pending' : 'signed_out' }
  })
}
