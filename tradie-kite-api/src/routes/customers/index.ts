import { createHash, randomUUID } from 'node:crypto'
import { FastifyInstance } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { idempotencyKeys } from '../../db/schema/audit'
import { customers } from '../../db/schema/customers'
import { invoices } from '../../db/schema/invoices'
import { jobs } from '../../db/schema/jobs'
import { eq, and, ilike, or, desc, ne, getTableColumns, lt } from 'drizzle-orm'
import { customerOwed, customerPaid } from '../../services/customer-invoice-totals'
import { invoiceDates } from '../../services/invoice-dates'
import { z } from 'zod'
import { listCursorQuerySchema, customerCreateBodySchema } from '@tradiemate/contracts'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
import { optionalCreateKey } from '../../utils/create-key'
import { decodeCreatedCursor, nextCreatedCursor } from '../../utils/cursor'

const listQuery = z.object({
  search: z.string().trim().optional(),
  filter: z.enum(['all', 'on_app', 'not_invited']).default('all'),
}).merge(listCursorQuerySchema)

const customerInput = customerCreateBodySchema
const customerPatch = customerInput.partial()
const customerId = z.string().uuid()
const customerWithTotals = {
  ...getTableColumns(customers),
  totalSpentCents: customerPaid,
  outstandingCents: customerOwed,
}

async function createCustomer(values: typeof customers.$inferInsert, profileId: string, key?: string) {
  if (!key) {
    const [customer] = await db.insert(customers).values(values).returning()
    return customer
  }

  const { orgId, tradieId } = values
  const scope = `customer.create:${orgId}:${profileId}`
  const requestHash = createHash('sha256').update(JSON.stringify(values)).digest('hex')
  return db.transaction(async tx => {
    // Preallocate the ID so the receipt and customer commit together without storing personal details twice.
    const id = randomUUID()
    const [claim] = await tx.insert(idempotencyKeys).values({
      orgId, scope, key, requestHash, status: 'completed', response: id,
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
    }).onConflictDoNothing({ target: [idempotencyKeys.scope, idempotencyKeys.key] })
      .returning({ id: idempotencyKeys.id })
    if (claim) {
      const [customer] = await tx.insert(customers).values({ ...values, id }).returning()
      return customer
    }

    const [saved] = await tx.select().from(idempotencyKeys).where(and(
      eq(idempotencyKeys.orgId, orgId), eq(idempotencyKeys.scope, scope), eq(idempotencyKeys.key, key),
    ))
    if (saved?.requestHash !== requestHash || saved.status !== 'completed' || typeof saved.response !== 'string') {
      throw new AppError('This save key belongs to another customer request.', 409, 'IDEMPOTENCY_CONFLICT')
    }
    const [customer] = await tx.select().from(customers).where(and(
      eq(customers.orgId, orgId), eq(customers.tradieId, tradieId), eq(customers.id, saved.response),
    ))
    if (!customer) throw new AppError('Customer unavailable.', 409, 'CUSTOMER_NOT_FOUND')
    return customer
  })
}

export async function customerRoutes(fastify: FastifyInstance) {
  fastify.get('/', { preHandler: [requireAuth] }, async (request) => {
    const query = listQuery.safeParse(request.query)
    if (!query.success) {
      throw new AppError(query.error.issues[0].message, 422, 'VALIDATION_ERROR', query.error.issues)
    }

    const { search, filter, limit } = query.data
    const cursor = decodeCreatedCursor(query.data.cursor)
    const conditions = [eq(customers.orgId, requireTenant(request).orgId)]

    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
      conditions.push(or(
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
        ilike(customers.suburb, pattern),
      )!)
    }

    // Placeholder until customers have a real invite or app-link flag.
    if (filter === 'not_invited') conditions.push(eq(customers.source, 'MANUAL'))
    if (filter === 'on_app') conditions.push(ne(customers.source, 'MANUAL'))
    if (cursor) {
      const createdAt = new Date(cursor.createdAt)
      conditions.push(or(
        lt(customers.createdAt, createdAt),
        and(eq(customers.createdAt, createdAt), lt(customers.id, cursor.id)),
      )!)
    }

    const customerList = await db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        email: customers.email,
        suburb: customers.suburb,
        state: customers.state,
        totalJobs: customers.totalJobs,
        totalSpentCents: customerPaid,
        outstandingCents: customerOwed,
        lastJobAt: customers.lastJobAt,
        source: customers.source,
        createdAt: customers.createdAt,
      })
      .from(customers)
      .where(and(...conditions))
      .orderBy(desc(customers.createdAt), desc(customers.id))
      .limit(limit)

    return {
      success: true,
      data: {
        customers: customerList,
        meta: {
          limit,
          nextCursor: nextCreatedCursor(customerList, limit),
        },
      },
    }
  })

  fastify.get<{ Params: { id: string } }>('/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params
    const { orgId } = requireTenant(request)
    if (!customerId.safeParse(id).success) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const [customer] = await db
      .select(customerWithTotals)
      .from(customers)
      .where(and(eq(customers.id, id), eq(customers.orgId, orgId)))
      .limit(1)

    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const [customerJobs, customerInvoices] = await Promise.all([
      db
        .select()
        .from(jobs)
        .where(and(eq(jobs.customerId, id), eq(jobs.orgId, orgId)))
        .orderBy(desc(jobs.createdAt)),
      db
        .select({
          id: invoices.id,
          invoiceNumber: invoices.invoiceNumber,
          ...invoiceDates(orgId),
          subtotalCents: invoices.subtotalCents,
          gstCents: invoices.gstCents,
          totalCents: invoices.totalCents,
          paidCents: invoices.paidCents,
          jobId: invoices.jobId,
          paidAt: invoices.paidAt,
          signedAt: invoices.signedAt,
          createdAt: invoices.createdAt,
        })
        .from(invoices)
        .where(and(eq(invoices.customerId, id), eq(invoices.orgId, orgId)))
        .orderBy(desc(invoices.createdAt), desc(invoices.id))
        .limit(50),
    ])

    return {
      success: true,
      data: {
        ...customer,
        jobs: customerJobs,
        invoices: customerInvoices,
      },
    }
  })

  fastify.patch<{ Params: { id: string } }>('/:id', { preHandler: [requireAuth] }, async (request) => {
    const { id } = request.params
    if (!customerId.safeParse(id).success) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    const body = customerPatch.safeParse(request.body)
    if (!body.success) {
      throw new AppError(body.error.issues[0].message, 400, 'VALIDATION_ERROR')
    }

    const [customer] = await db
      .update(customers)
      .set({ ...body.data, updatedAt: new Date() })
      .where(and(eq(customers.id, id), eq(customers.orgId, requireTenant(request).orgId)))
      .returning(customerWithTotals)

    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND')
    }

    return { success: true, data: customer }
  })

  fastify.post('/', { preHandler: [requireAuth] }, async (request, reply) => {
    const body = customerInput.safeParse(request.body)
    if (!body.success) {
      throw new AppError(body.error.issues[0].message, 400, 'VALIDATION_ERROR')
    }

    const { orgId, profileId } = requireTenant(request)
    const key = optionalCreateKey(request.headers['idempotency-key'])
    const customer = await createCustomer({ ...body.data, tradieId: request.tradie.id, orgId }, profileId, key)

    return reply.status(201).send({ success: true, data: customer })
  })
}
