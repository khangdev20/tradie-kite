import { observeJob, type VoiceAccess, type VoiceJob, type VoiceScope } from '../../src/services/missed-call/eligibility'

export function voiceAccess(now: number, scope: VoiceScope = {
  orgId: 'org-a', profileId: 'profile-a', accountId: 'account-a',
}): VoiceAccess {
  const job: VoiceJob = {
    id: 'job-a', orgId: scope.orgId, tradieId: scope.accountId, assignedProfileId: scope.profileId,
    status: 'ARRIVED', version: 1, startedAt: null,
  }
  const access: VoiceAccess = {
    scope: { ...scope }, activeScope: { ...scope }, enabled: true, permission: true, personalOwner: true,
    windowStart: now - 60_000, windowEnd: now + 3_600_000, jobs: [job], grants: [],
  }
  return observeJob(access, { ...job, status: 'IN_PROGRESS', version: 2, startedAt: now }, 'online', now)
}
