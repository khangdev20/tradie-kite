import { dispatchQuoteReminders } from '../services/quote-reminders'
import { dispatchTextBack } from '../services/sms/text-back'
import { expireCallMessages } from '../services/missed-call/inbox'
import { sweepDeletedAccounts } from '../services/account-cleanup.service'
import { dueXeroConnections, syncXero } from '../services/xero-sync.service'
/**
 * TradieKite BullMQ Worker
 * Handles all background queue jobs:
 *   - document-ocr: Route outstanding uploads to manual review without reading images (ADR-0167)
 *   - xero-sync: Syncing invoices to Xero
 *   - vapi-transcript: Processing Vapi.ai call transcripts
 *   - licence-verify: Automated licence verification via state registries
 *   - licence-schedule: Nightly document expiry reminders + licence re-checks
 *   - webhook-replay: Retrying Twilio/Vapi webhooks saved to the inbox
 *
 * Run with: npm run queue:worker
 */

import { Worker, Queue, Job } from 'bullmq'
import { redisConnection } from '../config/redis'
import { assertCoreRole, db } from '../config/db'
import { tradeDocuments } from '../db/schema/documents'
import { licenceAutomationRuns } from '../db/schema/licenceAutomation'
import { eq, and, or, isNull, lt } from 'drizzle-orm'
import { processDocumentOcr } from '../services/document-ocr.service'
import { checkLicenceRegistry } from '../services/licence-registry.service'
import { CallToJobService, VapiCallPayload } from '../services/call-to-job.service'
import { DocumentExpiryService, LicenceVerifyJob } from '../services/document-expiry.service'
import { replayPendingWebhooks } from '../services/webhook-replay.service'
import { OutboxService } from '../services/outbox.service'
import { PartnerWebhookService } from '../services/partner-webhook.service'

// ─── Document OCR Worker ───────────────────────────────────────────────────

const documentOcrWorker = new Worker(
  'document-ocr',
  async (job: Job) => processDocumentOcr(job.data),
  { connection: redisConnection, autorun: false, concurrency: 5 }
)

// ─── Xero Sync Worker ──────────────────────────────────────────────────────

const xeroQueue = new Queue('xero-sync', { connection: redisConnection })
const xeroSyncWorker = new Worker('xero-sync', async (job: Job<{ orgId?: string }>) => {
  if (job.name === 'deliver' && job.data.orgId) return syncXero(job.data.orgId)
  for (const { orgId } of await dueXeroConnections()) {
    if (!orgId) continue
    await xeroQueue.add('deliver', { orgId }, {
      jobId: `xero-${orgId}`, removeOnComplete: true, removeOnFail: true,
      attempts: 3, backoff: { type: 'exponential', delay: 10_000 },
    })
  }
}, { connection: redisConnection, autorun: false, concurrency: 3 })

// ─── Vapi Transcript Worker ────────────────────────────────────────────────

const vapiTranscriptWorker = new Worker(
  'vapi-transcript',
  async (job: Job<VapiCallPayload>) => {
    console.log(`[Vapi] Processing transcript for call ${job.data.callId}`)
    const result = await CallToJobService.processVapiCall(job.data)
    console.log(`[Vapi] Call ${job.data.callId} processed:`, result)
  },
  { connection: redisConnection, autorun: false, concurrency: 2 }
)

// ─── Licence Verification Worker (Phase 4.1) ──────────────────────────────

const licenceVerifyWorker = new Worker(
  'licence-verify',
  async (job: Job<LicenceVerifyJob>) => {
    const { runId, tradieId, documentId, docType, state, licenceNumber } = job.data

    console.log(`[Licence] Verifying ${docType} for tradie ${tradieId} in ${state}`)

    await db
      .update(licenceAutomationRuns)
      .set({ status: 'IN_PROGRESS' })
      .where(eq(licenceAutomationRuns.id, runId))

    try {
      const result = await checkLicenceRegistry(tradieId, docType, state, licenceNumber)

      if (!result) {
        // Registry could not answer — leave the document untouched.
        await db
          .update(licenceAutomationRuns)
          .set({ status: 'NOT_FOUND', checkedAt: new Date() })
          .where(eq(licenceAutomationRuns.id, runId))
        return
      }

      await db
        .update(licenceAutomationRuns)
        .set({
          status: result.valid ? 'VERIFIED' : 'EXPIRED',
          checkedAt: new Date(),
          expiresAt: result.expiresAt,
          rawPayload: result,
        })
        .where(eq(licenceAutomationRuns.id, runId))

      // Only a later expiry date means the licence was renewed: that resets the
      // document and its reminders. "Still valid, same expiry" changes nothing,
      // otherwise the reminders would be re-sent every night.
      if (result.valid && result.expiresAt) {
        await db
          .update(tradeDocuments)
          .set({
            status: 'VERIFIED',
            verifiedAt: new Date(),
            expiresAt: result.expiresAt,
            expiry60DaySentAt: null,
            expiry30DaySentAt: null,
            expiry7DaySentAt: null,
            updatedAt: new Date(),
          })
          .where(and(
            eq(tradeDocuments.id, documentId),
            eq(tradeDocuments.tradieId, tradieId),
            or(isNull(tradeDocuments.expiresAt), lt(tradeDocuments.expiresAt, result.expiresAt)),
          ))
      }

      console.log(`[Licence] Verification complete for tradie ${tradieId}: ${result.valid ? 'VALID' : 'INVALID'}`)
    } catch (err) {
      await db
        .update(licenceAutomationRuns)
        .set({
          status: 'ERROR',
          errorMsg: String(err),
          checkedAt: new Date(),
        })
        .where(eq(licenceAutomationRuns.id, runId))
      throw err
    }
  },
  { connection: redisConnection, autorun: false, concurrency: 3 }
)

// ─── Scheduled Jobs ───────────────────────────────────────────────────────

const licenceVerifyQueue = new Queue('licence-verify', { connection: redisConnection })
const licenceScheduleQueue = new Queue('licence-schedule', { connection: redisConnection })
const webhookReplayQueue = new Queue('webhook-replay', { connection: redisConnection })
const outboxDispatchQueue = new Queue('outbox-dispatch', { connection: redisConnection })

const cleanupQueue = new Queue('account-document-cleanup', { connection: redisConnection })
const cleanupWorker = new Worker('account-document-cleanup', async () => {
  await expireCallMessages()
  return sweepDeletedAccounts()
},
  { connection: redisConnection, autorun: false, concurrency: 1 })

const licenceScheduleWorker = new Worker(
  'licence-schedule',
  async () => {
    const today = new Date().toISOString().slice(0, 10)
    const summary = await DocumentExpiryService.runNightlyChecks(async (verifyJob) => {
      await licenceVerifyQueue.add('verify', verifyJob, {
        jobId: `licence-${verifyJob.documentId}-${today}`, // one check per document per day
        attempts: 3,
        backoff: { type: 'exponential', delay: 60_000 },
      })
    })
    console.log('[Cron] Nightly document checks:', summary)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 }
)

const reminderQueue = new Queue('quote-reminders', { connection: redisConnection })
const reminderWorker = new Worker('quote-reminders', () => dispatchQuoteReminders(),
  { connection: redisConnection, autorun: false, concurrency: 1 })

async function registerSchedules() {
  await reminderQueue.upsertJobScheduler('due-quote-reminders', { every: 60_000 },
    { name: 'dispatch', opts: { removeOnComplete: 10, removeOnFail: 10 } })
  await cleanupQueue.upsertJobScheduler('account-document-cleanup', { every: 5 * 60 * 1000 },
    { name: 'cleanup', opts: { removeOnComplete: 20, removeOnFail: 20 } })
  await licenceScheduleQueue.upsertJobScheduler(
    'nightly-document-checks',
    { pattern: '0 2 * * *', tz: 'Australia/Brisbane' },
    { name: 'nightly' },
  )
  await webhookReplayQueue.upsertJobScheduler(
    'webhook-replay-every-5-min',
    { every: 5 * 60 * 1000 },
    { name: 'replay' },
  )
  await xeroQueue.upsertJobScheduler('xero-pending', { every: 15_000 }, {
    name: 'pending', opts: { removeOnComplete: 20, removeOnFail: 20 },
  })
  await outboxDispatchQueue.upsertJobScheduler(
    'outbox-dispatch-every-10-sec',
    { every: 10 * 1000 },
    { name: 'dispatch' },
  )
}



// ─── Webhook Replay Worker ─────────────────────────────────────────────────

const webhookReplayWorker = new Worker(
  'webhook-replay',
  async () => {
    const summary = await replayPendingWebhooks(10)
    if (summary.processed || summary.failed) console.log('[WebhookReplay]', summary)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 },
)

// ─── Outbox Dispatch Worker (core -> business, ADR-0007) ────────────────────

const outboxDispatchWorker = new Worker(
  'outbox-dispatch',
  async () => {
    await dispatchTextBack().catch(() => console.warn('[TextBack] Dispatch unavailable'))
    const summary = await OutboxService.dispatchPending(20)
    if (summary.sent || summary.failed) console.log('[OutboxDispatch]', summary)
    const partner = await PartnerWebhookService.dispatchPending(20)
    if (partner.sent || partner.failed) console.log('[PartnerWebhooks]', partner)
  },
  { connection: redisConnection, autorun: false, concurrency: 1 },
)

// ─── Start All Workers ────────────────────────────────────────────────────

const workers = [
  documentOcrWorker, xeroSyncWorker, vapiTranscriptWorker, licenceVerifyWorker,
  reminderWorker, cleanupWorker, licenceScheduleWorker, webhookReplayWorker, outboxDispatchWorker,
]
const queues = [reminderQueue, xeroQueue, cleanupQueue, licenceVerifyQueue, licenceScheduleQueue, webhookReplayQueue, outboxDispatchQueue]
let stopping = false

async function shutdown(code: number) {
  if (stopping) return
  stopping = true
  const deadline = setTimeout(() => process.exit(1), 30_000)
  deadline.unref()
  try {
    // A running job may still need to enqueue a delivery before it can finish.
    await Promise.all(workers.map(worker => worker.close()))
    await Promise.all(queues.map(queue => queue.close()))
    await redisConnection.quit()
    process.exit(code)
  } catch {
    process.exit(1)
  }
}

async function startWorkers() {
  await assertCoreRole('tm_core_worker')
  await Promise.all(workers.map(worker => worker.waitUntilReady()))
  await registerSchedules()
  if (stopping) return
  for (const worker of workers) {
    worker.on('failed', (job, error) => {
      console.error('Core job failed', { queue: worker.name, attempt: job?.attemptsMade, error: error.name })
    })
    worker.on('error', error => console.error('Core worker error', { queue: worker.name, error: error.name }))
    worker.run().catch((err) => {
      console.error('Core worker stopped', { queue: worker.name, error: err.name })
      return shutdown(1)
    })
  }
  console.log('Core worker ready', workers.map(worker => worker.name).join(', '))
}
startWorkers().catch((err) => {
  console.error('Core worker startup failed. Check tm_core_worker and Redis.', { error: err.name })
  process.exit(1)
})

process.once('SIGTERM', () => shutdown(0))
process.once('SIGINT', () => shutdown(0))
