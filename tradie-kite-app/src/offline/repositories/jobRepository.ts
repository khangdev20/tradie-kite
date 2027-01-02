import { saveSnapshot, snapshot, snapshotOwner } from '../snapshots'

export interface LocalJobInput {
  id: string
  version?: number
  title: string
  status: string
  description?: string | null
  address?: string | null
  customerName?: string | null
  scheduledAt?: string | null
  appointmentTimeZone?: string | null
  photos?: string[] | null
  notes?: string | null
}

export async function saveLocalJobs(rows: LocalJobInput[]): Promise<void> {
  saveSnapshot(snapshotOwner(), 'jobs', rows)
}

export async function getLocalJobs(): Promise<LocalJobInput[]> {
  const jobs = snapshot<LocalJobInput[]>('jobs')
  return Array.isArray(jobs) ? jobs : []
}
