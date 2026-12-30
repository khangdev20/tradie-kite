import { and, eq } from 'drizzle-orm'
import type { JobCompletionProofBody, JobCompletionProofResponse } from '@tradiemate/contracts'
import { db, type DbTransaction } from '../config/db'
import { jobCompletionProofs, jobMedia } from '../db/schema/job-operations'
import { jobs } from '../db/schema/jobs'
import { profiles } from '../db/schema/profiles'
import { AppError } from '../utils/errors'
import { attachedPhotoKey, jobPhotoName } from '../utils/job-photo-key'
import { EntitlementService } from './entitlement.service'

type Scope = { orgId: string; accountId: string; profileId: string }
type Result = JobCompletionProofResponse['data']
type Photo = JobCompletionProofBody['photos'][number]

function byKindAndName(a: Photo, b: Photo) {
  if (a.kind !== b.kind) return a.kind === 'before' ? -1 : 1
  return a.name.localeCompare(b.name)
}

async function readPhotos(tx: DbTransaction, orgId: string, jobId: string, proofId: string) {
  const rows = await tx.select({ key: jobMedia.fileKey, kind: jobMedia.kind }).from(jobMedia)
    .where(and(eq(jobMedia.orgId, orgId), eq(jobMedia.jobId, jobId), eq(jobMedia.completionProofId, proofId)))
  return rows.map(({ key, kind }): Photo => {
    const name = jobPhotoName(key, orgId, jobId)
    if (!name || kind === 'receipt') throw new Error('Invalid proof media')
    return { name, kind }
  }).sort(byKindAndName)
}

// Serialize competing submissions on the job even when no proof exists yet.
// A replay stays valid across invoice changes and after the sync receipt expires.
export async function jobCompletionProof(
  { orgId, accountId, profileId }: Scope, jobId: string, input?: JobCompletionProofBody,
): Promise<{ created: boolean; data: Result }> {
  return db.transaction(async tx => {
    // Account closure locks profiles before anonymising jobs. Recheck after acquiring that lock.
    const [active] = await tx.select({ id: profiles.id }).from(profiles).where(and(
      eq(profiles.orgId, orgId), eq(profiles.id, profileId),
      eq(profiles.accountId, accountId), eq(profiles.status, 'active'),
    )).for('share')
    if (!active) throw new AppError('Check your active profile and retry.', 409, 'PROFILE_ENDED')
    const { planCode } = await EntitlementService.getEffectiveEntitlements(accountId, tx)
    if (planCode !== 'FREE' && planCode !== 'SOLO') {
      throw new AppError('Completion proof is unavailable for this plan.', 403, 'COMPLETION_PROOF_UNAVAILABLE')
    }

    const [job] = await tx.select({
      status: jobs.status, completedAt: jobs.completedAt, photos: jobs.photos,
    }).from(jobs).where(and(
      eq(jobs.orgId, orgId), eq(jobs.id, jobId), eq(jobs.tradieId, accountId),
    )).for(input ? 'update' : 'share')
    if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')

    const data: Result = { jobId, completedAt: job.completedAt?.toISOString() ?? null, proof: null }
    const summary = input?.summary || null
    const photos = input ? [...input.photos].sort(byKindAndName) : []
    const [existing] = await tx.select().from(jobCompletionProofs)
      .where(and(eq(jobCompletionProofs.orgId, orgId), eq(jobCompletionProofs.jobId, jobId)))
    if (existing) {
      const saved = await readPhotos(tx, orgId, jobId, existing.id)
      if (input && (existing.recordedByProfileId !== profileId || existing.summary !== summary ||
          saved.length !== photos.length ||
          saved.some((p, i) => p.name !== photos[i].name || p.kind !== photos[i].kind))) {
        throw new AppError('A different proof has already been saved.', 409, 'COMPLETION_PROOF_CONFLICT')
      }
      data.proof = {
        id: existing.id, summary: existing.summary, photos: saved,
        recordedByProfileId: existing.recordedByProfileId, recordedAt: existing.recordedAt.toISOString(),
      }
      return { created: false, data }
    }
    if (!input) return { created: false, data }
    if (!job.completedAt || !['COMPLETED', 'INVOICED'].includes(job.status)) {
      throw new AppError('Confirm job completion before saving proof.', 409, 'JOB_NOT_COMPLETED')
    }
    const media = photos.map(({ name, kind }) => {
      const fileKey = attachedPhotoKey(job.photos ?? [], orgId, jobId, name)
      if (!fileKey) throw new AppError('Upload all selected photos to this job first.', 409, 'JOB_PHOTO_NOT_ATTACHED')
      return { orgId, jobId, kind, fileKey, showOnSite: false }
    })
    const [proof] = await tx.insert(jobCompletionProofs).values({
      orgId, jobId, recordedByProfileId: profileId, summary,
    }).returning()
    if (media.length) {
      await tx.insert(jobMedia).values(media.map(row => ({ ...row, completionProofId: proof.id })))
    }
    data.proof = {
      id: proof.id, summary, photos, recordedByProfileId: profileId, recordedAt: proof.recordedAt.toISOString(),
    }
    return { created: true, data }
  })
}
