import catalog from '@tradiemate/domain/trade-specialties.json'
import { matchHoursSchema } from '../../services/match-hours'
import { hoursInstalled, ownerHours } from '../../services/match-settings'
import { FastifyInstance } from 'fastify'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../config/db'
import { tradies as t } from '../../db/schema/tradies'
import { requireAuth } from '../../middleware/auth.middleware'
import { AppError } from '../../utils/errors'

const fee = z.number().int().min(0).max(2147483647).nullable().optional()
const edit = z
  .object({
    tradeSpecialties: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    matchHours: matchHoursSchema.nullable().optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    enabled: z.boolean().optional(),
    businessName: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(150).optional(),
    serviceSuburbs: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
    serviceAreaLat: z.number().min(-45).max(-9).nullable().optional(),
    serviceAreaLng: z.number().min(110).max(155).nullable().optional(),
    hourlyRateCents: fee,
    calloutFeeCents: fee,
    hourlyRatePublic: z.boolean().optional(),
    availableNow: z.boolean().optional(),
    emergencyCallouts: z.boolean().optional(),
  })
  .strict()
  .refine(
    (v) =>
      (v.serviceAreaLat == null) === (v.serviceAreaLng == null) &&
      (v.serviceAreaLat === undefined) === (v.serviceAreaLng === undefined),
    { message: 'Provide both map coordinates or clear both.' },
  )

const fields = {
  publicProfileSlug: t.publicProfileSlug,
  publicProfileEnabled: t.publicProfileEnabled,
  businessName: t.businessName,
  firstName: t.firstName,
  lastName: t.lastName,
  tradeType: t.tradeType,
  tradeSpecialties: t.tradeSpecialties,
  bio: t.bio,
  serviceSuburbs: t.serviceSuburbs,
  serviceAreaLat: t.serviceAreaLat,
  serviceAreaLng: t.serviceAreaLng,
  hourlyRateCents: t.hourlyRateCents,
  hourlyRatePublic: t.hourlyRatePublic,
  calloutFeeCents: t.calloutFeeCents,
  availableNow: t.availableNow,
  emergencyCallouts: t.emergencyCallouts,
}
const own = (id: string) => and(eq(t.id, id), eq(t.isActive, true), isNull(t.deletedAt))

export function registerProfileEditor(app: FastifyInstance) {
  app.get('/profile/public', { preHandler: [requireAuth] }, async (request, reply) => {
    const [data] = await db.select(fields).from(t).where(own(request.tradie.id))
    if (!data) throw new AppError('Account not found.', 404, 'NOT_FOUND')
    reply.header('Cache-Control', 'no-store')
    const settings = await ownerHours(db, request.tradie.id, await hoursInstalled())
    return {
      success: true,
      data: { ...data, ...settings, specialtyOptions: Object.keys(catalog[data.tradeType]) },
    }
  })
  app.patch('/profile/public', { preHandler: [requireAuth] }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const parsed = edit.safeParse(request.body)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      throw new AppError(`${issue.path.join('.')}: ${issue.message}`, 422, 'VALIDATION')
    }
    const { slug, enabled, serviceAreaLat, serviceAreaLng, matchHours, ...details } = parsed.data
    try {
      const installed = await hoursInstalled()
      const data = await db.transaction(async (tx) => {
        const [current] = await tx.select(fields).from(t).where(own(request.tradie.id)).for('update')
        if (!current) throw new AppError('Account not found.', 404, 'NOT_FOUND')
        const specialtyOptions = Object.keys(catalog[current.tradeType])
        if (details.tradeSpecialties) {
          if (
            details.tradeSpecialties.some(
              (value) => !specialtyOptions.includes(value) && !current.tradeSpecialties?.includes(value),
            )
          )
            throw new AppError('Choose a specialty for your trade.', 422, 'INVALID_SPECIALTY')
          details.tradeSpecialties = [...new Set(details.tradeSpecialties)]
        }
        if (enabled ?? current.publicProfileEnabled) {
          if (!(slug ?? current.publicProfileSlug))
            throw new AppError('Enter a profile slug before publishing.', 422, 'SLUG_REQUIRED')
          if (!(details.serviceSuburbs ?? current.serviceSuburbs)?.length)
            throw new AppError('Add a service suburb before publishing.', 422, 'SUBURB_REQUIRED')
        }
        const [updated] = await tx
          .update(t)
          .set({
            ...details,
            publicProfileSlug: slug,
            publicProfileEnabled: enabled,
            serviceAreaLat: serviceAreaLat == null ? serviceAreaLat : String(serviceAreaLat),
            serviceAreaLng: serviceAreaLng == null ? serviceAreaLng : String(serviceAreaLng),
            updatedAt: new Date(),
          })
          .where(own(request.tradie.id))
          .returning(fields)
        const settings = await ownerHours(tx, request.tradie.id, installed, matchHours)
        return { ...updated, ...settings, specialtyOptions }
      })
      return { success: true, data }
    } catch (error) {
      const pg = error as { code?: string; cause?: { code?: string } }
      if (pg.code === '23505' || pg.cause?.code === '23505')
        throw new AppError('This profile slug is taken.', 409, 'SLUG_TAKEN')
      throw error
    }
  })
}
