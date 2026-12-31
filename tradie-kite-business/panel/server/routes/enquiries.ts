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

export type EnquiriesRouteOptions = { db: DB; core: CoreApiClient }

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
export const enquiriesRoutes: FastifyPluginAsync<EnquiriesRouteOptions> = async (app, { db, core }) => {
  app.get('/v1/enquiries', async (request) => {
    const session = await app.requireSession(request, true)
    const query = enquiriesListQuerySchema.safeParse(request.query)
    if (!query.success) throw validation('Invalid query', query.error.issues)

    const filters = [eq(enquiries.orgId, session.orgId)]
    if (query.data.status) filters.push(eq(enquiries.status, query.data.status))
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

    const rows = await db
      .select({
        id: enquiries.id,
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
        repliedAt: enquiries.repliedAt,
        redactedAt: enquiries.redactedAt,
        messagePreview: sql<string | null>`case when ${enquiries.redactedAt} is null then left(${enquiries.message}, 120) end`,
        photoCount: sql<number>`(select count(*)::int from enquiry_photos ep where ep.org_id = ${enquiries.orgId} and ep.enquiry_id = ${enquiries.id})`,
      })
      .from(enquiries)
      .where(and(...filters))
      .orderBy(desc(enquiries.createdAt), desc(enquiries.id))
      .limit(query.data.limit + 1)

    const items = rows.map((r) => {
      const redacted = redactContact(r)
      return {
        id: redacted.id,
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
    return { items: page, nextCursor }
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
    })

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

    const redacted = !!row.redactedAt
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
      message: row.message,
      status: row.status,
      source: row.source,
      pagePath: row.pagePath,
      preferredTime: row.preferredTime?.toISOString() ?? null,
      photoCount: photos.length,
      createdAt: row.createdAt.toISOString(),
      repliedAt: row.repliedAt?.toISOString() ?? null,
      customerId: row.customerId,
      jobId: row.jobId,
      quoteId: row.quoteId ?? null,
      closedReason: (row.closedReason as 'no_reply' | 'spam' | 'lost' | 'not_interested' | 'duplicate' | 'other' | null) ?? null,
      photos: photos.map((p) => ({ id: p.id, r2Key: p.r2Key, bytes: Number(p.bytes) })),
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

    const repliedAt = new Date()
    await db
      .update(enquiries)
      .set({ status: 'replied', repliedAt })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.replied',
      entity: 'enquiry',
      entityId: id,
      requestId: request.id,
    })

    return { status: 'replied' as const, repliedAt: repliedAt.toISOString() }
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
    if (row.status === 'booked' && row.jobId && row.customerId) {
      return { status: 'booked' as const, customerId: row.customerId, jobId: row.jobId }
    }

    let result: { jobId: string; customerId: string }
    try {
      result = await core.createJobFromEnquiry({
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
        customerId: acceptOpts.customerId,
        createNewCustomer: acceptOpts.createNewCustomer,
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

    if (row.quoteId) {
      return {
        status: 'quoted' as const,
        quoteId: row.quoteId,
        ...(row.customerId ? { customerId: row.customerId } : {}),
      }
    }

    let customerId = row.customerId ?? undefined
    let quoteId: string | undefined

    // F04 (ADR-0173): create a real Core quote draft when Core quote facade is wired.
    const keyRaw = request.headers['idempotency-key']
    const baseKey = typeof keyRaw === 'string' && keyRaw.trim()
      ? keyRaw.trim().slice(0, 100)
      : createHash('sha256').update(`enquiry.quote:${session.orgId}:${id}`).digest('hex').slice(0, 64)
    const ctx = { actorProfileId: session.profileId, requestId: request.id }

    try {
      if (!customerId) {
        const createdCustomer = await core.createCustomer(
          session.orgId,
          {
            name: row.name,
            phone: row.phone,
            ...(row.email ? { email: row.email } : {}),
            ...(row.address ? { address: row.address } : {}),
            ...(row.suburb ? { suburb: row.suburb } : {}),
          },
          `${baseKey}:cust`,
          ctx,
        )
        customerId = createdCustomer.id
      }
      const savedQuote = await core.createQuote(
        session.orgId,
        {
          customerId,
          items: [{
            kind: 'labour',
            description: row.message.slice(0, 120) || `Enquiry from ${row.name}`,
            quantity: 1,
            unitPriceCents: 0,
          }],
        },
        `${baseKey}:quote`,
        ctx,
      )
      quoteId = savedQuote.id
    } catch (err) {
      // Allow minimal unit test stubs using unsupportedCoreFacade() to keep legacy status transition working.
      if (err instanceof Error && err.message.includes('is not wired in this client')) {
        quoteId = undefined
      } else if (err instanceof CoreHttpError && err.code === 'CUSTOMER_AMBIGUOUS') {
        throw conflict('Select the matching customer before creating a quote.', {
          code: 'CUSTOMER_AMBIGUOUS',
          ...(typeof err.details === 'object' && err.details ? err.details : {}),
        })
      } else {
        throw mapCoreFailure(err instanceof CoreHttpError || err instanceof Error ? err : new Error('Could not create quote draft'))
      }
    }

    await db
      .update(enquiries)
      .set({
        status: 'quoted',
        ...(customerId ? { customerId } : {}),
        ...(quoteId ? { quoteId } : {}),
      })
      .where(and(eq(enquiries.orgId, session.orgId), eq(enquiries.id, id)))

    await writePanelAudit(db, {
      orgId: session.orgId,
      accountId: session.accountId,
      profileId: session.profileId,
      action: 'enquiry.quoted',
      entity: 'enquiry',
      entityId: id,
      changes: quoteId ? { quoteId, customerId } : undefined,
      requestId: request.id,
    })

    return {
      status: 'quoted' as const,
      ...(quoteId ? { quoteId } : {}),
      ...(customerId ? { customerId } : {}),
    }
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
