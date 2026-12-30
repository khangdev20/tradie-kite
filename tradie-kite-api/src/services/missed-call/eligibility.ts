import type { JobStatus } from '../job.service'

export type VoiceScope = { orgId: string; profileId: string; accountId: string }
export type VoiceJob = {
  id: string
  orgId: string
  tradieId: string
  assignedProfileId: string | null
  version: number
  status: JobStatus
  startedAt: number | null
}

type VoiceGrant = {
  scope: VoiceScope
  jobId: string
  version: number
  startedAt: number
  confirmedAt: number
}

// Trusted Core snapshot, never taken from a webhook or a client payload.
// All times are server timestamps in milliseconds.
export type VoiceAccess = {
  scope: VoiceScope // Fixed binding of the verified pilot line.
  activeScope: VoiceScope
  enabled: boolean // Independent pilot switch. Legacy Vapi settings cannot grant access.
  permission: boolean // Current permission, including active account, organisation and profile.
  windowStart: number
  windowEnd: number
  personalOwner: boolean
  jobs: VoiceJob[]
  grants: VoiceGrant[]
}

const maxJobAge = 12 * 60 * 60 * 1000

export function sameScope(a: VoiceScope, b: VoiceScope): boolean {
  return a.orgId === b.orgId && a.profileId === b.profileId && a.accountId === b.accountId
}

// An accepted call may finish if the job ends. Revocation still applies immediately.
export function scopeAllowed(access: VoiceAccess, now: number): boolean {
  const { scope, activeScope, windowStart, windowEnd } = access
  return access.enabled === true && access.permission === true &&
    !!scope.orgId && !!scope.accountId && !!scope.profileId && sameScope(scope, activeScope) &&
    Number.isSafeInteger(now) && Number.isSafeInteger(windowStart) && Number.isSafeInteger(windowEnd) &&
    windowStart <= now && now < windowEnd
}

function currentWork(access: VoiceAccess, job: VoiceJob, now: number): job is VoiceJob & { startedAt: number } {
  const { scope } = access
  return !!job.id && job.orgId === scope.orgId && job.status === 'IN_PROGRESS' &&
    (job.assignedProfileId === scope.profileId ||
      (job.assignedProfileId === null && access.personalOwner === true && job.tradieId === scope.accountId)) &&
    Number.isSafeInteger(job.version) && job.version > 0 &&
    job.startedAt !== null && Number.isSafeInteger(job.startedAt) &&
    job.startedAt <= now && now - job.startedAt < maxJobAge
}

export function eligibleJob(access: VoiceAccess, now: number): string | null {
  if (!scopeAllowed(access, now)) return null
  const match = access.jobs.find(job => currentWork(access, job, now) && access.grants.some(grant =>
    sameScope(grant.scope, access.scope) && grant.jobId === job.id &&
    grant.version === job.version && grant.startedAt === job.startedAt &&
    grant.confirmedAt >= job.startedAt && grant.confirmedAt >= access.windowStart && grant.confirmedAt <= now))
  return match?.id ?? null
}

// Explicit online confirmation also works after a queued start has synced.
// Confirming again cannot extend the 12 hours measured from the job start.
export function confirmOnline(access: VoiceAccess, jobId: string, version: number, now: number): VoiceAccess {
  const job = access.jobs.find(row => row.id === jobId && row.orgId === access.scope.orgId)
  if (!job || job.version !== version || !scopeAllowed(access, now) || !currentWork(access, job, now)) return access
  const grant = { scope: { ...access.scope }, jobId, version, startedAt: job.startedAt, confirmedAt: now }
  return { ...access, grants: [...access.grants.filter(g => g.jobId !== jobId), grant] }
}

// Only a newly committed online transition may activate automatically. A replay
// can advance Core's view of a job (including its end) but cannot mint a grant.
export function observeJob(access: VoiceAccess, job: VoiceJob, source: 'online' | 'sync', now: number): VoiceAccess {
  if (job.orgId !== access.scope.orgId) return access
  const prior = access.jobs.find(row => row.id === job.id && row.orgId === job.orgId)
  if (prior && job.version <= prior.version) return access
  if (prior && ['COMPLETED', 'CANCELLED', 'INVOICED'].includes(prior.status) &&
      !['CANCELLED', 'INVOICED'].includes(job.status)) return access
  const next = {
    ...access,
    jobs: [...access.jobs.filter(row => row !== prior), { ...job }],
    grants: access.grants.filter(grant => grant.jobId !== job.id),
  }
  if (source === 'online' && prior && job.version === prior.version + 1 &&
      job.startedAt !== null && job.startedAt >= access.windowStart &&
      ['UPCOMING', 'COMMUTING', 'ARRIVED'].includes(prior.status) && job.status === 'IN_PROGRESS') {
    return confirmOnline(next, job.id, job.version, now)
  }
  return next
}
