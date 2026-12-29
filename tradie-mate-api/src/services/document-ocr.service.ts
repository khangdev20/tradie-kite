import { createHash, randomUUID } from 'node:crypto'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../config/db'
import { tradeDocuments } from '../db/schema/documents'
import { profiles } from '../db/schema/profiles'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { getObjectBuffer } from './s3.service'
import { canScan, scanDocument, scanLimit, type ScanScope } from './openai-ocr.service'

type Document = typeof tradeDocuments.$inferSelect
const uuid = z.string().uuid()
const submission = z.object({
  consent: z.literal('openai-v1'), confirmedAt: z.number().int(), documentId: uuid,
  accountId: uuid, profileId: uuid, orgId: uuid, documentType: z.string(), etag: z.string().optional(),
}).strict()
const extensions: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

// Only newly consented uploads can be processed. Bind presign and completion to
// the same profile without putting a session or a presigned URL in the queue.
function scanPrefix(scope: ScanScope) {
  return 'scan-' + createHash('sha256').update(scope.orgId + ':' + scope.profileId).digest('hex').slice(0, 24) + '-'
}
export function objectName(scope?: ScanScope) {
  return (scope ? scanPrefix(scope) : '') + randomUUID()
}

function matches(doc: Document, scope: ScanScope) {
  if (scope.accountId !== doc.tradieId || !doc.mimeType || !extensions[doc.mimeType] ||
      !doc.storagePath || !doc.fileSizeBytes || doc.fileSizeBytes > scanLimit ||
      doc.status !== 'PENDING' || doc.docType === 'OTHER') return false
  const prefix = 'documents/' + doc.tradieId + '/' + doc.docType + '/' + scanPrefix(scope)
  const ext = extensions[doc.mimeType]
  return doc.storagePath.startsWith(prefix) && doc.storagePath.endsWith(ext) &&
    uuid.safeParse(doc.storagePath.slice(prefix.length, -ext.length)).success
}

export function reviewFields(suggestion: Awaited<ReturnType<typeof scanDocument>>) {
  return {
    status: 'UNDER_REVIEW' as const,
    ...(suggestion ? { ocrPayload: JSON.stringify(suggestion) } : {}),
    updatedAt: new Date(),
  }
}

async function markForReview(documentId: string, accountId: string, suggestion: Awaited<ReturnType<typeof scanDocument>> = null) {
  await db.update(tradeDocuments).set(reviewFields(suggestion))
    .where(and(eq(tradeDocuments.id, documentId), eq(tradeDocuments.tradieId, accountId),
      eq(tradeDocuments.status, 'PENDING'), gt(tradeDocuments.fileSizeBytes, 0)))
}

export async function submitForReview(doc: Document, scope?: ScanScope, etag?: string) {
  if (scope && matches(doc, scope) && await canScan('document', scope)) {
    try {
      const { redis } = await import('../utils/redis.js')
      const { Queue } = await import('bullmq')
      if (redis.status === 'ready') {
        const queue = new Queue('document-ocr', { connection: redis })
        try {
          await queue.add('extract', {
            consent: 'openai-v1', confirmedAt: Date.now(), documentId: doc.id, documentType: doc.docType,
            accountId: scope.accountId, orgId: scope.orgId, profileId: scope.profileId, etag,
          }, { jobId: 'ocr-' + doc.id, attempts: 1, removeOnComplete: true, removeOnFail: true })
          return 'PENDING'
        } finally {
          await queue.close()
        }
      }
    } catch { /* Preserve the upload and use the manual review path. */ }
  }
  await markForReview(doc.id, doc.tradieId)
  return 'UNDER_REVIEW'
}

async function currentSubmission(input: z.infer<typeof submission>) {
  const age = Date.now() - input.confirmedAt
  if (age < 0 || age > 300000) return null
  const [record] = await withTenant(input.orgId, () => db.select({ doc: tradeDocuments })
    .from(tradeDocuments)
    .innerJoin(tradies, and(eq(tradies.id, tradeDocuments.tradieId), eq(tradies.isActive, true)))
    .innerJoin(profiles, and(eq(profiles.accountId, tradies.id), eq(profiles.id, input.profileId),
      eq(profiles.orgId, input.orgId), eq(profiles.status, 'active')))
    .innerJoin(organisations, and(eq(organisations.id, profiles.orgId), eq(organisations.isActive, true)))
    .where(and(eq(tradeDocuments.id, input.documentId), eq(tradeDocuments.tradieId, input.accountId),
      eq(tradeDocuments.status, 'PENDING'))).limit(1).execute())
  const doc = record?.doc
  if (!doc || doc.docType !== input.documentType || !matches(doc, input)) return null
  return doc
}

export async function processDocumentOcr(data: unknown) {
  const parsed = submission.safeParse(data)
  if (!parsed.success) {
    // Legacy tasks carry a tradieId but no consent. Never read their file.
    const legacy = z.object({ documentId: uuid, tradieId: uuid, consent: z.never().optional() }).safeParse(data)
    if (legacy.success) await markForReview(legacy.data.documentId, legacy.data.tradieId)
    return
  }
  const input = parsed.data
  let suggestion = null
  try {
    if (await canScan('document', input)) {
      const doc = await currentSubmission(input)
      if (doc?.storagePath && doc.fileSizeBytes && doc.mimeType) {
        const file = await getObjectBuffer(doc.storagePath, { size: doc.fileSizeBytes, etag: input.etag })
        if (file.contentType === doc.mimeType && file.buffer.length === doc.fileSizeBytes) {
          suggestion = await scanDocument({
            scope: input, requestKey: doc.id, bytes: file.buffer, documentType: doc.docType, mime: doc.mimeType,
            stillAllowed: async () => (await currentSubmission(input))?.storagePath === doc.storagePath,
          })
        }
      }
    }
  } catch { /* A failed scan is never an automatic rejection. Do not log document data. */ }
  await markForReview(input.documentId, input.accountId, suggestion)
}
