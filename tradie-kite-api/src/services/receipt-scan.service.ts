import type { FastifyRequest } from 'fastify'
import { and, eq, isNull, or, sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { db } from '../config/db'
import { expenses } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { requireTenant } from '../utils/tenant'
import { EntitlementService } from './entitlement.service'
import { InternalOrgService } from './internal-org.service'
import { resolveSessionProfile } from './session-profile.service'
import { canScan, scanReceipt } from './openai-ocr.service'

async function eligible(request: FastifyRequest) {
  const tenant = requireTenant(request)
  const { profileId, accountId, orgId, role } = tenant
  if (!request.authSession || !request.tradie?.isOnboarded || (role !== 'owner' && role !== 'manager')) return false
  const { activeProfile, changed } = await resolveSessionProfile(request.authSession, accountId)
  if (changed || activeProfile.id !== profileId || activeProfile.orgId !== orgId || activeProfile.role !== role) return false
  const org = await InternalOrgService.requireActiveOrg(orgId)
  await EntitlementService.requireActiveSubscription(org.ownerId)
  return (await EntitlementService.getEffectiveEntitlements(org.ownerId)).planCode === 'SOLO'
}

export async function canScanReceipt(request: FastifyRequest) {
  try {
    return await canScan('receipt', request.authProfileContext) && await eligible(request)
  } catch { return false }
}

export async function suggestReceipt(request: FastifyRequest<{ Body: Buffer }>, signal: AbortSignal) {
  if (request.headers['x-ocr-consent'] !== 'openai' || !await canScanReceipt(request)) {
    throw new AppError('Enter this receipt manually.', 403, 'OCR_DISABLED')
  }
  const scope = requireTenant(request)
  const requestKey = request.headers['idempotency-key']
  if (typeof requestKey !== 'string' || !requestKey.trim() || requestKey.length > 128) {
    throw new AppError('A scan key is required.', 422, 'INVALID_SCAN_KEY')
  }
  const suggestion = await scanReceipt({ bytes: request.body, signal, requestKey: requestKey.trim(), scope,
    stillAllowed: () => eligible(request) })
  const { amountCents, spentOn, supplier } = suggestion
  // Attachment keys already include the SHA-256 digest of the original receipt.
  const digest = createHash('sha256').update(request.body).digest('hex')
  const [match] = await db.select({ id: expenses.id }).from(expenses)
    .where(and(eq(expenses.orgId, scope.orgId), isNull(expenses.deletedAt), or(
      sql`split_part(split_part(${expenses.receiptFile}, '/', 4), '.', 1) = ${digest}`,
      amountCents && spentOn ? and(eq(expenses.amountCents, amountCents), eq(expenses.spentOn, spentOn),
        supplier ? sql`lower(trim(${expenses.supplier})) = lower(${supplier})` : undefined) : undefined,
    ))).limit(1)
  return { ...suggestion, possibleDuplicate: !!match }
}
