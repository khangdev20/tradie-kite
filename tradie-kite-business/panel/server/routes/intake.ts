import { photoBatch, type EnquiryPhotoStore } from '../lib/enquiry-photos'
import { createHash, createHmac } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import {
  panelIntakeLinkResponseSchema,
  publicPanelEnquiryBodySchema,
  publicPanelEnquiryResponseSchema,
  publicPanelIntakeInfoResponseSchema,
  type CoreApiClient,
} from '@tradiemate/contracts'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import type { DB } from '@tradiemate/business-db'
import { enquiries, idempotencyKeys } from '@tradiemate/business-db/schema'
import { CoreHttpError } from '../clients/core-client'
import { ApiError, mapCoreFailure, notFound, rateLimited, validation } from '../errors'
import { writePanelAudit } from '../lib/audit'
import type { PublicLimit } from '../lib/storefront-rate-limit'

export type IntakeRouteOptions = {
  db: DB
  core: CoreApiClient
  panelOrigin?: string
  webOrigin?: string
  photoStore?: EnquiryPhotoStore
  publicIntakeEnabled?: boolean
  publicLimit?: PublicLimit
  publicClientIp?: () => string | undefined
}

const FALLBACK_WINDOW_MS = 60 * 60_000
const FALLBACK_MAX_PER_WINDOW = 5

/** In-memory sliding window fallback when Redis is absent in standalone Panel mode. */
function createMemoryIntakeLimit(): PublicLimit {
  const buckets = new Map<string, { count: number; resetAt: number }>()
  return async (_kind, scopeKey, ip) => {
    const now = Date.now()
    const bucketKey = createHmac('sha256', 'panel-intake-local').update(`${scopeKey}:${ip}`).digest('hex')
    const current = buckets.get(bucketKey)
    if (!current || current.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + FALLBACK_WINDOW_MS })
      if (buckets.size > 5_000) {
        for (const [k, v] of buckets) {
          if (v.resetAt <= now) buckets.delete(k)
        }
      }
      return 0
    }
    current.count += 1
    if (current.count <= FALLBACK_MAX_PER_WINDOW) return 0
    return Math.max(1, Math.ceil((current.resetAt - now) / 1000))
  }
}

function intakeUrl(panelOrigin: string | undefined, key: string | null): string | null {
  if (!key) return null
  const base = panelOrigin || 'http://localhost:4200'
  return new URL(`/request/${encodeURIComponent(key)}`, base).href
}

function legalHref(webOrigin: string | undefined, path: '/legal/privacy' | '/legal/terms'): string {
  if (!webOrigin) return path
  try {
    return new URL(path, webOrigin).href
  } catch {
    return path
  }
}

function intentKey(request: FastifyRequest): string {
  const raw = request.headers['idempotency-key']
  const key = typeof raw === 'string' ? raw.trim() : ''
  if (!key || key.length > 128) throw validation('A valid Idempotency-Key header is required')
  return key
}

/**
 * Organisation-scoped TradieKite intake link management & public submission (ADR-0173).
 * Completely independent of Website Add-on: no `sites`, no custom domains, no storefront host lookup.
 */
export const intakeRoutes: FastifyPluginAsync<IntakeRouteOptions> = async (app, opts) => {
  const { db, core, panelOrigin, webOrigin, photoStore, publicIntakeEnabled = true, publicClientIp } = opts
  const fallbackLimit = createMemoryIntakeLimit()
  const limiter = opts.publicLimit ?? fallbackLimit

  // —— Authenticated Owner controls ——

  app.get('/v1/intake-link', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    if (!core.getIntakeLink) throw new ApiError('CORE_UNAVAILABLE', 'Request link management is unavailable.')
    try {
      const link = await core.getIntakeLink(session.orgId, {
        actorProfileId: session.profileId,
        requestId: request.id,
      })
      return panelIntakeLinkResponseSchema.parse({
        ...link,
        url: link.enabled ? intakeUrl(panelOrigin, link.key) : null,
      })
    } catch (err) {
      throw mapCoreFailure(err)
    }
  })

  app.post('/v1/intake-link/rotate', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const key = intentKey(request)
    if (!core.rotateIntakeLink) throw new ApiError('CORE_UNAVAILABLE', 'Request link management is unavailable.')
    try {
      const link = await core.rotateIntakeLink(session.orgId, key, {
        actorProfileId: session.profileId,
        requestId: request.id,
      })
      await writePanelAudit(db, {
        orgId: session.orgId,
        accountId: session.accountId,
        profileId: session.profileId,
        action: 'intake_link.rotated',
        entity: 'organisation',
        entityId: session.orgId,
        changes: { enabled: link.enabled, version: link.version },
        requestId: request.id,
      })
      return panelIntakeLinkResponseSchema.parse({
        ...link,
        url: link.enabled ? intakeUrl(panelOrigin, link.key) : null,
      })
    } catch (err) {
      throw mapCoreFailure(err)
    }
  })

  app.post('/v1/intake-link/revoke', async (request) => {
    const session = await app.requireRole(request, ['owner'])
    const key = intentKey(request)
    if (!core.revokeIntakeLink) throw new ApiError('CORE_UNAVAILABLE', 'Request link management is unavailable.')
    try {
      const link = await core.revokeIntakeLink(session.orgId, key, {
        actorProfileId: session.profileId,
        requestId: request.id,
      })
      await writePanelAudit(db, {
        orgId: session.orgId,
        accountId: session.accountId,
        profileId: session.profileId,
        action: 'intake_link.revoked',
        entity: 'organisation',
        entityId: session.orgId,
        changes: { enabled: link.enabled, version: link.version },
        requestId: request.id,
      })
      return panelIntakeLinkResponseSchema.parse({
        ...link,
        url: null,
      })
    } catch (err) {
      throw mapCoreFailure(err)
    }
  })

  // —— Public TradieKite request link (no admin session, no orgId/siteId trust) ——

  async function resolveKey(rawKey: string) {
    const key = rawKey.trim()
    if (key.length < 16 || key.length > 128 || !core.resolveIntakeLink) {
      throw notFound('Request link is unavailable')
    }
    try {
      return await core.resolveIntakeLink(key)
    } catch (err) {
      if (err instanceof CoreHttpError && err.status === 404) {
        throw notFound('Request link is unavailable')
      }
      throw mapCoreFailure(err)
    }
  }

  async function checkPublicLimit(request: FastifyRequest, reply: FastifyReply, keyHash: string) {
    let retryAfterSec: number
    try {
      const ip = publicClientIp ? publicClientIp() : request.ip
      if (!ip) throw new Error('Client IP unavailable')
      retryAfterSec = await limiter('enquiry', `panel:${keyHash}`, ip)
    } catch {
      reply.header('Retry-After', '5')
      throw new ApiError('TEMPORARILY_UNAVAILABLE', 'Please try again shortly')
    }
    if (retryAfterSec > 0) throw rateLimited('Too many requests', { retryAfterSec })
  }

  app.get('/public/panel/enquiries/:key', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store, max-age=0')
    if (!publicIntakeEnabled) {
      throw new ApiError('TEMPORARILY_UNAVAILABLE', 'Public request intake is currently disabled')
    }
    const { key } = request.params as { key: string }
    const resolved = await resolveKey(key)
    return publicPanelIntakeInfoResponseSchema.parse({
      orgName: resolved.orgName,
      version: resolved.version,
      privacyUrl: legalHref(webOrigin, '/legal/privacy'),
      termsUrl: legalHref(webOrigin, '/legal/terms'),
      photosEnabled: !!photoStore,
    })
  })

  app.post('/public/panel/enquiries/:key', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store, max-age=0')
    if (!publicIntakeEnabled) {
      throw new ApiError('TEMPORARILY_UNAVAILABLE', 'Public request intake is currently disabled')
    }
    const { key } = request.params as { key: string }
    const body = publicPanelEnquiryBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid enquiry', body.error.issues)

    const keyHash = createHash('sha256').update(key).digest('hex').slice(0, 32)
    await checkPublicLimit(request, reply, keyHash)

    // Server-side verification maps the opaque key to the active org & current key version.
    // Client-supplied orgId, siteId, role, or Host are never trusted.
    const resolved = await resolveKey(key)

    const photos = photoBatch(photoStore, body.data.photos)
    const normalizedPhone = body.data.phone.replace(/\s+/g, '')
    const dedupeKey = body.data.idempotencyKey
      ? createHash('sha256').update(`client:${resolved.version}:${body.data.idempotencyKey}`).digest('hex')
      : createHash('sha256')
          .update(`content:${resolved.orgId}:${resolved.version}:${normalizedPhone}:${body.data.message.trim()}:${Math.floor(Date.now() / (10 * 60_000))}`)
          .digest('hex')
    const scope = `public.panel.enquiry:${resolved.orgId}`
    const requestHash = createHash('sha256').update(JSON.stringify(body.data)).digest('hex')

    await withTenant(resolved.orgId, async () => {
      await db.transaction(async (tx) => {
        const keyFilter = and(
          eq(idempotencyKeys.orgId, resolved.orgId),
          eq(idempotencyKeys.scope, scope),
          eq(idempotencyKeys.key, dedupeKey),
        )
        const [claimed] = await tx.insert(idempotencyKeys).values({
          orgId: resolved.orgId,
          scope,
          key: dedupeKey,
          requestHash,
          status: 'processing',
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        }).onConflictDoNothing().returning({ id: idempotencyKeys.id })

        if (!claimed) {
          const [prior] = await tx.select({ hash: idempotencyKeys.requestHash }).from(idempotencyKeys).where(keyFilter)
          if (body.data.idempotencyKey && prior?.hash !== requestHash) throw validation('Use a new submission key for changed details.')
          return
        }

        const [created] = await tx.insert(enquiries).values({
          orgId: resolved.orgId,
          siteId: null,
          intakeChannel: 'panel_link',
          name: body.data.name,
          phone: body.data.phone,
          message: body.data.message,
          email: body.data.email ?? null,
          suburb: body.data.suburb ?? null,
          address: body.data.address ?? null,
          kind: body.data.kind,
          preferredTime: body.data.preferredTime ? new Date(body.data.preferredTime) : null,
          source: 'tradiemate',
          pagePath: '/request',
          status: 'new',
        }).returning({ id: enquiries.id })
        await photos.insert(tx, resolved.orgId, created.id)

        await tx.update(idempotencyKeys)
          .set({ status: 'completed', response: { status: 'received' } })
          .where(keyFilter)
      })
    }).catch(photos.rollback)

    // Public route returns no internal record IDs and never allows reading existing enquiries.
    return reply.code(201).send(publicPanelEnquiryResponseSchema.parse({ status: 'received' }))
  })
}
