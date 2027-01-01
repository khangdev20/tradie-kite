import { Queue, Worker, type ConnectionOptions } from 'bullmq'
import IORedis from 'ioredis'
import { assertBusinessRole, db } from '@tradiemate/business-db'
import { BUSINESS_QUEUES, type ApplyEventJob, type BuildSiteJob } from '@tradiemate/contracts'
import { env } from './config/env'
import { createCoreClient, runReviewDispatch } from './core-client'
import { applyEvent } from './jobs/apply-event'
import { reconcile, requeueBuilds, type ReconcileProgress } from './jobs/reconcile'

const connection = new IORedis(env.BUSINESS_REDIS_URL, { maxRetriesPerRequest: null }) as unknown as ConnectionOptions
const database = db()
const startup = assertBusinessRole(database, 'tm_business_worker')
startup.catch((error) => {
  console.error(error)
  process.exit(1)
})
const core = createCoreClient(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
const includeWebsiteBuilds = env.BUSINESS_WORKER_MODE === 'all'

let buildQueue: Queue<BuildSiteJob> | undefined
let buildSiteWorker: Worker<BuildSiteJob> | undefined
let enqueueBuild: ((input: BuildSiteJob) => Promise<void>) | undefined

// apply-event: write to event_inbox idempotently and upsert the cache by version.
// In panel mode, never enqueues Astro `build-site` jobs (ADR-0173).
const applyEventWorker = new Worker<ApplyEventJob>(
  BUSINESS_QUEUES.applyEvent,
  async (job) => { await startup; return applyEvent(database, job.data, enqueueBuild) },
  { connection, settings: { backoffStrategy: (attempts) => Math.min(10_000 * 2 ** (attempts - 1), 5 * 60_000) } },
)

const scheduleQueue = new Queue('business-schedule', { connection })
const scheduleWorker = new Worker(
  'business-schedule',
  async (job) => {
    await startup
    if (job.name === 'review-requests') {
      return runReviewDispatch(env.CORE_API_URL, env.INTERNAL_SERVICE_TOKEN)
    }
    if (job.name === 'reconcile') {
      const progress = typeof job.progress === 'object' ? job.progress as ReconcileProgress : undefined
      return reconcile(database, core, enqueueBuild, { progress, save: (value) => job.updateProgress(value) })
    }
    if (job.name === 'requeue-builds' && enqueueBuild) {
      return requeueBuilds(database, enqueueBuild)
    }
  },
  { connection },
)

async function startWorkers(): Promise<void> {
  await startup

  const workers: Worker[] = [applyEventWorker, scheduleWorker]

  if (includeWebsiteBuilds) {
    const [{ buildSite }, { r2Client }] = await Promise.all([
      import('./jobs/build-site.js'),
      import('./r2.js'),
    ])
    const s3 = r2Client()
    buildQueue = new Queue<BuildSiteJob>(BUSINESS_QUEUES.buildSite, { connection })
    enqueueBuild = async (input: BuildSiteJob) => {
      await buildQueue!.add('build', input, {
        jobId: input.versionId, attempts: 5, backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
      })
    }
    buildSiteWorker = new Worker<BuildSiteJob>(
      BUSINESS_QUEUES.buildSite,
      async (job) => { await startup; return buildSite(database, s3, job.data) },
      { connection, concurrency: 1 },
    )
    workers.push(buildSiteWorker)
  }

  for (const worker of workers) {
    worker.on('failed', (job, err) => {
      const attempts = job?.opts.attempts ?? 1
      if (job && job.attemptsMade >= attempts) console.error('Business job exhausted retries', {
        queue: worker.name, jobId: job.id, error: err.name,
      })
    })
  }

  await scheduleQueue.add('review-requests', {}, {
    repeat: { every: 60_000 }, jobId: 'review-requests', removeOnComplete: true, removeOnFail: 25,
  })
  await scheduleQueue.add('reconcile', {}, {
    repeat: { pattern: '0 3 * * *', tz: 'Australia/Brisbane' },
    jobId: 'reconcile-daily',
    attempts: 4, backoff: { type: 'exponential', delay: 60_000 },
  })
  if (includeWebsiteBuilds) {
    await scheduleQueue.add('requeue-builds', {}, {
      repeat: { every: 60_000 },
      jobId: 'requeue-builds',
    })
  }

  console.info(
    includeWebsiteBuilds
      ? 'Business worker started: apply-event, build-site, schedules'
      : 'Business Panel worker started (panel mode): apply-event, schedules',
  )
}

startWorkers().catch((err) => {
  console.error('Failed to start Business worker:', err)
  process.exit(1)
})

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received, closing worker`)
  await Promise.allSettled([
    applyEventWorker.close(),
    ...(buildSiteWorker ? [buildSiteWorker.close()] : []),
    ...(buildQueue ? [buildQueue.close()] : []),
    scheduleWorker.close(),
    scheduleQueue.close(),
  ])
  process.exit(0)
}
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
