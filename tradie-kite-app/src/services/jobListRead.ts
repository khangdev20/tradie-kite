import api from './apiService'
import { allPages } from '../components/shared/activity'
import { snapshotOwner } from '../offline/snapshots'
import { photoRevision } from '../offline/jobPhotos'
import { getLocalJobs, saveLocalJobs, type LocalJobInput } from '../offline/repositories/jobRepository'

export type ListedJob = LocalJobInput & {
  source?: string | null
  enquiryId?: string | null
  lat?: string | number | null
  lng?: string | number | null
  suburb?: string | null
  estimatedDurationMin?: number | null
  customerPhone?: string | null
  urgency?: string | null
}

export function validJob(job: ListedJob) {
  return (
    typeof job?.id === 'string' &&
    !!job.id &&
    typeof job.title === 'string' &&
    typeof job.status === 'string' &&
    (job.scheduledAt == null || Number.isFinite(Date.parse(job.scheduledAt))) &&
    [job.address, job.customerName, job.suburb].every((value) => value == null || typeof value === 'string')
  )
}

export async function savedJobs(): Promise<ListedJob[] | undefined> {
  const rows = await getLocalJobs()
  return rows.length && rows.every(validJob) ? rows : undefined
}

// Jobs and Calendar filter and sort locally. Never publish or cache half a
// schedule if a later page fails or the user changes business during a read.
async function fetchJobs(status?: 'COMPLETED'): Promise<ListedJob[]> {
  const owner = snapshotOwner()
  const jobs = await allPages<ListedJob>(async cursor => {
    const response = await api.get<unknown, {
      success: boolean
      data: { jobs: ListedJob[]; meta?: { nextCursor?: string | null } }
    }>('/jobs', { params: { limit: 100, ...(status && { status }), ...(cursor && { cursor }) } })
    if (owner !== snapshotOwner()) throw new Error('Profile changed')
    const rows = response?.data?.jobs
    const next = response?.data?.meta?.nextCursor
    if (response?.success !== true || !Array.isArray(rows) || !rows.every(validJob) ||
        (next != null && (typeof next !== 'string' || !next))) throw new Error('Invalid jobs')
    return { rows, next }
  })
  if (owner !== snapshotOwner()) throw new Error('Profile changed')
  // Cursor pages can overlap if a booking moves during a read.
  const distinct = new Map<string, ListedJob>()
  for (const job of jobs) {
    if ((distinct.get(job.id)?.version ?? 0) <= (job.version ?? 0)) distinct.set(job.id, job)
  }
  return [...distinct.values()]
}

// A filtered read must not overwrite the full offline schedule.
export function readCompletedJobs() {
  return fetchJobs('COMPLETED')
}

export async function readJobs(): Promise<ListedJob[]> {
  const owner = snapshotOwner()
  const revision = photoRevision
  const jobs = await fetchJobs()
  if (owner !== snapshotOwner()) throw new Error('Profile changed')
  if (revision === photoRevision) {
    await saveLocalJobs(jobs).catch(() => console.warn('Could not save jobs locally'))
  }
  return jobs
}
