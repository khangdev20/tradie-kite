import type { FastifyInstance } from 'fastify'
import { and, asc, desc, eq, lt, or } from 'drizzle-orm'
import { addDays } from 'date-fns'
import { z } from 'zod'
import { listCursorQuerySchema } from '@tradiemate/contracts'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { normalizeR2Key } from '../../config/r2'
import { invoices, invoiceItems } from '../../db/schema/invoices'
import { customers } from '../../db/schema/customers'
import { jobs } from '../../db/schema/jobs'
import { tradies } from '../../db/schema/tradies'
import { requireTenant } from '../../utils/tenant'
import { AppError } from '../../utils/errors'
import { createInvoice, requireInvoiceKey, saveInvoiceSignature } from '../../services/invoice-write.service'
import { PaymentService, requireManualMethod } from '../../services/payment.service'
import { generateInvoicePdf } from '../../services/pdf.service'
import { getObjectBuffer, getSignedS3Url } from '../../services/s3.service'
import { decodeCreatedCursor, nextCreatedCursor } from '../../utils/cursor'

const INVOICE_PDF_TTL_SECONDS = 60
const DEFAULT_DUE_DAYS = 7
const invoiceIdSchema = z.string().uuid()

async function ensureInvoicePdfKey(invoice: typeof invoices.$inferSelect, orgId: string): Promise<string> {
  const existingKey = normalizeR2Key(invoice.pdfUrl)
  if (existingKey) return existingKey

  const [tradie] = await db
    .select({ firstName: tradies.firstName, lastName: tradies.lastName, abn: tradies.abn })
    .from(tradies)
    .where(eq(tradies.id, invoice.tradieId))
    .limit(1)
  const items = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id))
  const generated = await generateInvoicePdf({
    invoiceId: invoice.id,
    tradieId: invoice.tradieId,
    invoiceNumber: invoice.invoiceNumber,
    tradieName: `${tradie?.firstName ?? ''} ${tradie?.lastName ?? ''}`.trim(),
    abn: tradie?.abn,
    items: items.map((item) => ({
      description: item.description,
      quantity: item.qty,
      unitPriceCents: item.unitPriceCents,
      lineTotalCents: item.lineTotalCents,
    })),
    subtotalCents: invoice.subtotalCents,
    gstCents: invoice.gstCents,
    totalCents: invoice.totalCents,
    dueAt: invoice.dueAt,
  })
  const key = normalizeR2Key(generated.storagePath) ?? normalizeR2Key(generated.pdfUrl)
  if (!key) {
    throw new AppError('Could not store invoice PDF.', 502, 'STORAGE_ERROR')
  }
  await db
    .update(invoices)
    .set({ pdfUrl: key, pdfGeneratedAt: new Date() })
    .where(and(eq(invoices.id, invoice.id), eq(invoices.orgId, orgId)))
  return key
}

export async function invoiceRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  // 0. List invoices for tradie — cursor pagination (ADR-0044)
  fastify.get<{ Querystring: { status?: string; limit?: number; offset?: number; cursor?: string } }>('/', async (request) => {
    const cursorQuery = listCursorQuerySchema.safeParse(request.query)
    if (!cursorQuery.success) {
      throw new AppError('Invalid pagination.', 422, 'VALIDATION_ERROR', cursorQuery.error.issues)
    }
    const { status, offset = 0 } = request.query as { status?: string; offset?: number }
    const { orgId } = requireTenant(request)
    const limit = cursorQuery.data.limit
    const cursor = decodeCreatedCursor(cursorQuery.data.cursor)

    const conditions = [eq(invoices.orgId, orgId)]
    if (status) {
      conditions.push(eq(invoices.status, status as any))
    }
    if (cursor) {
      const createdAt = new Date(cursor.createdAt)
      conditions.push(
        or(
          lt(invoices.createdAt, createdAt),
          and(eq(invoices.createdAt, createdAt), lt(invoices.id, cursor.id)),
        )!,
      )
    }

    const invoiceList = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
        totalCents: invoices.totalCents,
        jobId: invoices.jobId,
        customerId: invoices.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        jobTitle: jobs.title,
        dueAt: invoices.dueAt,
        paidAt: invoices.paidAt,
        sentAt: invoices.sentAt,
        signedAt: invoices.signedAt,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
      })
      .from(invoices)
      .leftJoin(customers, and(eq(customers.id, invoices.customerId), eq(customers.orgId, orgId)))
      .leftJoin(jobs, and(eq(jobs.id, invoices.jobId), eq(jobs.orgId, orgId)))
      .where(and(...conditions))
      .orderBy(desc(invoices.createdAt), desc(invoices.id))
      .limit(limit)
      .offset(cursor ? 0 : offset)

    return {
      success: true,
      data: {
        invoices: invoiceList,
        meta: {
          limit,
          offset: cursor ? undefined : offset,
          nextCursor: nextCreatedCursor(invoiceList, limit),
        },
      },
    }
  })

  fastify.post('/', async (request, reply) => {
    const { orgId, accountId } = requireTenant(request)
    const { response, replay } = await createInvoice({
      orgId,
      tradieId: accountId,
      body: request.body,
      key: requireInvoiceKey(request.headers['idempotency-key']),
    })
    if (!replay) {
      try {
        await ensureInvoicePdfKey(response.body.data, orgId)
      } catch (error) {
        request.log.warn({ err: error, invoiceId: response.body.data.id }, 'Invoice PDF generation failed')
      }
    }
    return reply.code(response.statusCode).send(response.body)
  })

  /**
   * GET /api/v1/invoices/:id
   * Org-scoped single invoice with line items, customer contact, and linked job summary (ADR-0063).
   */
  fastify.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { id } = request.params
    const { orgId } = requireTenant(request)
    if (!invoiceIdSchema.safeParse(id).success) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }

    const [row] = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        subtotalCents: invoices.subtotalCents,
        gstCents: invoices.gstCents,
        totalCents: invoices.totalCents,
        jobId: invoices.jobId,
        customerId: invoices.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        customerEmail: customers.email,
        jobTitle: jobs.title,
        jobStatus: jobs.status,
        dueAt: invoices.dueAt,
        paidAt: invoices.paidAt,
        sentAt: invoices.sentAt,
        signedAt: invoices.signedAt,
        paymentMethod: invoices.paymentMethod,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
        updatedAt: invoices.updatedAt,
      })
      .from(invoices)
      .leftJoin(customers, and(eq(customers.id, invoices.customerId), eq(customers.orgId, orgId)))
      .leftJoin(jobs, and(eq(jobs.id, invoices.jobId), eq(jobs.orgId, orgId)))
      .where(and(eq(invoices.id, id), eq(invoices.orgId, orgId)))
      .limit(1)

    if (!row) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }

    const items = await db
      .select({
        id: invoiceItems.id,
        description: invoiceItems.description,
        qty: invoiceItems.qty,
        unitPriceCents: invoiceItems.unitPriceCents,
        lineTotalCents: invoiceItems.lineTotalCents,
        unit: invoiceItems.unit,
        sortOrder: invoiceItems.sortOrder,
      })
      .from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, row.id))
      .orderBy(asc(invoiceItems.sortOrder), asc(invoiceItems.createdAt))

    return {
      success: true,
      data: {
        ...row,
        customer: row.customerId
          ? {
              id: row.customerId,
              name: row.customerName ?? 'Customer',
              phone: row.customerPhone ?? null,
              email: row.customerEmail ?? null,
            }
          : null,
        job: row.jobId
          ? {
              id: row.jobId,
              title: row.jobTitle ?? 'Job',
              status: row.jobStatus ?? null,
            }
          : null,
        items,
      },
    }
  })

  /**
   * PATCH /api/v1/invoices/:id/send
   * Issues a DRAFT invoice (DRAFT -> SENT) with a default 7-day due date when unset (ADR-0063).
   */
  fastify.patch<{ Params: { id: string } }>('/:id/send', async (request) => {
    const { id } = request.params
    const { orgId } = requireTenant(request)
    if (!invoiceIdSchema.safeParse(id).success) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.orgId, orgId)))
      .limit(1)

    if (!invoice) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }
    if (invoice.status === 'PAID' || invoice.status === 'VOID') {
      throw new AppError('Paid or void invoices cannot be sent.', 409, 'INVOICE_CANNOT_SEND')
    }
    if (invoice.status === 'SENT' || invoice.status === 'OVERDUE') {
      return {
        success: true,
        data: {
          invoiceId: invoice.id,
          status: invoice.status,
          sentAt: invoice.sentAt,
          dueAt: invoice.dueAt,
          alreadySent: true,
        },
      }
    }

    const now = new Date()
    const dueAt = invoice.dueAt ?? addDays(now, DEFAULT_DUE_DAYS)
    const [updated] = await db
      .update(invoices)
      .set({
        status: 'SENT',
        sentAt: now,
        dueAt,
        updatedAt: now,
      })
      .where(and(eq(invoices.id, invoice.id), eq(invoices.orgId, orgId)))
      .returning({
        id: invoices.id,
        status: invoices.status,
        sentAt: invoices.sentAt,
        dueAt: invoices.dueAt,
      })

    return {
      success: true,
      data: {
        invoiceId: updated.id,
        status: updated.status,
        sentAt: updated.sentAt,
        dueAt: updated.dueAt,
        alreadySent: false,
      },
    }
  })

  /**
   * PATCH /api/v1/invoices/:id/void
   * Voids an unpaid invoice (DRAFT/SENT/OVERDUE -> VOID). Paid invoices are immutable (ADR-0040/ADR-0063).
   */
  fastify.patch<{ Params: { id: string } }>('/:id/void', async (request) => {
    const { id } = request.params
    const { orgId } = requireTenant(request)
    if (!invoiceIdSchema.safeParse(id).success) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }

    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.orgId, orgId)))
      .limit(1)

    if (!invoice) {
      throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
    }
    if (invoice.status === 'PAID') {
      throw new AppError('Paid invoices cannot be voided.', 409, 'INVOICE_CANNOT_VOID')
    }
    if (invoice.status === 'VOID') {
      return {
        success: true,
        data: {
          invoiceId: invoice.id,
          status: invoice.status,
          alreadyVoid: true,
        },
      }
    }

    const [updated] = await db
      .update(invoices)
      .set({
        status: 'VOID',
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoice.id), eq(invoices.orgId, orgId)))
      .returning({
        id: invoices.id,
        status: invoices.status,
      })

    return {
      success: true,
      data: {
        invoiceId: updated.id,
        status: updated.status,
        alreadyVoid: false,
      },
    }
  })

  /**
   * GET /api/v1/invoices/:id/pdf
   * Tier 2 Short-Lived Access (ADR-0054): issues a 60s presigned GET URL against
   * the private R2 bucket after verifying org ownership. Regenerates legacy file:// rows.
   */
  fastify.get<{ Params: { id: string } }>('/:id/pdf', async (request, reply) => {
    const { orgId } = requireTenant(request)
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, request.params.id), eq(invoices.orgId, orgId)))
      .limit(1)
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')

    const key = await ensureInvoicePdfKey(invoice, orgId)
    const safeFilename = `${invoice.invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`
    const pdfUrl = await getSignedS3Url(key, INVOICE_PDF_TTL_SECONDS, {
      responseContentType: 'application/pdf',
      responseContentDisposition: `inline; filename="${safeFilename}"`,
    })

    reply.header('Cache-Control', 'private, no-store')
    return {
      success: true,
      data: { pdfUrl, expiresIn: INVOICE_PDF_TTL_SECONDS },
    }
  })

  /**
   * GET /api/v1/invoices/:id/signature/file
   * Tier 1 Auth-Gated Proxy (ADR-0054): streams customer signature PNG only to org members.
   */
  fastify.get<{ Params: { id: string } }>('/:id/signature/file', async (request, reply) => {
    const { orgId } = requireTenant(request)
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, request.params.id), eq(invoices.orgId, orgId)))
      .limit(1)
    if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')

    const key = normalizeR2Key(invoice.signatureUrl)
    let buffer: Buffer
    let contentType = 'image/png'

    if (key) {
      const object = await getObjectBuffer(key)
      buffer = object.buffer
      contentType = object.contentType.startsWith('image/') ? object.contentType : 'image/png'
    } else if (invoice.signatureData) {
      const cleaned = invoice.signatureData.replace(/^data:image\/\w+;base64,/, '')
      buffer = Buffer.from(cleaned, 'base64')
    } else {
      throw new AppError('Signature not found.', 404, 'SIGNATURE_NOT_FOUND')
    }

    return reply
      .header('Content-Type', contentType)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Disposition', 'inline; filename="signature.png"')
      .send(buffer)
  })

  fastify.patch<{ Params: { id: string }; Body: { signatureData?: unknown } }>('/:id/signature', async (request) => {
    const { orgId } = requireTenant(request)
    const data = await saveInvoiceSignature(orgId, request.params.id, request.body?.signatureData)
    return { success: true, data }
  })

  fastify.patch<{ Params: { id: string }; Body: { paymentMethod?: unknown; signatureData?: unknown } }>('/:id/paid', async (request) => {
    const { orgId, profileId } = requireTenant(request)
    const method = requireManualMethod(request.body?.paymentMethod)
    if (request.body.signatureData !== undefined) {
      await saveInvoiceSignature(orgId, request.params.id, request.body.signatureData)
    }
    const { invoice, alreadyPaid } = await PaymentService.markInvoicePaid({
      orgId,
      profileId,
      invoiceId: request.params.id,
      method,
      requestId: request.id,
      source: 'client',
    })
    const hasSignature = Boolean(invoice.signatureUrl || invoice.signatureData)
    return {
      success: true,
      data: {
        invoiceId: invoice.id,
        status: invoice.status,
        signedAt: invoice.signedAt,
        hasSignature,
        signaturePath: hasSignature ? `/api/v1/invoices/${invoice.id}/signature/file` : null,
        alreadyPaid,
      },
    }
  })
}
