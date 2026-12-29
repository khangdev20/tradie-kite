import { FastifyInstance } from 'fastify'
import { requireAuth } from '../../middleware/auth.middleware'
import { db } from '../../config/db'
import { customers } from '../../db/schema/customers'
import { invoices } from '../../db/schema/invoices'
import { jobs } from '../../db/schema/jobs'
import { eq, and, ilike, or, desc, ne, getTableColumns, lt } from 'drizzle-orm'
import { customerOwed, customerPaid } from '../../services/customer-invoice-totals'
import { z } from 'zod'
import { listCursorQuerySchema, customerCreateBodySchema } from '@tradiemate/contracts'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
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
          status: invoices.status,
          subtotalCents: invoices.subtotalCents,
          gstCents: invoices.gstCents,
          totalCents: invoices.totalCents,
          jobId: invoices.jobId,
          dueAt: invoices.dueAt,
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

    const [customer] = await db
      .insert(customers)
      .values({ ...body.data, tradieId: request.tradie.id, orgId: requireTenant(request).orgId })
      .returning()

    return reply.status(201).send({ success: true, data: customer })
  })
}
