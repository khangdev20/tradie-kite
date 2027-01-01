import { createHash, randomBytes } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { customerLinkTokens } from '../db/schema/customer-links'
import { AppError } from '../utils/errors'

type Purpose = 'track' | 'review'
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export async function resolveLink(token: unknown, purpose: Purpose, jobId?: string) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const hash = digest(token)
  const [row] = await db.execute<{ org_id: string; target_id: string }>(
    sql`select * from app_private.resolve_customer_link(${hash}, ${purpose}, ${jobId ?? null}::uuid)`,
  )
  return row ? { orgId: row.org_id, jobId: row.target_id, hash } : null
}

export async function issueLink(tx: DbTransaction, orgId: string, jobId: string, purpose: Purpose) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + (purpose === 'track' ? 4 : 14 * 24) * 3600000)
  await tx.insert(customerLinkTokens).values({ orgId, targetId: jobId, purpose, tokenHash: digest(token), expiresAt })
  return { token, expiresAt }
}

type DocumentPurpose = 'quote' | 'pay' | 'compliance'

export async function issueDocumentLink(
  tx: DbTransaction, orgId: string, targetId: string, purpose: DocumentPurpose, until?: Date,
) {
  const token = randomBytes(32).toString('base64url')
  const limit = Date.now() + (purpose === 'quote' ? 14 : 30) * 24 * 60 * 60 * 1000
  const expiresAt = new Date(Math.min(until?.getTime() ?? limit, limit))
  if (expiresAt.getTime() <= Date.now()) throw new AppError('This document has expired.', 409, 'DOCUMENT_EXPIRED')
  await tx.insert(customerLinkTokens).values({
    orgId, purpose, tokenHash: digest(token), expiresAt,
    ...(purpose === 'pay' ? { invoiceId: targetId } : purpose === 'compliance' ? { profileId: targetId } : { quoteId: targetId }),
  })
  return { token, expiresAt }
}

export async function resolveDocumentLink(token: unknown, purpose: DocumentPurpose) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const hash = digest(token)
  const [row] = await db.execute<{ org_id: string; target_id: string }>(
    sql`select * from app_private.resolve_document_link(${hash}, ${purpose})`,
  )
  return row ? { orgId: row.org_id, targetId: row.target_id, hash } : null
}

export async function requireReviewable(tx: DbTransaction, orgId: string, jobId: string) {
  const [row] = await tx.execute(sql`select 1 from jobs j where j.org_id = ${orgId} and j.id = ${jobId}
    and j.status in ('COMPLETED','INVOICED')
    and exists (select from invoices where org_id = j.org_id and job_id = j.id and status = 'PAID')
    and not exists (select from reviews where org_id = j.org_id and job_id = j.id)`)
  if (!row) throw new AppError('A completed job with a paid invoice and no previous review is required.', 409, 'REVIEW_UNAVAILABLE')
}
