import { FastifyInstance, FastifyRequest } from 'fastify'
import { jobCreateBodySchema } from '@tradiemate/contracts'
import { z } from 'zod'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { jobs } from '../../db/schema/jobs'
import { eq, and } from 'drizzle-orm'
import { JobService, JobStatus } from '../../services/job.service'
import { EntitlementService } from '../../services/entitlement.service'
import { PaymentService, parseExpectedAmount, requireManualMethod } from '../../services/payment.service'
import { createInvoice, requireInvoiceKey, saveInvoiceSignature } from '../../services/invoice-write.service'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'
import { redis } from '../../utils/redis'

interface SyncAction {
  action: 'UPDATE_STATUS' | 'UPDATE_NOTES' | 'CREATE_INVOICE' | 'CREATE_JOB' | 'PAY_INVOICE' | 'RECORD_CASH_PAYMENT' | 'SAVE_SIGNATURE'
  payload: any
  idempotencyKey?: string
}

const IDEMPOTENCY_TTL_SECONDS = 60 * 60 * 24 * 7

async function isDuplicateSync(scope: string, idempotencyKey?: string): Promise<boolean> {
  if (!idempotencyKey) return false
  const key = `sync:idempotency:${scope}:${idempotencyKey}`
  const exists = await redis.get(key)
  return exists === '1'
}

async function markSyncProcessed(scope: string, idempotencyKey?: string): Promise<void> {
  if (!idempotencyKey) return
  const key = `sync:idempotency:${scope}:${idempotencyKey}`
  await redis.set(key, '1', 'EX', IDEMPOTENCY_TTL_SECONDS)
}

export async function syncRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  fastify.post('/', async (request: FastifyRequest<{
    Body: { queue: SyncAction[]; orgId: string; profileId: string }
  }>) => {
    const { queue } = request.body ?? {}
    const { orgId, profileId, accountId: tradieId, role } = requireTenant(request)

    if (!queue || !Array.isArray(queue)) {
      throw new AppError('Queue must be an array of sync actions.', 400, 'VALIDATION_ERROR')
    }

    for (const item of queue) {
      if (!item || typeof item.action !== 'string' || !item.payload || typeof item.payload !== 'object') {
        throw new AppError('Invalid sync action.', 422, 'VALIDATION_ERROR')
      }
      if (item.action === 'PAY_INVOICE' || (item.action === 'RECORD_CASH_PAYMENT' && item.payload?.paymentMethod !== undefined)) {
        const method = requireManualMethod(item.payload?.paymentMethod)
        if (item.action === 'RECORD_CASH_PAYMENT' && method !== 'CASH') {
          throw new AppError('Only cash can be recorded with this action.', 422, 'MANUAL_PAYMENT_REQUIRED')
        }
      }
    }
    if (request.body.orgId !== orgId || request.body.profileId !== profileId) {
      throw new AppError('Switch back to the profile that queued these changes.', 409, 'PROFILE_ENDED')
    }
    const queueScope = `${orgId}:${profileId}`

    let syncedCount = 0
    const results: {
      action: string; status: 'SUCCESS' | 'SKIPPED' | 'FAILED'; error?: string; serverId?: string
    }[] = []
    const newJobs = new Map<string, string>()
    const newInvoices = new Map<string, string>()
    const pendingCompletions = new Set<string>()
    const blockedInvoices = new Set<string>()

    for (const item of queue) {
      const jobId = newJobs.get(item.payload.jobId) ?? item.payload.jobId
      const invoiceId = newInvoices.get(item.payload.invoiceId) ?? item.payload.invoiceId
      const completing = item.action === 'UPDATE_STATUS' && item.payload.status === 'COMPLETED'
      if (completing) pendingCompletions.add(jobId)
      try {
        if (item.action !== 'CREATE_INVOICE' && item.action !== 'CREATE_JOB' &&
            item.idempotencyKey && (await isDuplicateSync(queueScope, item.idempotencyKey))) {
          if (completing) pendingCompletions.delete(jobId)
          results.push({ action: item.action, status: 'SKIPPED', error: 'Already processed' })
          continue
        }

        // A failed prerequisite holds only its own invoice. Never acknowledge the dependent write.
        if ((item.action === 'CREATE_INVOICE' && pendingCompletions.has(jobId)) ||
            (['SAVE_SIGNATURE', 'PAY_INVOICE', 'RECORD_CASH_PAYMENT'].includes(item.action) && blockedInvoices.has(invoiceId))) {
          if (item.action === 'CREATE_INVOICE') blockedInvoices.add(invoiceId)
          results.push({ action: item.action, status: 'SKIPPED', error: 'Waiting for earlier change' })
          continue
        }
        if (item.action === 'UPDATE_STATUS' || item.action === 'UPDATE_NOTES' || item.action === 'CREATE_INVOICE') {
          if (!z.string().uuid().safeParse(jobId).success) {
            throw new AppError('Waiting for job sync.', 409, 'JOB_NOT_FOUND')
          }
        }
        if (item.action === 'UPDATE_NOTES') {
          const notes = z.string().max(5000).safeParse(item.payload.notes)
          if (!notes.success) throw new AppError('Invalid job notes.', 422, 'INVALID_JOB_NOTES')
          await JobService.updateNotes(jobId, orgId, notes.data)
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: item.action, status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'UPDATE_STATUS') {
          const { status, timestamp, expectedVersion } = item.payload
          const normalizedStatus = JobService.normalizeStatus(status) as JobStatus
          const versionHint = typeof expectedVersion === 'number' && Number.isInteger(expectedVersion)
            ? expectedVersion
            : undefined

          const [job] = await db
            .select({ updatedAt: jobs.updatedAt, status: jobs.status, version: jobs.version })
            .from(jobs)
            .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
            .limit(1)

          if (!job) {
            results.push({ action: 'UPDATE_STATUS', status: 'FAILED', error: 'Job not found' })
            continue
          }

          // Until clients send expectedVersion, keep the legacy timestamp skip.
          // Once expectedVersion is present, JobService CAS owns conflict detection.
          if (versionHint === undefined && timestamp && !newJobs.has(item.payload.jobId)) {
            const clientTime = new Date(timestamp)
            if (job.updatedAt && job.updatedAt > clientTime) {
              results.push({
                action: 'UPDATE_STATUS',
                status: 'SKIPPED',
                error: 'Server version is newer',
              })
              continue
            }
          }

          try {
            await JobService.transitionStatus(jobId, orgId, normalizedStatus, versionHint)
          } catch (error) {
            if (error instanceof AppError && error.code === 'JOB_VERSION_CONFLICT') {
              results.push({
                action: 'UPDATE_STATUS',
                status: 'FAILED',
                error: 'JOB_VERSION_CONFLICT',
              })
              continue
            }
            throw error
          }

          await markSyncProcessed(queueScope, item.idempotencyKey)
          if (completing) pendingCompletions.delete(jobId)
          results.push({ action: 'UPDATE_STATUS', status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'CREATE_INVOICE') {
          const local = typeof invoiceId === 'string' && invoiceId.startsWith('local-invoice-')
          const { response } = await createInvoice({
            orgId, tradieId, role, body: { ...item.payload, jobId }, offlineInvoiceId: local ? undefined : invoiceId,
            key: requireInvoiceKey(item.idempotencyKey),
          })
          const serverId = response.body.data.id
          if (local) newInvoices.set(invoiceId, serverId)
          results.push({ action: item.action, status: 'SUCCESS', serverId })
          syncedCount++
        } else if (item.action === 'CREATE_JOB') {
          const parsed = jobCreateBodySchema.safeParse(item.payload)
          if (!parsed.success) throw new AppError('Invalid job.', 422, 'VALIDATION_ERROR')
          const key = z.string().trim().min(1).max(128).safeParse(item.idempotencyKey)
          if (!key.success) throw new AppError('Job save key required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
          if (!item.payload.id && await isDuplicateSync(queueScope, key.data)) {
            // Older clients saved unlinked jobs with a Redis receipt only.
            results.push({ action: item.action, status: 'SKIPPED', error: 'Already processed' })
            continue
          }
          const job = await JobService.createJob(tradieId, parsed.data, orgId, { profileId, key: key.data })
          if (typeof item.payload.id === 'string' && item.payload.id.startsWith('local-job-')) {
            newJobs.set(item.payload.id, job.id)
          }
          results.push({ action: item.action, status: 'SUCCESS', serverId: job.id })
          syncedCount++
        } else if (item.action === 'SAVE_SIGNATURE') {
          await saveInvoiceSignature(orgId, invoiceId, item.payload.signatureData)
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: item.action, status: 'SUCCESS' })
          syncedCount++
        } else if (item.action === 'PAY_INVOICE' || item.action === 'RECORD_CASH_PAYMENT') {
          const { signatureData } = item.payload
          if (!z.string().uuid().safeParse(invoiceId).success) {
            throw new AppError('Waiting for invoice sync.', 409, 'INVOICE_NOT_FOUND')
          }
          const method = item.action === 'RECORD_CASH_PAYMENT' ? 'CASH' : requireManualMethod(item.payload.paymentMethod)
          const expectedAmountCents = parseExpectedAmount(item.payload.expectedAmountCents)
          if (signatureData !== undefined) await saveInvoiceSignature(orgId, invoiceId, signatureData)
          await PaymentService.markInvoicePaid({
            orgId, profileId, invoiceId, method, expectedAmountCents, source: 'offline_sync', requestId: request.id,
          })
          await markSyncProcessed(queueScope, item.idempotencyKey)
          results.push({ action: item.action, status: 'SUCCESS' })
          syncedCount++
        } else {
          results.push({ action: item.action, status: 'FAILED', error: 'Action not supported' })
        }
      } catch (err) {
        if (item.action === 'CREATE_INVOICE' || item.action === 'SAVE_SIGNATURE') blockedInvoices.add(invoiceId)
        const code = err instanceof AppError ? err.code : 'SYNC_FAILED'
        request.log.warn({ action: item.action, code }, 'Sync item failed')
        results.push({ action: item.action, status: 'FAILED', error: code })
      }
    }

    return {
      success: true,
      data: {
        syncedCount,
        results,
      },
    }
  })
}
