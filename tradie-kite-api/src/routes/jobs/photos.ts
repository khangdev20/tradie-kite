import { createHash } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db } from '../../config/db'
import { getR2Client } from '../../config/r2'
import { jobs } from '../../db/schema/jobs'
import { getObjectBuffer, uploadToS3 } from '../../services/s3.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'

const limit = 3 * 1024 * 1024
const maxPhotos = 12
const unavailable = () => new AppError('Photo not found.', 404, 'JOB_PHOTO_NOT_FOUND')
const full = () => new AppError('This job already has 12 photos.', 409, 'JOB_PHOTO_LIMIT')
const invalid = () => new AppError('Choose a JPEG or PNG up to 3 MB.', 422, 'INVALID_JOB_PHOTO')

async function photoScope(orgId: string, id: string) {
  if (!z.string().uuid().safeParse(id).success) throw unavailable()
  const where = and(eq(jobs.orgId, orgId), eq(jobs.id, id))
  const [record] = await db.select({ photos: jobs.photos }).from(jobs).where(where).limit(1)
  if (!record) throw unavailable()
  return { where, keys: record.photos ?? [], prefix: `job-photos/${orgId}/${id}/` }
}

export function registerJobPhotos(app: FastifyInstance) {
  // Each photo is replayed separately, outside the potentially long /sync batch.
  app.put<{ Params: { id: string } }>('/:id/photos', { bodyLimit: limit * 4 / 3 + 512 }, async (request, reply) => {
    const { orgId } = requireTenant(request)
    const { prefix, keys, where } = await photoScope(orgId, request.params.id)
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
    const key = prefix + hash + (jpeg ? '.jpg' : '.png')
    reply.header('Cache-Control', 'private, no-store')
    if (!keys.includes(key)) {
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
    if (!/^[a-f0-9]{64}\.(jpg|png)$/.test(name)) throw unavailable()
    const { prefix, keys } = await photoScope(orgId, id)
    const key = prefix + name
    if (!keys.includes(key)) throw unavailable()
    const { buffer } = await getObjectBuffer(key)
    if (buffer.length > limit) throw invalid()
    const mime = name.endsWith('.png') ? 'image/png' : 'image/jpeg'
    reply.header('Cache-Control', 'private, no-store')
    return { success: true, data: { dataUrl: `data:${mime};base64,${buffer.toString('base64')}` } }
  })
}
