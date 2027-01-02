import type { QueueItem } from '../hooks/useOfflineQueue'
import type { LocalJobInput } from './repositories/jobRepository'
import type { ListedJob } from '../services/jobListRead'
import { snapshot } from './snapshots'

export function localJob(id: string) {
  const listed = snapshot<LocalJobInput[]>('jobs')?.find(row => row.id === id)
  const detail = snapshot<LocalJobInput>('job:' + id)
  if (!listed || !detail) return listed ?? detail
  const latest = (detail.version ?? 0) >= (listed.version ?? 0)
    ? { ...listed, ...detail } : { ...detail, ...listed }
  return { ...latest, photos: Array.from(new Set([...(detail.photos ?? []), ...(listed.photos ?? [])])) }
}

// Project queued work over the last server snapshot, never over another projection.
export function pendingJobs(rows: ListedJob[], queue: QueueItem[]): ListedJob[] {
  const jobs = new Map(rows.map(job => [job.id, job]))
  const held = new Set<string>()
  for (const { action, payload, statusConflict } of queue) {
    if (!payload) continue
    if (action === 'CREATE_JOB' && payload.id) {
      jobs.set(payload.id, { ...payload, status: 'UPCOMING', version: 1 })
    }
    const job = jobs.get(payload.jobId)
    if (!job) continue
    if (action === 'UPDATE_STATUS') {
      if (held.has(job.id) || statusConflict || !Number.isSafeInteger(payload.expectedVersion) ||
          job.version !== payload.expectedVersion) {
        held.add(job.id)
        continue
      }
      jobs.set(job.id, {
        ...job, status: payload.status,
        version: payload.expectedVersion + 1,
      })
    }
    if (action === 'UPDATE_NOTES') jobs.set(job.id, { ...job, notes: payload.notes })
  }
  return Array.from(jobs.values())
}
