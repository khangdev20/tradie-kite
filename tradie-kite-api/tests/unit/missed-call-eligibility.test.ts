import { describe, expect, it } from 'vitest'
import {
  confirmOnline, eligibleJob, observeJob, scopeAllowed, type VoiceJob,
} from '../../src/services/missed-call/eligibility'
import { voiceAccess } from '../fixtures/missed-call-scope'

const now = Date.UTC(2026, 11, 31)
const expiry = now + 12 * 60 * 60 * 1000

describe('ADR-0152 trusted work status', () => {
  it('requires the pilot switch and permission regardless of legacy settings or a paid plan', () => {
    const legacy = { ...voiceAccess(now), isEnabled: true, plan: 'TEAM' }
    expect(eligibleJob({ ...legacy, enabled: false }, now)).toBeNull()
    expect(eligibleJob({ ...legacy, permission: false }, now)).toBeNull()
    expect(eligibleJob({ ...legacy, grants: [] }, now)).toBeNull()
    const free = { ...legacy, isEnabled: false, plan: 'FREE' }
    expect(eligibleJob(free, now)).toBe('job-a')
  })

  it.each(['orgId', 'profileId', 'accountId'] as const)('checks %s on both the active session and grant', field => {
    const access = voiceAccess(now)
    access.activeScope[field] = 'other'
    expect(scopeAllowed(access, now)).toBe(false)
    expect(eligibleJob(access, now)).toBeNull()
    access.scope[field] = 'other'
    access.jobs[0].orgId = access.scope.orgId
    access.jobs[0].assignedProfileId = access.scope.profileId
    expect(eligibleJob(access, now)).toBeNull()
  })

  it('only permits unassigned work for the owner of their own personal job', () => {
    const access = voiceAccess(now)
    const job = access.jobs[0]
    job.assignedProfileId = 'other-profile'
    expect(eligibleJob(access, now)).toBeNull()
    job.assignedProfileId = null
    expect(eligibleJob(access, now)).toBe(job.id)
    expect(eligibleJob({ ...access, personalOwner: false }, now)).toBeNull()
    job.tradieId = 'someone-else'
    expect(eligibleJob(access, now)).toBeNull()
    job.assignedProfileId = access.scope.profileId
    expect(eligibleJob({ ...access, personalOwner: false }, now)).toBe(job.id)
    job.orgId = 'other-org'
    expect(eligibleJob(access, now)).toBeNull()
  })

  it.each(['DRAFT', 'UPCOMING', 'COMMUTING', 'ARRIVED', 'COMPLETED', 'CANCELLED', 'INVOICED'] as const)(
    'never admits a new session on %s', status => {
      const access = voiceAccess(now)
      access.jobs[0].status = status
      expect(eligibleJob(access, now)).toBeNull()
    })

  it('requires a matching job, version and start even when another job is in progress', () => {
    const access = voiceAccess(now)
    const [job] = access.jobs
    const wrong: VoiceJob[] = [
      { ...job, id: 'job-b' }, { ...job, version: job.version + 1 }, { ...job, startedAt: null },
      { ...job, startedAt: now - 1 }, { ...job, startedAt: now + 1 },
    ]
    expect(eligibleJob({ ...access, jobs: wrong }, now)).toBeNull()
    expect(eligibleJob({ ...access, jobs: [wrong[0], job] }, now)).toBe(job.id)
  })

  it('bounds calls by the trial window and the job age, including after manual confirmation', () => {
    const access = voiceAccess(now)
    expect(scopeAllowed(access, access.windowStart - 1)).toBe(false)
    expect(scopeAllowed(access, access.windowEnd)).toBe(false)
    expect(scopeAllowed(access, Number.NaN)).toBe(false)
    expect(eligibleJob(access, now - 1)).toBeNull()
    expect(eligibleJob({ ...access, windowStart: now + 1 }, now + 1)).toBeNull()
    access.windowEnd = expiry + 1_000
    const reconfirmed = confirmOnline(access, 'job-a', 2, expiry - 1)
    expect(eligibleJob(reconfirmed, expiry - 1)).toBe('job-a')
    expect(eligibleJob(reconfirmed, expiry)).toBeNull()
    expect(eligibleJob(confirmOnline(reconfirmed, 'job-a', 2, expiry), expiry)).toBeNull()
  })

  it('blocks offline starts, including a duplicate delivered online, until explicitly confirmed', () => {
    const access = voiceAccess(now)
    const [started] = access.jobs
    const arrived: VoiceJob = { ...started, version: 1, status: 'ARRIVED', startedAt: null }
    const synced = observeJob({ ...access, jobs: [arrived], grants: [] }, started, 'sync', now)
    expect(eligibleJob(synced, now)).toBeNull()
    expect(observeJob(synced, started, 'online', now + 1)).toBe(synced)
    expect(confirmOnline(synced, started.id, 1, now + 1)).toBe(synced)
    const confirmed = confirmOnline(synced, started.id, started.version, now + 1)
    expect(eligibleJob(confirmed, now + 1)).toBe(started.id)
    expect(observeJob(confirmed, started, 'sync', now + 2)).toBe(confirmed)
    const later = { ...started, version: 3, startedAt: now + 2 }
    expect(eligibleJob(observeJob(confirmed, later, 'sync', now + 2), now + 2)).toBeNull()
  })

  it('does not auto-activate on a missing or delayed transition from before the trial window', () => {
    const access = voiceAccess(now)
    const [started] = access.jobs
    const before = { ...started, version: 1, status: 'UPCOMING' as const, startedAt: null }
    const pending = { ...access, jobs: [before], grants: [] }
    const old = { ...started, startedAt: access.windowStart - 1 }
    expect(eligibleJob(observeJob(pending, old, 'online', now), now)).toBeNull()
    expect(eligibleJob(observeJob(pending, { ...started, version: 3 }, 'online', now), now)).toBeNull()
    expect(eligibleJob(observeJob(pending, started, 'online', now), now)).toBe(started.id)
  })

  it('prevents an out-of-order start from reopening completed work', () => {
    const access = voiceAccess(now)
    const [started] = access.jobs
    // Until Core receives a queued completion its last committed status is still in force.
    expect(eligibleJob(access, now + 1)).toBe(started.id)
    const ended = observeJob(access, { ...started, version: 3, status: 'COMPLETED' }, 'sync', now + 2)
    expect(eligibleJob(ended, now + 2)).toBeNull()
    expect(observeJob(ended, started, 'online', now + 3)).toBe(ended)
    expect(observeJob(ended, started, 'sync', now + 4)).toBe(ended)
    expect(observeJob(ended, { ...started, version: 4 }, 'online', now + 5)).toBe(ended)
    expect(scopeAllowed(ended, now + 5)).toBe(true)
    expect(scopeAllowed({ ...ended, enabled: false }, now + 5)).toBe(false)
    expect(scopeAllowed({ ...ended, permission: false }, now + 5)).toBe(false)
  })
})
