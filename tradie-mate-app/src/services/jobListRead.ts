import api from './apiService'
import type { LocalJobInput } from '../offline/repositories/jobRepository'

export type ListedJob = LocalJobInput & {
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

export async function readJobs(limit?: number): Promise<ListedJob[]> {
  const response = (limit ? await api.get('/jobs', { params: { limit } }) : await api.get('/jobs')) as any
  const jobs = response?.data?.jobs
  if (response?.success !== true || !Array.isArray(jobs) || !jobs.every(validJob)) throw new Error('Invalid jobs')
  return jobs
}
