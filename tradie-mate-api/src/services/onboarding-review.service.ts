import { and, desc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../config/db'
import { tradeDocuments } from '../db/schema/documents'
import { onboardingEvents, tradies } from '../db/schema/tradies'
import { initialisePersonalOrg, OnboardingService } from './onboarding.service'
import { headObjectSize } from './s3.service'

const review = z.object({
  tradieId: z.string().uuid(),
  reference: z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/),
  decision: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('approve'), documentId: z.string().uuid(), expiresAt: z.string().datetime() }),
    z.object({ kind: z.literal('reject'), documentId: z.string().uuid(), reason: z.string().trim().min(3).max(200) }),
    z.object({ kind: z.literal('abn'), abn: z.string().regex(/^\d{11}$/), gstRegistered: z.boolean() }),
  ]),
})

// Server-side operator command only. Never expose via a customer or tradie route.
export async function reviewSubmission(input: unknown) {
  const { tradieId, reference, decision } = review.parse(input)
  const documentId = decision.kind === 'abn' ? null : decision.documentId
  return db.transaction(async tx => {
    const [account] = await tx.select().from(tradies).where(eq(tradies.id, tradieId)).for('update')
    if (!account?.isActive) throw new Error('Inactive or unknown account.')
    const now = new Date()
    if (decision.kind === 'abn') {
      if (account.abn !== decision.abn || account.abnVerificationStatus !== 'PENDING_MANUAL_REVIEW') {
        throw new Error('Expected a pending, matching ABN.')
      }
      await tx.update(tradies).set({
        abnVerificationStatus: 'VERIFIED', abnVerifiedAt: now, abnGstRegistered: decision.gstRegistered,
      }).where(eq(tradies.id, tradieId))
      await initialisePersonalOrg(tx, tradieId, decision.abn, decision.gstRegistered)
    } else {
      const rows = await tx.select().from(tradeDocuments)
        .where(eq(tradeDocuments.tradieId, tradieId))
        .orderBy(desc(tradeDocuments.createdAt), desc(tradeDocuments.id)).for('update')
      const doc = rows.find(row => row.id === documentId)
      if (!doc || rows.find(row => row.docType === doc.docType && row.fileSizeBytes)?.id !== doc.id) {
        throw new Error('Review the latest completed upload for this account.')
      }
      const legacyOcr = doc.status === 'VERIFIED' && doc.ocrPayload && !doc.verifiedAt && !doc.verifiedBy
      if (!legacyOcr && doc.status !== 'PENDING' && doc.status !== 'UNDER_REVIEW') {
        throw new Error('A decision has already been recorded.')
      }
      if (decision.kind === 'approve') {
        if (Date.parse(decision.expiresAt) <= now.getTime()) throw new Error('Expiry must be in the future.')
        // The PUT URL lasts five minutes. Review only once it has expired.
        if (now.getTime() - doc.createdAt.getTime() < 300_000) throw new Error('Wait for the upload window to close.')
        if (!doc.storagePath?.startsWith(`documents/${tradieId}/`) ||
          await headObjectSize(doc.storagePath) !== doc.fileSizeBytes) {
          throw new Error('The uploaded file could not be confirmed.')
        }
      }
      await tx.update(tradeDocuments).set(decision.kind === 'approve'
        ? { status: 'VERIFIED', verifiedAt: now, expiresAt: new Date(decision.expiresAt), rejectionReason: null }
        : { status: 'REJECTED', rejectionReason: decision.reason, verifiedAt: null })
        .where(and(eq(tradeDocuments.id, doc.id), eq(tradeDocuments.tradieId, tradieId)))
    }
    const [actor] = await tx.execute<{ login: string }>(sql`select session_user::text as login`)
    await tx.insert(onboardingEvents).values({
      tradieId, step: 'OPERATOR_REVIEW',
      metadata: JSON.stringify({ login: actor.login, reference, documentId, action: decision.kind }),
    })
    const result = await OnboardingService.evaluateSubmission(tradieId, tx)
    return { status: result.onboarding_status, blockers: result.blockers, canAccess: result.can_access_app }
  })
}
