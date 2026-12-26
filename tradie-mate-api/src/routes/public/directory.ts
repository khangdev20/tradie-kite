import { possibleMatches } from '../../services/match-schedule'
import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm'
import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db } from '../../config/db'
import { tradies as t } from '../../db/schema/tradies'
import { tradeTypeEnum } from '../../db/schema/enums'
import { distanceFrom, matchFilters, matchReasons, matchSchema } from './smart-match'
import { AppError } from '../../utils/errors'

import {
  acceptsRequests,
  publicProfile as eligible,
  submitPublicRequest,
} from '../../services/public-request.service'

const columns = {
  slug: t.publicProfileSlug,
  ownerName: sql<string>`concat_ws(' ', ${t.firstName}, ${t.lastName})`,
  suburb: sql<string | null>`${t.serviceSuburbs}[1]`,
  firstName: t.firstName,
  lastName: t.lastName,
  businessName: t.businessName,
  tradeType: t.tradeType,
  tradeSpecialties: t.tradeSpecialties,
  bio: t.bio,
  avatarUrl: t.avatarUrl,
  serviceSuburbs: t.serviceSuburbs,
  serviceRadiusKm: t.serviceRadiusKm,
  location: sql<{
    lat: number
    lng: number
  } | null>`case when ${t.serviceAreaLat} between -45 and -9 and ${t.serviceAreaLng} between 110 and 155 then json_build_object('lat', ${t.serviceAreaLat}, 'lng', ${t.serviceAreaLng}) end`,
  avgRating: sql<number>`${t.avgRating}::float8`,
  totalReviews: t.totalReviews,
  licenceVerified: t.licenceVerified,
  insuranceVerified: t.insuranceVerified,
  hourlyRatePublic: t.hourlyRatePublic,
  hourlyRateCents: sql<number | null>`case when ${t.hourlyRatePublic} then ${t.hourlyRateCents} end`,
  calloutFeeCents: t.calloutFeeCents,
  availableNow: t.availableNow,
  emergencyCallouts: t.emergencyCallouts,
  weekendWork: t.weekendWork,
  afterHoursWork: t.afterHoursWork,
  avgResponseTimeMin: t.avgResponseTimeMin,
}
const flag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1')
const query = z
  .object({
    trade: z.enum(tradeTypeEnum.enumValues).optional(),
    q: z.string().trim().max(80).optional(),
    suburb: z.string().trim().max(80).optional(),
    freeCallout: flag,
    availableToday: flag,
    emergency: flag,
    sort: z.enum(['rating', 'recommended', 'distance']).default('recommended'),
    limit: z.coerce.number().int().min(1).max(50).default(24),
    offset: z.coerce.number().int().min(0).max(500).default(0),
    lat: z.coerce.number().min(-45).max(-9).optional(),
    lng: z.coerce.number().min(110).max(155).optional(),
    radiusKm: z.coerce.number().min(1).max(150).default(50),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined))

export function registerDirectory(fastify: FastifyInstance) {
  const options = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }
  fastify.post<{ Params: { slug: string } }>(
    '/profiles/:slug/requests',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      bodyLimit: 12_000,
    },
    async (request, reply) => {
      const data = await submitPublicRequest(
        request.params.slug,
        request.headers['idempotency-key'],
        request.body,
      )
      reply.header('Cache-Control', 'no-store')
      return { success: true, data }
    },
  )
  fastify.post(
    '/tradies/match',
    {
      ...options,
      bodyLimit: 4096,
      onResponse: async (_request, reply) => {
        if (reply.statusCode >= 400)
          fastify.log.info(
            { status: reply.statusCode, elapsedMs: Math.round(reply.elapsedTime) },
            'Smart Match',
          )
      },
    },
    async (request, reply) => {
      reply.header('Cache-Control', 'no-store')
      if (process.env.SMART_MATCH_ENABLED === 'false') {
        throw new AppError('Smart Match is unavailable.', 503, 'MATCH_DISABLED')
      }
      const parsed = matchSchema.safeParse(request.body)
      if (!parsed.success) throw new AppError('Invalid match preferences.', 422, 'VALIDATION')
      const input = parsed.data
      const advanced = process.env.SMART_MATCH_ADVANCED_ENABLED !== 'false'
      const p = advanced
        ? input
        : {
            ...input,
            origin: undefined,
            window: undefined,
            specialty: undefined,
            priority: input.priority === 'closest' ? ('rating' as const) : input.priority,
          }
      const { where, order, distance } = matchFilters(p)
      const read = () =>
        db
          .select({ ...columns, id: t.id, distanceKm: distance })
          .from(t)
          .where(and(eligible, acceptsRequests, where))
          .orderBy(...order)
          .limit(p.window ? 8 : 4)
      let rows = await read()
      let possible = new Set<string>()
      if (p.window && rows.length) {
        possible = await possibleMatches(
          rows.map((r) => r.id),
          p.urgency === 'tomorrow',
          p.window,
        ).catch(() => new Set<string>())
        // Re-read public fields after the private checks, including publication and price visibility.
        rows = await read()
        rows.sort(
          (a, b) =>
            (p.emergency ? Number(b.availableNow) - Number(a.availableNow) : 0) ||
            Number(possible.has(b.id)) - Number(possible.has(a.id)),
        )
      }
      const items = rows.slice(0, 4).map((row) => ({
        ...row,
        reasonCodes: matchReasons(p, row),
        distanceKm: row.distanceKm == null ? null : Number(row.distanceKm.toFixed(1)),
        timeFit: possible.has(row.id) ? 'possible' : 'unknown',
      }))
      fastify.log.info(
        {
          matches: items.length,
          unknownTimes: p.window ? items.filter((i) => i.timeFit === 'unknown').length : undefined,
          elapsedMs: Math.round(reply.elapsedTime),
        },
        'Smart Match',
      )
      return { success: true, data: { items, advanced } }
    },
  )

  fastify.get('/tradies', options, async (request, reply) => {
    const parsed = query.safeParse(request.query)
    if (!parsed.success) throw new AppError('Invalid directory filters.', 422, 'VALIDATION')
    const p = parsed.data
    const term = p.q || p.suburb
    const pattern = '%' + (term ?? '').replace(/[\\%_]/g, '\\$&') + '%'
    const hasOrigin = p.lat !== undefined
    const distance = hasOrigin ? distanceFrom(p.lat!, p.lng!) : sql<null>`null::float8`
    const where = and(
      eligible,
      p.trade && eq(t.tradeType, p.trade),
      term
        ? or(
            ilike(t.businessName, pattern),
            sql`concat_ws(' ', ${t.firstName}, ${t.lastName}) ilike ${pattern}`,
            sql`exists(select 1 from unnest(${t.serviceSuburbs}) s where s ilike ${pattern})`,
          )
        : undefined,
      p.freeCallout ? eq(t.calloutFeeCents, 0) : undefined,
      p.emergency ? eq(t.emergencyCallouts, true) : undefined,
      p.availableToday ? eq(t.availableNow, true) : undefined,
      hasOrigin ? sql`${columns.location} is not null and ${distance} <= ${p.radiusKm}` : undefined,
    )
    const order =
      p.sort === 'distance' && hasOrigin
        ? [asc(distance)]
        : p.sort === 'rating'
          ? []
          : [desc(t.licenceVerified), desc(t.availableNow)]
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(t)
      .where(where)
    const rows = await db
      .select({ ...columns, distanceKm: distance })
      .from(t)
      .where(where)
      .orderBy(...order, desc(t.avgRating), desc(t.totalReviews), asc(t.publicProfileSlug))
      .limit(p.limit)
      .offset(p.offset)
    reply.header('Cache-Control', 'no-store')
    return {
      success: true,
      data: {
        items: rows.map((row) => ({
          ...row,
          distanceKm: row.distanceKm == null ? null : Number(row.distanceKm.toFixed(1)),
        })),
        total,
        offset: p.offset,
        limit: p.limit,
        hasMore: rows.length + p.offset < total && p.offset + p.limit <= 500,
      },
    }
  })
  fastify.get<{ Params: { slug: string } }>('/profiles/:slug', options, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const { slug } = request.params
    const [profile] = await db
      .select({ ...columns, id: t.id, acceptsRequests })
      .from(t)
      .where(and(eligible, eq(t.publicProfileSlug, slug)))
      .limit(1)
    if (!profile) throw new AppError('Profile not found.', 404, 'NOT_FOUND')
    const reviews = await db.execute<{ rating: number; comment: string | null; created_at: string }>(
      sql`select * from app_private.public_reviews(${slug})`,
    )
    return {
      success: true,
      data: {
        ...profile,
        reviews: reviews.map((r) => ({
          rating: r.rating,
          comment: r.comment ?? '',
          createdAt: r.created_at,
        })),
      },
    }
  })
}
