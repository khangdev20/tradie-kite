import { photoBatch, type EnquiryPhotoStore } from '../lib/enquiry-photos'
import { enquiryJobsSchema, enquiryQuoteBodySchema, enquiryQuoteResponseSchema, missedCallsSchema } from '@tradiemate/contracts'
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import type { CoreApiClient } from '@tradiemate/contracts'
import {
  createEnquiryBodySchema,
  enquiriesListQuerySchema,
  enquiryAcceptBodySchema,
  enquiryCloseBodySchema,
  enquiryReplyBodySchema,
  type IntakeChannel,
} from '@tradiemate/contracts'
import type { DB } from '@tradiemate/business-db'
import { enquiries, enquiryPhotos, idempotencyKeys } from '@tradiemate/business-db/schema'
import { createHash } from 'node:crypto'
import { conflict, mapCoreFailure, notFound, validation } from '../errors'
import { CoreHttpError } from '../clients/core-client'
import { writePanelAudit } from '../lib/audit'

export type EnquiriesRouteOptions = { db: DB; core: CoreApiClient; photoStore?: EnquiryPhotoStore }

const WRITE_ROLES = ['owner', 'manager'] as const

function redactContact<T extends { name: string | null; phone: string | null; email?: string | null; redactedAt?: Date | null }>(
  row: T,
): T {
  if (!row.redactedAt) return row
  return { ...row, name: null, phone: null, email: null }
}

function asIntakeChannel(value: string | null | undefined): IntakeChannel {
  if (value === 'website' || value === 'panel_manual' || value === 'panel_link' || value === 'missed_call') {
    return value
  }
  return 'panel_manual'
}

/**
 * Organisation-scoped Enquiries Inbox routes (ADR-0173).
 * Operates completely independently of the Website Add-on: no `website` plan check,
 * supports nullable `siteId`, manual intake (`POST /v1/enquiries`), and real Core actions.
 */
export const enquiriesRoutes: FastifyPluginAsync<EnquiriesRouteOptions> = async (app, { db, core, photoStore }) => {
  // Read the current appointment in one Core query per page. The native
  // 'booked' value records conversion only, never a confirmed date or time.
  async function linkedJobs(orgId: string, profileId: string, requestId: string, ids: string[]) {
    if (!ids.length || !core.enquiryJobs) return new Map<string, never>()
    try {
      const rows = enquiryJobsSchema.parse(await core.enquiryJobs(orgId, ids, { actorProfileId: profileId, requestId }))
      return new Map(rows.map(({ enquiryId, ...job }) => [enquiryId, job]))
    } catch (err) { throw mapCoreFailure(err) }
  }

  app.get('/v1/inbox/calls', async (request, reply) => {
    const session = await app.requireSession(request, true)
    reply.header('Cache-Control', 'private, no-store')
    try {
      return missedCallsSchema.parse(await core.missedCalls!(session.orgId, {
        actorProfileId: session.profileId, requestId: request.id,
      }))
    } catch (err) { throw mapCoreFailure(err) }
  })

  // Reuse the call UUID as a stable enquiry ID. Caller details are taken only from Core.
  app.post('/v1/inbox/calls/:id/enquiry', async request => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const { orgId, profileId, accountId } = session
    const filter = and(eq(enquiries.orgId, orgId), eq(enquiries.id, id), eq(enquiries.intakeChannel, 'missed_call'))
    const [prior] = await db.select({ id: enquiries.id }).from(enquiries).where(filter)
    const archive = async () => {
      await core.archiveCall!(orgId, id, { actorProfileId: profileId, requestId: request.id })
        .catch(err => { throw mapCoreFailure(err) })
      return { id }
    }
    if (prior) return archive()
    const calls = await core.missedCalls!(orgId, { actorProfileId: profileId, requestId: request.id }, id)
      .catch(err => { throw mapCoreFailure(err) })
    const call = missedCallsSchema.parse(calls).items.find(item => item.id === id)
    if (!call) throw notFound('Message not found')
    await db.transaction(async tx => {
      const [created] = await tx.insert(enquiries).values({
        id, orgId, siteId: null, intakeChannel: 'missed_call', name: call.name, phone: call.phone,
        suburb: call.suburb, message: [call.message, call.preferredTime].filter(Boolean).join(' · '),
        kind: 'quote', status: 'new', source: 'direct',
      }).onConflictDoNothing().returning({ id: enquiries.id })
      if (created) await writePanelAudit(tx, { orgId, profileId, accountId, requestId: request.id,
        entity: 'enquiry', entityId: id, action: 'enquiry.from_call' })
      const [row] = await tx.select({ id: enquiries.id }).from(enquiries)
        .where(filter)
      if (!row) throw notFound('Message not found')
    })
    return archive()
  })

  app.get('/v1/enquiries/:id/photos/:photoId', async (request, reply) => {
    const { orgId } = await app.requireSession(request, true)
    const { id, photoId } = request.params as { id: string; photoId: string }
    const { until, token } = request.query as { until: string; token: string }
    const path = `/v1/enquiries/${id}/photos/${photoId}`
    if (!photoStore || !Number.isSafeInteger(Number(until)) || Number(until) <= Date.now() ||
        token !== photoStore.token(orgId, path, Number(until))) throw notFound('Refresh the enquiry to view this photo.')
    const [row] = await db.select({ key: enquiryPhotos.r2Key }).from(enquiryPhotos)
      .innerJoin(enquiries, and(eq(enquiries.orgId, orgId), eq(enquiries.id, enquiryPhotos.enquiryId)))
      .where(and(eq(enquiryPhotos.orgId, orgId), eq(enquiryPhotos.enquiryId, id), eq(enquiryPhotos.id, photoId),
        sql`${enquiries.redactedAt} is null`))
    if (!row?.key.startsWith(`enquiries/${orgId}/${id}/`)) throw notFound('Photo unavailable')
    const content = await photoStore.read(row.key).catch(() => { throw notFound('Photo unavailable') })
    return reply.header('Cache-Control', 'private, no-store').header('X-Content-Type-Options', 'nosniff')
      .type('image/webp').send(content)
  })

  app.get('/v1/enquiries', async (request) => {
    const session = await app.requireSession(request, true)
    const query = enquiriesListQuerySchema.safeParse(request.query)
    if (!query.success) throw validation('Invalid query', query.error.issues)

    const filters = [eq(enquiries.orgId, session.orgId)]
    const { status, limit } = query.data
    // Public acceptance does not write to the Business DB. Include quote candidates
    // when looking for converted enquiries, then filter on their live Core link.
    if (status === 'booked') filters.push(or(eq(enquiries.status, 'booked'), eq(enquiries.status, 'quoted'))!)
    else if (status) filters.push(eq(enquiries.status, status))
    if (query.data.siteId) filters.push(eq(enquiries.siteId, query.data.siteId))
    if (query.data.intakeChannel) filters.push(eq(enquiries.intakeChannel, query.data.intakeChannel))
    if (query.data.q) {
      const like = `%${query.data.q}%`
      filters.push(or(ilike(enquiries.name, like), ilike(enquiries.message, like), ilike(enquiries.suburb, like))!)
    }

    // Keyset paging on (created_at, id), newest first (ADR-0042 D15).
    if (query.data.cursor) {
      const [anchor] = await db
        .select({ createdAt: sql<string>`${enquiries.createdAt}::text` })
        .from(enquiries)
        .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, query.data.cursor)))
        .limit(1)
      if (!anchor) throw validation('Invalid cursor')
      filters.push(sql`(${enquiries.createdAt}, ${enquiries.id}) < (${anchor.createdAt}::timestamptz, ${query.data.cursor}::uuid)`)
    }

    const filterConversions = status === 'booked' || status === 'quoted'
    const batchSize = filterConversions ? 100 : limit + 1
    const readBatch = (before?: ReturnType<typeof sql>) => db
      .select({
        id: enquiries.id,
        jobId: enquiries.jobId,
        quoteId: enquiries.quoteId,
        siteId: enquiries.siteId,
        intakeChannel: enquiries.intakeChannel,
        kind: enquiries.kind,
        name: enquiries.name,
        phone: enquiries.phone,
        suburb: enquiries.suburb,
        address: enquiries.address,
        status: enquiries.status,
        source: enquiries.source,
        pagePath: enquiries.pagePath,
        preferredTime: enquiries.preferredTime,
        createdAt: enquiries.createdAt,
        cursorTime: sql<string>`${enquiries.createdAt}::text`,
        repliedAt: enquiries.repliedAt,
        redactedAt: enquiries.redactedAt,
        messagePreview: sql<string | null>`case when ${enquiries.redactedAt} is null then left(${enquiries.message}, 120) end`,
        photoCount: sql<number>`(select count(*)::int from enquiry_photos ep where ep.org_id = ${enquiries.orgId} and ep.enquiry_id = ${enquiries.id})`,
      })
      .from(enquiries)
      .where(and(...filters, before))
      .orderBy(desc(enquiries.createdAt), desc(enquiries.id))
      .limit(batchSize)

    const rows = []
    let before: ReturnType<typeof sql> | undefined
    // Apply the effective status before slicing. Never lose the next cursor when
    // several successive quotes have already been accepted by the customer.
    while (rows.length <= limit) {
      const batch = await readBatch(before)
      const jobs = await linkedJobs(session.orgId, session.profileId, request.id, batch.slice(0, 100)
        .filter(row => !row.redactedAt && (row.jobId || row.quoteId)).map(row => row.id))
      for (const row of batch) {
        const linkedJob = jobs.get(row.id)
        const effective = linkedJob && row.status === 'quoted' ? 'booked' as const : row.status
        if (!filterConversions || effective === status) rows.push({ ...row, status: effective, linkedJob })
      }
      if (!filterConversions || batch.length < batchSize) break
      const last = batch[batch.length - 1]
      before = sql`(${enquiries.createdAt}, ${enquiries.id}) < (${last.cursorTime}::timestamptz, ${last.id}::uuid)`
    }
    const items = rows.map((r) => {
      const redacted = redactContact(r)
      return {
        id: redacted.id,
        linkedJob: r.linkedJob,
        siteId: redacted.siteId ?? null,
        intakeChannel: asIntakeChannel(redacted.intakeChannel),
        kind: redacted.kind,
        name: redacted.redactedAt ? null : redacted.name,
        phone: redacted.redactedAt ? null : redacted.phone,
        suburb: redacted.redactedAt ? null : (redacted.suburb ?? null),
        address: redacted.redactedAt ? null : (redacted.address ?? null),
        status: redacted.status,
        source: redacted.source,
        pagePath: redacted.pagePath,
        preferredTime: redacted.preferredTime?.toISOString() ?? null,
        photoCount: redacted.photoCount,
        createdAt: redacted.createdAt.toISOString(),
        repliedAt: redacted.repliedAt?.toISOString() ?? null,
        messagePreview: redacted.redactedAt ? null : redacted.messagePreview,
      }
    })

    const page = items.slice(0, query.data.limit)
    const nextCursor = items.length > query.data.limit ? page[page.length - 1]?.id ?? null : null
    return { items: page, nextCursor, ...(photoStore ? { photosEnabled: true } : {}) }
  })

  /** Manual enquiry intake from phone call or counter (ADR-0173). No website required. */
  app.post('/v1/enquiries', async (request, reply) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const body = createEnquiryBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid enquiry', body.error.issues)

    const idempotencyKey = request.headers['idempotency-key']
    const key = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : ''
    if (!key || key.length > 128) throw validation('A valid Idempotency-Key header is required')

    const orgId = session.orgId
    const scope = `enquiry.create:${orgId}`
    const keyFilter = and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))
    const requestHash = createHash('sha256').update(JSON.stringify(body.data)).digest('hex')

    const photos = photoBatch(photoStore, body.data.photos)
    const result = await db.transaction(async (tx) => {
      await tx.insert(idempotencyKeys).values({
        orgId, scope, key, requestHash, status: 'processing', expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      }).onConflictDoNothing()
      const [claim] = await tx.select().from(idempotencyKeys).where(keyFilter).for('update')
      if (claim.requestHash !== requestHash) throw conflict('Idempotency-Key was used for a different enquiry')
      if (claim.status === 'completed' && claim.response) return claim.response as {
        id: string; status: 'new'; intakeChannel: 'panel_manual'; createdAt: string
      }

      const [created] = await tx.insert(enquiries).values({
        orgId,
        siteId: null,
        intakeChannel: 'panel_manual',
        name: body.data.name,
        phone: body.data.phone,
        message: body.data.message,
        email: body.data.email ?? null,
        suburb: body.data.suburb ?? null,
        address: body.data.address ?? null,
        kind: body.data.kind,
        preferredTime: body.data.preferredTime ? new Date(body.data.preferredTime) : null,
        source: body.data.source ?? 'direct',
        pagePath: null,
        status: 'new',
      }).returning({ id: enquiries.id, createdAt: enquiries.createdAt })

      await photos.insert(tx, orgId, created.id)
      const response = {
        id: created.id,
        status: 'new' as const,
        intakeChannel: 'panel_manual' as const,
        createdAt: created.createdAt.toISOString(),
      }

      await writePanelAudit(tx, {
        orgId,
        accountId: session.accountId,
        profileId: session.profileId,
        action: 'enquiry.created',
        entity: 'enquiry',
        entityId: created.id,
        changes: { intakeChannel: 'panel_manual', kind: body.data.kind },
        requestId: request.id,
      })
      await tx.update(idempotencyKeys).set({ status: 'completed', response }).where(keyFilter)
      return response
    }).catch(photos.rollback)

    return reply.code(201).send(result)
  })

  app.get('/v1/enquiries/:id', async (request) => {
    const session = await app.requireSession(request, true)
    const { id } = request.params as { id: string }

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')

    const photos = await db
      .select({ id: enquiryPhotos.id, r2Key: enquiryPhotos.r2Key, bytes: enquiryPhotos.bytes })
      .from(enquiryPhotos)
      .where(and(eq(enquiryPhotos.orgId, session.orgId), eq(enquiryPhotos.enquiryId, id)))

    const until = Date.now() + 5 * 60_000
    const redacted = !!row.redactedAt
    const linkedJob = !redacted && (row.jobId || row.quoteId)
      ? (await linkedJobs(session.orgId, session.profileId, request.id, [id])).get(id) : undefined
    return {
      id: row.id,
      siteId: row.siteId ?? null,
      intakeChannel: asIntakeChannel(row.intakeChannel),
      kind: row.kind,
      name: redacted ? null : row.name,
      phone: redacted ? null : row.phone,
      email: redacted ? null : row.email,
      suburb: redacted ? null : (row.suburb ?? null),
      address: redacted ? null : (row.address ?? null),
      message: redacted ? '' : row.message,
      status: linkedJob && row.status === 'quoted' ? 'booked' : row.status,
      source: row.source,
      pagePath: row.pagePath,
      preferredTime: row.preferredTime?.toISOString() ?? null,
      photoCount: photos.length,
      createdAt: row.createdAt.toISOString(),
      repliedAt: row.repliedAt?.toISOString() ?? null,
      customerId: row.customerId,
      jobId: row.jobId ?? linkedJob?.jobId ?? null,
      linkedJob,
      quoteId: row.quoteId ?? null,
      closedReason: (row.closedReason as 'no_reply' | 'spam' | 'lost' | 'not_interested' | 'duplicate' | 'other' | null) ?? null,
      photos: redacted ? [] : photos.map(p => {
        const path = `/v1/enquiries/${id}/photos/${p.id}`
        const url = photoStore && p.r2Key.startsWith(`enquiries/${session.orgId}/${id}/`)
          ? `${path}?until=${until}&token=${photoStore.token(session.orgId, path, until)}` : null
        return { id: p.id, url, bytes: Number(p.bytes) }
      }),
    }
  })

  app.post('/v1/enquiries/:id/reply', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const body = enquiryReplyBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid reply', body.error.issues)

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')
    if (row.redactedAt) throw conflict('Enquiry contact details were removed')

    const replyKeyRaw = request.headers['idempotency-key']
    const replyKey =
      typeof replyKeyRaw === 'string' && replyKeyRaw.trim()
        ? replyKeyRaw.trim()
        : createHash('sha256').update(`enquiry.reply:${id}:${body.data.text}`).digest('hex')

    try {
      await core.sendSms({
        orgId: session.orgId,
        to: row.phone,
        body: body.data.text,
        purpose: 'enquiry_reply',
        idempotencyKey: replyKey,
      })
    } catch (err) {
      throw mapCoreFailure(err instanceof CoreHttpError || err instanceof Error ? err : new Error('SMS failed'))
    }

    const [saved] = await db.update(enquiries).set({
      status: sql`case when ${enquiries.status} = 'new' then 'replied' else ${enquiries.status} end`,
      repliedAt: sql`coalesce(${enquiries.repliedAt}, now())`,
    }).where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .returning({ repliedAt: enquiries.repliedAt })

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.replied',
      entity: 'enquiry',
      entityId: id,
      requestId: request.id,
    })

    return { status: 'replied' as const, repliedAt: saved.repliedAt!.toISOString() }
  })

  app.post('/v1/enquiries/:id/accept', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const parsedBody = enquiryAcceptBodySchema.safeParse(request.body ?? undefined)
    if (!parsedBody.success) throw validation('Invalid accept options', parsedBody.error.issues)
    const acceptOpts = parsedBody.data ?? {}

    const idempotencyKey = request.headers['idempotency-key']
    const key = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : ''
    if (!key || key.length > 128) throw validation('A valid Idempotency-Key header is required')

    const orgId = session.orgId
    const scope = `enquiry.accept.phase2:${orgId}`
    const filter = and(eq(enquiries.orgId, orgId), eq(enquiries.id, id))
    const keyFilter = and(eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key))
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ id, customerId: acceptOpts.customerId ?? null, createNewCustomer: acceptOpts.createNewCustomer ?? false }))
      .digest('hex')
    const [row] = await db.select().from(enquiries).where(filter).limit(1)
    if (!row) throw notFound('Enquiry not found')

    await db.insert(idempotencyKeys).values({
      orgId, scope, key, requestHash, status: 'processing', expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
    }).onConflictDoNothing()
    const [claim] = await db.select().from(idempotencyKeys).where(keyFilter).limit(1)
    if (claim.requestHash !== requestHash) throw conflict('Idempotency-Key was used for a different enquiry')
    if (claim.status === 'completed' && claim.response) return claim.response
    if (row.redactedAt) throw conflict('Enquiry contact details were removed')
    if (row.status === 'closed' || row.status === 'spam') throw conflict('This enquiry is closed.')
    if (row.status === 'booked' && row.jobId && row.customerId) {
      return { status: 'booked' as const, customerId: row.customerId, jobId: row.jobId }
    }

    let result: { jobId: string; customerId: string }
    try {
      result = await core.createJobFromEnquiry({
        actorProfileId: session.profileId,
        orgId,
        enquiryId: id,
        customerName: row.name,
        customerPhone: row.phone,
        customerEmail: row.email ?? undefined,
        suburb: row.suburb ?? undefined,
        address: row.address ?? undefined,
        message: row.message,
        sourceChannel: row.source ?? undefined,
        intakeChannel: asIntakeChannel(row.intakeChannel),
        customerId: row.customerId ?? acceptOpts.customerId,
        createNewCustomer: row.customerId ? undefined : acceptOpts.createNewCustomer,
        idempotencyKey: key,
      })
    } catch (err) {
      if (err instanceof CoreHttpError && err.code === 'CUSTOMER_AMBIGUOUS') {
        await db.delete(idempotencyKeys).where(keyFilter)
        throw conflict('An existing customer shares this phone number. Select a customer or confirm creating a new one.', {
          code: 'CUSTOMER_AMBIGUOUS',
          ...(typeof err.details === 'object' && err.details ? err.details : {}),
        })
      }
      throw mapCoreFailure(err instanceof CoreHttpError || err instanceof Error ? err : new Error('Could not create job'))
    }

    return db.transaction(async (tx) => {
      const [current] = await tx.select().from(enquiries).where(filter).for('update')
      if (!current) throw notFound('Enquiry not found')
      const alreadyBooked = current.status === 'booked' && current.jobId && current.customerId
      const response = alreadyBooked
        ? { status: 'booked' as const, customerId: current.customerId!, jobId: current.jobId! }
        : { status: 'booked' as const, ...result }
      if (!alreadyBooked) {
        await tx.update(enquiries).set(response).where(filter)
        await writePanelAudit(tx, {
          orgId, accountId: session.accountId, profileId: session.profileId, action: 'enquiry.accepted',
          entity: 'enquiry', entityId: id, requestId: request.id,
        })
      }
      await tx.update(idempotencyKeys).set({ status: 'completed', response }).where(keyFilter)
      return response
    })
  })

  app.post('/v1/enquiries/:id/quote', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }

    const [row] = await db
      .select()
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')
    if (row.redactedAt) throw conflict('Enquiry contact details were removed')

    if (row.quoteId && row.customerId) return { status: 'quoted', quoteId: row.quoteId, customerId: row.customerId }
    if (row.status === 'closed' || row.status === 'spam') throw conflict('This enquiry is closed.')
    const parsed = enquiryQuoteBodySchema.safeParse(request.body)
    if (!parsed.success) throw validation('Choose a customer and enter the quote amount.')
    const key = request.headers['idempotency-key']
    if (typeof key !== 'string' || !key.trim() || key.length > 128) throw validation('A valid Idempotency-Key is required.')
    let result
    try {
      const saved = await core.quoteFromEnquiry!(session.orgId, {
        ...parsed.data, enquiryId: id, customerName: row.name, customerPhone: row.phone,
        customerEmail: row.email ?? undefined, suburb: row.suburb ?? undefined, address: row.address ?? undefined,
        message: row.message, intakeChannel: asIntakeChannel(row.intakeChannel),
        customerId: row.customerId ?? parsed.data.customerId,
        createNewCustomer: row.customerId ? undefined : parsed.data.createNewCustomer,
      }, key, { actorProfileId: session.profileId, requestId: request.id })
      result = enquiryQuoteResponseSchema.parse({ status: 'quoted', ...saved })
    } catch (err) {
      if (err instanceof CoreHttpError && err.code === 'CUSTOMER_AMBIGUOUS') {
        throw conflict('Choose a matching customer.', { code: err.code,
          ...(typeof err.details === 'object' && err.details ? err.details : {}) })
      }
      throw mapCoreFailure(err)
    }
    return db.transaction(async tx => {
      const filter = and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id))
      const [latest] = await tx.select().from(enquiries).where(filter).for('update')
      if (!latest || latest.redactedAt) throw notFound('Enquiry unavailable')
      if (!latest.quoteId) {
        await tx.update(enquiries).set({ quoteId: result.quoteId, customerId: result.customerId,
          status: ['booked', 'closed', 'spam'].includes(latest.status) ? latest.status : 'quoted' }).where(filter)
        await writePanelAudit(tx, { orgId: session.orgId, accountId: session.accountId, profileId: session.profileId,
          action: 'enquiry.quoted', entity: 'enquiry', entityId: id, changes: result, requestId: request.id })
      }
      return result
    })
  })

  app.post('/v1/enquiries/:id/close', async (request) => {
    const session = await app.requireRole(request, [...WRITE_ROLES])
    const { id } = request.params as { id: string }
    const body = enquiryCloseBodySchema.safeParse(request.body)
    if (!body.success) throw validation('Invalid close body', body.error.issues)

    const [row] = await db
      .select({ id: enquiries.id })
      .from(enquiries)
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))
      .limit(1)
    if (!row) throw notFound('Enquiry not found')

    const status = body.data.reason === 'spam' ? ('spam' as const) : ('closed' as const)
    await db
      .update(enquiries)
      .set({ status, closedReason: body.data.reason })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.closed',
      entity: 'enquiry',
      entityId: id,
      changes: { reason: body.data.reason },
      requestId: request.id,
    })

    return { status, closedReason: body.data.reason }
  })
}
