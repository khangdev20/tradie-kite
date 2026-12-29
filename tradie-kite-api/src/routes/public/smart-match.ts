import catalog from '@tradiemate/domain/trade-specialties.json'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { tradeTypeEnum } from '../../db/schema/enums'
import { tradies as t } from '../../db/schema/tradies'

// Shared pattern for JS and PostgreSQL. Retain conflicting state/postcode information.
const areaPattern = '^(.+?)(?: (act|nsw|nt|qld|sa|tas|vic|wa))?(?: ([0-9]{4}))?$'
const areaRegex = new RegExp(areaPattern)
export function parseArea(value: string) {
  const normalized = value
    .toLowerCase()
    .replace(/[,\s]+/g, ' ')
    .trim()
  const [, name, state, postcode] = normalized.match(areaRegex) ?? []
  return { name, state, postcode }
}

export const matchSchema = z
  .object({
    trade: z.enum(tradeTypeEnum.enumValues),
    suburb: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .refine((s) => /[a-z]/i.test(parseArea(s).name ?? '')),
    urgency: z.enum(['today', 'tomorrow', 'week', 'flexible']),
    emergency: z.boolean(),
    priority: z.enum(['availability', 'rating', 'callout', 'closest']),
    specialty: z.string().min(1).max(80).optional(),
    window: z.enum(['morning', 'afternoon', 'any']).optional(),
    origin: z
      .object({
        lat: z
          .number()
          .min(-45)
          .max(-9)
          .transform((n) => Number(n.toFixed(3))),
        lng: z
          .number()
          .min(110)
          .max(155)
          .transform((n) => Number(n.toFixed(3))),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((p) => !p.specialty || Object.hasOwn(catalog[p.trade], p.specialty))
  .refine((p) => !p.window || p.urgency === 'today' || p.urgency === 'tomorrow')
  .refine((p) => p.priority !== 'closest' || !!p.origin)
  .refine((p) => p.priority !== 'availability' || p.urgency === 'today' || p.emergency)

export type Preferences = z.infer<typeof matchSchema>

export function distanceFrom(lat: number, lng: number) {
  return sql<
    number | null
  >`case when ${t.serviceAreaLat} between -45 and -9 and ${t.serviceAreaLng} between 110 and 155 then 6371 * acos(least(1, greatest(-1,
      sin(radians(${lat}::float8))*sin(radians(${t.serviceAreaLat})) +
      cos(radians(${lat}::float8))*cos(radians(${t.serviceAreaLat}))*cos(radians(${t.serviceAreaLng} - ${lng}::float8))))) end`
}

export function matchFilters(p: Preferences) {
  const { name, state, postcode } = parseArea(p.suburb)
  const inArea = sql`exists (
    select 1 from unnest(${t.serviceSuburbs}) as areas(area)
    cross join lateral regexp_match(
      trim(regexp_replace(lower(area), '[,[:space:]]+', ' ', 'g')), ${areaPattern}
    ) as parsed(parts)
    where parts[1] = ${name}
      and ${state ? sql`(parts[2] is null or parts[2] = ${state})` : sql`true`}
      and ${postcode ? sql`(parts[3] is null or parts[3] = ${postcode})` : sql`true`}
  )`

  const distance = p.origin ? distanceFrom(p.origin.lat, p.origin.lng) : sql<null>`null::float8`
  const rating = [
    sql`case when ${t.totalReviews} > 0 then ${t.avgRating} end desc nulls last`,
    desc(t.totalReviews),
  ]
  const order = []
  if (p.emergency || p.urgency === 'today') order.push(desc(t.availableNow))
  if (p.specialty) order.push(sql`coalesce(${p.specialty} = any(${t.tradeSpecialties}),false) desc`)
  if (p.priority === 'closest') order.push(sql`${distance} asc nulls last`)
  if (p.priority === 'callout') order.push(sql`${t.calloutFeeCents} asc nulls last`)
  if (p.priority === 'rating') order.push(...rating)
  order.push(desc(t.licenceVerified))
  if (p.priority !== 'rating') order.push(...rating)
  order.push(asc(t.publicProfileSlug))

  return {
    where: and(eq(t.tradeType, p.trade), inArea, p.emergency ? eq(t.emergencyCallouts, true) : undefined),
    order,
    distance,
  }
}

type MatchFacts = {
  tradeSpecialties?: string[] | null
  availableNow: boolean
  licenceVerified: boolean
  calloutFeeCents: number | null
  totalReviews: number
}

export function matchReasons(p: Preferences, row: MatchFacts) {
  const reasons = ['TRADE', 'SUBURB_NAME']
  if (p.specialty && row.tradeSpecialties?.includes(p.specialty)) reasons.push('SPECIALTY')
  if (p.emergency) reasons.push('EMERGENCY')
  if ((p.emergency || p.urgency === 'today') && row.availableNow) reasons.push('AVAILABLE_NOW')
  if (p.priority === 'callout' && row.calloutFeeCents !== null) reasons.push('CALLOUT')
  if (p.priority === 'rating' && row.totalReviews > 0) reasons.push('REVIEWS')
  if (row.licenceVerified) reasons.push('LICENCE')
  return reasons
}
