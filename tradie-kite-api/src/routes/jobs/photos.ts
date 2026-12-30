import { createHash } from 'node:crypto'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { jobPhotoNameSchema } from '@tradiemate/contracts'
import { db } from '../../config/db'
import { getR2Client } from '../../config/r2'
import { jobMedia } from '../../db/schema/job-operations'
import { jobs } from '../../db/schema/jobs'
import { profiles } from '../../db/schema/profiles'
import { getObjectBuffer, uploadToS3 } from '../../services/s3.service'
import { AppError } from '../../utils/errors'
import { attachedPhotoKey } from '../../utils/job-photo-key'
import { requireTenant } from '../../utils/tenant'

const limit = 3 * 1024 * 1024
const maxPhotos = 12
const uuid = z.string().uuid()
const unavailable = () => new AppError('Photo not found.', 404, 'JOB_PHOTO_NOT_FOUND')
const full = () => new AppError('This job already has 12 photos.', 409, 'JOB_PHOTO_LIMIT')
const invalid = () => new AppError('Choose a JPEG or PNG up to 3 MB.', 422, 'INVALID_JOB_PHOTO')

async function photoScope(orgId: string, id: string) {
  if (!uuid.safeParse(id).success) throw unavailable()
  const where = and(eq(jobs.orgId, orgId), eq(jobs.id, id))
  const [record] = await db.select({ photos: jobs.photos }).from(jobs).where(where).limit(1)
  if (!record) throw unavailable()
  return { where, keys: record.photos ?? [] }
}

export function registerJobPhotos(app: FastifyInstance) {
  // Each photo is replayed separately, outside the potentially long /sync batch.
  app.put<{ Params: { id: string } }>('/:id/photos', { bodyLimit: limit * 4 / 3 + 512 }, async (request, reply) => {
    const { orgId } = requireTenant(request)
    const id = request.params.id.toLowerCase()
    const { keys, where } = await photoScope(orgId, id)
    const parsed = z.object({ dataUrl: z.string() }).strict().safeParse(request.body)
    if (!parsed.success) throw invalid()
    const match = /^data:image\/(jpeg|png);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(parsed.data.dataUrl)
    if (!match) throw invalid()
    const bytes = Buffer.from(match[2], 'base64')
    const jpeg = match[1] === 'jpeg'
    const magic = Buffer.from(jpeg ? 'ffd8ff' : '89504e470d0a1a0a', 'hex')
    if (bytes.length <= magic.length || bytes.length > limit || !bytes.subarray(0, magic.length).equals(magic)) {
      throw invalid()
    }
    const hash = createHash('sha256').update(bytes).digest('hex')
    const name = hash + (jpeg ? '.jpg' : '.png')
    const existing = attachedPhotoKey(keys, orgId, id, name)
    const key = existing ?? `job-photos/${orgId}/${id}/${name}`
    reply.header('Cache-Control', 'private, no-store')
    if (!existing) {
      if (keys.length >= maxPhotos) throw full()
      if (!getR2Client()) throw new AppError('Photo storage is unavailable.', 503, 'STORAGE_UNAVAILABLE')
      await uploadToS3(key, bytes, `image/${match[1]}`)
      const [saved] = await db.update(jobs).set({
        photos: sql`case when ${key} = any(${jobs.photos}) then ${jobs.photos}
          else array_append(${jobs.photos}, ${key}::text) end`,
        updatedAt: new Date(),
      }).where(and(where, sql`(coalesce(cardinality(${jobs.photos}), 0) < ${maxPhotos}
        or ${key} = any(${jobs.photos}))`)).returning({ id: jobs.id })
      if (!saved) throw full()
    }
    return { success: true, data: { key } }
  })

  app.get<{ Params: { id: string; name: string } }>('/:id/photos/:name', async (request, reply) => {
    const { orgId } = requireTenant(request)
    const { id, name } = request.params
    if (!jobPhotoNameSchema.safeParse(name).success) throw unavailable()
    const { keys } = await photoScope(orgId, id)
    const key = attachedPhotoKey(keys, orgId, id, name)
    if (!key) throw unavailable()
    const { buffer } = await getObjectBuffer(key)
    if (buffer.length > limit) throw invalid()
    const mime = name.endsWith('.png') ? 'image/png' : 'image/jpeg'
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: { dataUrl: `data:${mime};base64,${buffer.toString('base64')}` } }
  })

  app.delete<{ Params: { id: string; name: string } }>('/:id/photos/:name', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { orgId, profileId, accountId } = requireTenant(request)
    const expected = request.headers['x-expected-profile-id']
    const { id, name } = request.params
    if (!uuid.safeParse(expected).success || !uuid.safeParse(id).success || !jobPhotoNameSchema.safeParse(name).success) {
      throw new AppError('Check the profile, job and photo name.', 422, 'VALIDATION_ERROR')
    }
    const changed = () => new AppError('Check your active profile and retry.', 409, 'PROFILE_ENDED')
    if (expected !== profileId) throw changed()
    const jobId = id.toLowerCase()
    await db.transaction(async tx => {
      // Match the lock order used by completion proof and account closure.
      const [active] = await tx.select({ id: profiles.id }).from(profiles).where(and(
        eq(profiles.orgId, orgId), eq(profiles.id, profileId),
        eq(profiles.accountId, accountId), eq(profiles.status, 'active'),
      )).for('share')
      if (!active) throw changed()
      const scope = and(eq(jobs.orgId, orgId), eq(jobs.tradieId, accountId), eq(jobs.id, jobId))
      const [job] = await tx.select({ photos: jobs.photos }).from(jobs).where(scope).for('update')
      if (!job) throw new AppError('Job not found.', 404, 'JOB_NOT_FOUND')
      const photos = job.photos ?? []
      const key = attachedPhotoKey(photos, orgId, jobId, name)
      if (!key) return // Already detached, including retries after a lost response.

      const [proof] = await tx.select({ id: jobMedia.id }).from(jobMedia).where(and(
        eq(jobMedia.orgId, orgId), eq(jobMedia.jobId, jobId),
        eq(jobMedia.fileKey, key), isNotNull(jobMedia.completionProofId),
      )).limit(1)
      if (proof) throw new AppError('This photo is part of the completion proof.', 409, 'JOB_PHOTO_IN_PROOF')
      // Only detach the reference. Re-uploads of the same bytes share the private object.
      await tx.update(jobs).set({ photos: photos.filter(photo => photo !== key), updatedAt: new Date() }).where(scope)
    })
    return { success: true, data: { jobId, name } }
  })
}
