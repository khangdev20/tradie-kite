import { registerCompliance } from './compliance'
import { registerDirectory } from './directory'
import { registerPublicInvoice } from './invoice'
import { registerQuoteDecisions } from './quote'
import { bindTenant } from '@tradiemate/contracts/tenant-db'
import { resolveLink } from '../../services/customer-link.service'
import { FastifyInstance } from 'fastify'
import { db } from '../../config/db'
import { jobs } from '../../db/schema/jobs'
import { tradies } from '../../db/schema/tradies'
import { trackingSessions } from '../../db/schema/location'
import { firestore } from '../../config/firebase'
import { eq, and, sql } from 'drizzle-orm'
import { AppError } from '../../utils/errors'

/** A position older than this is shown as "signal lost" on the track page. */
const STALE_AFTER_MS = 60_000

type TrackLive = {
  latitude: number | null
  longitude: number | null
  etaSeconds: number | null
  distanceRemainingMeters: number | null
  routePolyline: string | null
  updatedAt: string | null
}

function coordinate(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function isoTime(value: unknown): string | null {
  if (typeof value === 'string') return Number.isFinite(Date.parse(value)) ? value : null
  // Firestore Timestamp (client SDK serverTimestamp) or Date.
  if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  if (value instanceof Date) return value.toISOString()
  return null
}

/** Firestore holds the freshest point; keep the Postgres value for anything it lacks. */
function mergeFirestore(base: TrackLive, doc: Record<string, unknown>): TrackLive {
  const latitude = coordinate(doc.latitude)
  const longitude = coordinate(doc.longitude)
  const hasFix = latitude !== null && longitude !== null && (latitude !== 0 || longitude !== 0)
  const updatedAt = isoTime(doc.updatedAt)
  const newer = !base.updatedAt || (updatedAt !== null && Date.parse(updatedAt) >= Date.parse(base.updatedAt))
  return {
    latitude: hasFix && newer ? latitude : base.latitude,
    longitude: hasFix && newer ? longitude : base.longitude,
    etaSeconds: coordinate(doc.etaSeconds) ?? base.etaSeconds,
    distanceRemainingMeters: coordinate(doc.distanceRemainingMeters) ?? base.distanceRemainingMeters,
    routePolyline: typeof doc.routePolyline === 'string' && doc.routePolyline ? doc.routePolyline : base.routePolyline,
    updatedAt: hasFix && newer ? updatedAt : base.updatedAt,
  }
}

export async function publicRoutes(fastify: FastifyInstance) {
  registerQuoteDecisions(fastify)
  registerCompliance(fastify)
  /**
   * GET /public/track/live — fragments are forwarded in a header, never the path.
   */
  fastify.get('/track/live', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const link = await resolveLink(request.headers['x-customer-link'], 'track')
    if (!link) throw new AppError('Tracking link not found.', 404, 'NOT_FOUND')
    bindTenant(link.orgId)

    const [job] = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
        tradieId: jobs.tradieId,
        lat: jobs.lat,
        lng: jobs.lng,
        arrivedAt: jobs.arrivedAt,
      })
      .from(jobs)
      .where(and(eq(jobs.id, link.jobId), eq(jobs.orgId, link.orgId),
        sql`exists (select from customer_link_tokens where token_hash = ${link.hash}
          and revoked_at is null and expires_at > now())`))
      .limit(1)

    if (!job) {
      throw new AppError('Tracking link not found.', 404, 'NOT_FOUND')
    }

    const [tradie] = await db
      .select({
        firstName: tradies.firstName,
        lastName: tradies.lastName,
        vehicleColor: tradies.vehicleColor,
        vehicleMake: tradies.vehicleMake,
        vehiclePlate: tradies.vehiclePlate,
      })
      .from(tradies)
      .where(eq(tradies.id, job.tradieId))
      .limit(1)

    const [session] = await db
      .select()
      .from(trackingSessions)
      .where(eq(trackingSessions.jobId, job.id))
      .limit(1)

    // Postgres job status is the source of truth; the tradie's position is only
    // shared while they are actually on the way (ADR-0055).
    const isActive = job.status === 'COMMUTING' && (session?.isActive ?? false)

    let live: TrackLive = {
      latitude: coordinate(session?.currentLat),
      longitude: coordinate(session?.currentLng),
      etaSeconds: session?.etaMinutes != null ? session.etaMinutes * 60 : null,
      distanceRemainingMeters: session?.distanceRemainingKm != null
        ? Math.round(Number(session.distanceRemainingKm) * 1000) : null,
      routePolyline: null,
      updatedAt: session?.lastPingAt ? new Date(session.lastPingAt).toISOString() : null,
    }

    if (isActive) {
      try {
        const snap = await firestore.collection('tracking').doc(job.id).get()
        if (snap.exists) live = mergeFirestore(live, snap.data() ?? {})
      } catch {
        // Firestore is optional (dev); Postgres already holds the last position.
      }
    }

    // A session can end or be replaced while the optional Firestore read is in flight.
    if (isActive) {
      const [active] = await db.select({ id: trackingSessions.id }).from(trackingSessions)
        .where(and(eq(trackingSessions.id, session.id), eq(trackingSessions.isActive, true),
          sql`exists (select from jobs where id = ${job.id} and status = 'COMMUTING')`,
          sql`exists (select from customer_link_tokens where token_hash = ${link.hash}
            and revoked_at is null and expires_at > now())`)).limit(1)
      if (!active) throw new AppError('Tracking link not found.', 404, 'NOT_FOUND')
    }

    const position = isActive && live.latitude !== null && live.longitude !== null &&
      (live.latitude !== 0 || live.longitude !== 0)
      ? { latitude: live.latitude, longitude: live.longitude }
      : null
    const updatedMs = live.updatedAt ? Date.parse(live.updatedAt) : NaN
    // Only a position we actually have can go stale; "no fix yet" is its own state.
    const isStale = position !== null && (!Number.isFinite(updatedMs) || Date.now() - updatedMs > STALE_AFTER_MS)

    const destLat = coordinate(job.lat)
    const destLng = coordinate(job.lng)
    const destination = destLat !== null && destLng !== null && (destLat !== 0 || destLng !== 0)
      ? { latitude: destLat, longitude: destLng }
      : null

    const plateParts = [tradie?.vehicleColor, tradie?.vehicleMake, tradie?.vehiclePlate].filter(Boolean)

    return {
      success: true,
      data: {
        tradieName: `${tradie?.firstName ?? ''} ${tradie?.lastName ?? ''}`.trim(),
        tradieFirstName: tradie?.firstName ?? '',
        plateDisplay: plateParts.join(' · ') || 'TradieKite Vehicle',
        status: job.status,
        jobTitle: job.title,
        isActive,
        isStale,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
        etaSeconds: isActive ? live.etaSeconds : null,
        distanceRemainingMeters: isActive ? live.distanceRemainingMeters : null,
        routePolyline: isActive ? live.routePolyline : null,
        updatedAt: isActive ? live.updatedAt : null,
        arrivedAt: job.arrivedAt ? new Date(job.arrivedAt).toISOString() : null,
        destination: isActive ? destination : null,
      },
    }
  })

  registerDirectory(fastify)
  registerPublicInvoice(fastify)
}
