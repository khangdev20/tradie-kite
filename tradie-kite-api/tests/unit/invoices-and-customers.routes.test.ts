import { beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import type { SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { expectEqualities } from '../helpers/query-filters'

const INVOICE_ID = '11111111-1111-4111-8111-111111111111'
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222'
const JOB_ID = '33333333-3333-4333-8333-333333333333'

describe('ADR-0063: Invoice & Customer management API upgrades', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  describe('Invoice routes', () => {
    function buildInvoiceApp(dbMock: Record<string, unknown>) {
      dbMock.transaction = (fn: (tx: unknown) => Promise<unknown>) => fn(dbMock)
      vi.doMock('../../src/middleware/auth.middleware', () => ({
        requireAuth: async (req: any) => {
          req.tradie = { id: 'tradie-1' }
          req.tenant = { orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }
        },
        requireOnboarded: async () => {},
      }))
      vi.doMock('../../src/utils/tenant', () => ({
        requireTenant: () => ({ orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }),
      }))
      vi.doMock('../../src/config/db', () => ({ db: dbMock }))
      vi.doMock('../../src/config/redis', () => ({ redisConnection: {} }))
      vi.doMock('../../src/config/env', () => ({ env: { NODE_ENV: 'test' } }))
      vi.doMock('../../src/services/pdf.service', () => ({ generateInvoicePdf: vi.fn() }))
      vi.doMock('../../src/services/s3.service', () => ({
        getObjectBuffer: vi.fn(),
        getSignedS3Url: vi.fn(),
      }))
      vi.doMock('../../src/services/payment.service', () => ({
        PaymentService: { markInvoicePaid: vi.fn() },
        requireManualMethod: vi.fn(),
      }))
      vi.doMock('../../src/services/invoice-write.service', () => ({
        readInvoiceIssuer: vi.fn().mockResolvedValue({ timeZone: 'Australia/Sydney' }),
        createInvoice: vi.fn(),
        requireInvoiceKey: vi.fn(),
        saveInvoiceSignature: vi.fn(),
      }))
    }

    it('GET /api/v1/invoices returns joined customerName, customerPhone, jobTitle, and sentAt', async () => {
      const joinedRow = {
        id: INVOICE_ID,
        invoiceNumber: 'INV-0042',
        status: 'SENT',
        subtotalCents: 30000,
        gstCents: 3000,
        totalCents: 33000,
        jobId: JOB_ID,
        customerId: CUSTOMER_ID,
        customerName: 'Tom Reilly',
        customerPhone: '0412000111',
        jobTitle: 'Bathroom tap replacement',
        dueAt: new Date('2026-12-28T00:00:00.000Z'),
        paidAt: null,
        sentAt: new Date('2026-12-21T00:00:00.000Z'),
        signedAt: null,
        createdAt: new Date('2026-12-21T00:00:00.000Z'),
        updatedAt: new Date('2026-12-21T00:00:00.000Z'),
      }

      const selectChain: any = {
        from: vi.fn(() => selectChain),
        leftJoin: vi.fn(() => selectChain),
        where: vi.fn(() => selectChain),
        orderBy: vi.fn(() => selectChain),
        limit: vi.fn(() => selectChain),
        offset: vi.fn(() => Promise.resolve([joinedRow])),
      }

      buildInvoiceApp({ select: vi.fn(() => selectChain) })

      const { invoiceRoutes } = await import('../../src/routes/invoices/index')
      const app = Fastify()
      app.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
      await app.ready()

      const res = await app.inject({ method: 'GET', url: '/api/v1/invoices' })
      expect(res.statusCode).toBe(200)
      const body = res.json()
      expect(body.success).toBe(true)
      expect(body.data.invoices).toHaveLength(1)
      expect(body.data.invoices[0]).toMatchObject({
        id: INVOICE_ID,
        invoiceNumber: 'INV-0042',
        customerName: 'Tom Reilly',
        customerPhone: '0412000111',
        jobTitle: 'Bathroom tap replacement',
      })
      expect(body.data.invoices[0].sentAt).toBeTruthy()
      expect(selectChain.leftJoin).toHaveBeenCalledTimes(2)

      await app.close()
    })

    it('GET /api/v1/invoices/:id returns items, customer, and job; rejects invalid UUID or missing invoice with 404', async () => {
      const invoiceRow = {
        id: INVOICE_ID,
        invoiceNumber: 'INV-0042',
        status: 'SENT',
        subtotalCents: 30000,
        gstCents: 3000,
        totalCents: 33000,
        jobId: JOB_ID,
        customerId: CUSTOMER_ID,
        customerName: 'Tom Reilly',
        customerPhone: '0412000111',
        customerEmail: 'tom@example.com',
        jobTitle: 'Bathroom tap replacement',
        jobStatus: 'COMPLETED',
        dueAt: new Date('2026-12-28T00:00:00.000Z'),
        paidAt: null,
        sentAt: new Date('2026-12-21T00:00:00.000Z'),
        signedAt: null,
        paymentMethod: null,
        notes: 'Net 7 days',
        createdAt: new Date('2026-12-21T00:00:00.000Z'),
        updatedAt: new Date('2026-12-21T00:00:00.000Z'),
      }
      const lineItems = [
        {
          id: 'item-1',
          description: 'Labour 2hrs',
          qty: '2.00',
          unitPriceCents: 15000,
          lineTotalCents: 30000,
          unit: 'hr',
          sortOrder: 0,
        },
      ]

      let selectIdx = 0
      let foundInvoice = true
      const invoiceWhere = vi.fn()
      const dbMock = {
        select: vi.fn(() => {
          const call = selectIdx++
          const chain: any = {
            from: vi.fn(() => chain),
            leftJoin: vi.fn(() => chain),
            where: (condition: SQL) => {
              if (call === 0) invoiceWhere(condition)
              return chain
            },
            orderBy: vi.fn(() => Promise.resolve(lineItems)),
            limit: vi.fn(() => Promise.resolve(foundInvoice && call === 0 ? [invoiceRow] : [])),
          }
          return chain
        }),
      }

      buildInvoiceApp(dbMock)

      const { invoiceRoutes } = await import('../../src/routes/invoices/index')
      const app = Fastify()
      app.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
      await app.ready()

      // Valid owned invoice
      const okRes = await app.inject({ method: 'GET', url: `/api/v1/invoices/${INVOICE_ID}` })
      expect(okRes.statusCode).toBe(200)
      expectEqualities(invoiceWhere.mock.calls[0][0], 'invoices', { id: INVOICE_ID, org_id: 'org-1' })
      const okBody = okRes.json()
      expect(okBody.data.items).toHaveLength(1)
      expect(okBody.data.items[0].description).toBe('Labour 2hrs')
      expect(okBody.data.customer).toEqual({
        id: CUSTOMER_ID,
        name: 'Tom Reilly',
        phone: '0412000111',
        email: 'tom@example.com',
      })
      expect(okBody.data.job).toEqual({
        id: JOB_ID,
        title: 'Bathroom tap replacement',
        status: 'COMPLETED',
      })

      // Invalid UUID returns 404
      const invalidRes = await app.inject({ method: 'GET', url: '/api/v1/invoices/not-a-uuid' })
      expect(invalidRes.statusCode).toBe(404)
      expect(invalidRes.json().code).toBe('INVOICE_NOT_FOUND')

      // The no-row response is meaningful only if the query scoped the invoice to this tenant.
      invoiceWhere.mockClear()
      foundInvoice = false
      selectIdx = 0
      const missingRes = await app.inject({ method: 'GET', url: `/api/v1/invoices/${INVOICE_ID}` })
      expect(missingRes.statusCode).toBe(404)
      expectEqualities(invoiceWhere.mock.calls[0][0], 'invoices', { id: INVOICE_ID, org_id: 'org-1' })
      expect(missingRes.json().code).toBe('INVOICE_NOT_FOUND')

      await app.close()
    })

    it('PATCH /api/v1/invoices/:id/send transitions DRAFT -> SENT with 7-day dueAt, is idempotent for SENT, and rejects PAID/VOID with 409', async () => {
      let currentInvoice: any = {
        id: INVOICE_ID,
        orgId: 'org-1',
        status: 'DRAFT',
        abnAtIssue: '51824753556',
        dueAt: new Date('2020-06-01T00:00:00Z'),
        sentAt: null,
      }
      let capturedSet: any = null

      const dbMock = {
        select: vi.fn(() => {
          const chain: any = {
            from: vi.fn(() => chain),
            where: vi.fn(() => chain),
            for: vi.fn(() => Promise.resolve(currentInvoice ? [currentInvoice] : [])),
            limit: vi.fn(() => Promise.resolve([currentInvoice])),
          }
          return chain
        }),
        update: vi.fn(() => ({
          set: vi.fn((vals: any) => {
            capturedSet = vals
            return {
              where: vi.fn(() => ({
                returning: vi.fn(() =>
                  Promise.resolve([
                    {
                      id: INVOICE_ID,
                      status: vals.status,
                      sentAt: vals.sentAt,
                      dueAt: vals.dueAt,
                    },
                  ]),
                ),
              })),
            }
          }),
        })),
      }

      buildInvoiceApp(dbMock)

      const { invoiceRoutes } = await import('../../src/routes/invoices/index')
      const app = Fastify()
      app.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
      await app.ready()

      // DRAFT -> SENT
      const draftRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/send` })
      expect(draftRes.statusCode).toBe(200)
      const draftBody = draftRes.json()
      expect(draftBody.data.status).toBe('SENT')
      expect(draftBody.data.alreadySent).toBe(false)
      expect(draftBody.data.timeZone).toBe('Australia/Sydney')
      expect(capturedSet).toMatchObject({ issuedAt: capturedSet.sentAt, pdfUrl: null, pdfGeneratedAt: null })
      expect(capturedSet.sentAt).toBeInstanceOf(Date)
      expect(capturedSet.dueAt).toBeInstanceOf(Date)
      const diffDays = Math.round((capturedSet.dueAt.getTime() - capturedSet.sentAt.getTime()) / (1000 * 60 * 60 * 24))
      expect(diffDays).toBe(7)

      // Already SENT -> idempotent
      currentInvoice = {
        id: INVOICE_ID,
        orgId: 'org-1',
        status: 'SENT',
        dueAt: new Date('2026-12-28T00:00:00.000Z'),
        sentAt: new Date('2026-12-21T00:00:00.000Z'),
      }
      const sentRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/send` })
      expect(sentRes.statusCode).toBe(200)
      expect(sentRes.json().data.alreadySent).toBe(true)

      // PAID -> 409
      currentInvoice = { id: INVOICE_ID, orgId: 'org-1', status: 'PAID' }
      const paidRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/send` })
      expect(paidRes.statusCode).toBe(409)
      expect(paidRes.json().code).toBe('INVOICE_CANNOT_SEND')

      // VOID -> 409
      currentInvoice = { id: INVOICE_ID, orgId: 'org-1', status: 'VOID' }
      const voidRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/send` })
      expect(voidRes.statusCode).toBe(409)
      expect(voidRes.json().code).toBe('INVOICE_CANNOT_SEND')

      await app.close()
    })

    it('PATCH /api/v1/invoices/:id/void transitions SENT -> VOID, is idempotent for VOID, and rejects PAID with 409', async () => {
      let currentInvoice: any = { id: INVOICE_ID, orgId: 'org-1', status: 'SENT' }

      const dbMock = {
        select: vi.fn(() => {
          const chain: any = {
            from: vi.fn(() => chain),
            where: vi.fn(() => chain),
            for: vi.fn(() => Promise.resolve(currentInvoice ? [currentInvoice] : [])),
            limit: vi.fn(() => Promise.resolve([])), // No open card attempt.
          }
          return chain
        }),
        update: vi.fn(() => ({
          set: vi.fn((vals: any) => ({
            where: vi.fn(() => ({
              returning: vi.fn(() => Promise.resolve([{ id: INVOICE_ID, status: vals.status }])),
            })),
          })),
        })),
      }

      buildInvoiceApp(dbMock)

      const { invoiceRoutes } = await import('../../src/routes/invoices/index')
      const app = Fastify()
      app.register(invoiceRoutes, { prefix: '/api/v1/invoices' })
      await app.ready()

      // SENT -> VOID
      const voidRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/void` })
      expect(voidRes.statusCode).toBe(200)
      expect(voidRes.json().data).toEqual({
        invoiceId: INVOICE_ID,
        status: 'VOID',
        alreadyVoid: false,
      })

      // Already VOID -> idempotent
      currentInvoice = { id: INVOICE_ID, orgId: 'org-1', status: 'VOID' }
      const repeatRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/void` })
      expect(repeatRes.statusCode).toBe(200)
      expect(repeatRes.json().data.alreadyVoid).toBe(true)

      // PAID -> strictly 409 (immutable ledger ADR-0040)
      currentInvoice = { id: INVOICE_ID, orgId: 'org-1', status: 'PAID' }
      const paidRes = await app.inject({ method: 'PATCH', url: `/api/v1/invoices/${INVOICE_ID}/void` })
      expect(paidRes.statusCode).toBe(409)
      expect(paidRes.json().code).toBe('INVOICE_CANNOT_VOID')

      await app.close()
    })
  })

  describe('Customer detail route', () => {
    it('GET /api/v1/customers/:id returns jobs, invoices, and outstandingCents (SENT + OVERDUE only)', async () => {
      const customerRow = {
        id: CUSTOMER_ID,
        orgId: 'org-1',
        name: 'Tom Reilly',
        phone: '0412000111',
        email: 'tom@example.com',
        suburb: 'Bardon',
        totalJobs: 2,
        totalSpentCents: 44000,
        // A partial payment makes the balance different from the history's gross total.
        outstandingCents: 30500,
      }
      const customerJobs = [
        { id: JOB_ID, title: 'Hot water service', status: 'COMPLETED', createdAt: new Date('2026-12-20T00:00:00.000Z') },
      ]
      const customerInvoices = [
        { id: 'inv-1', invoiceNumber: 'INV-0001', status: 'PAID', totalCents: 44000, createdAt: new Date() },
        { id: 'inv-2', invoiceNumber: 'INV-0002', status: 'SENT', totalCents: 22000, createdAt: new Date() },
        { id: 'inv-3', invoiceNumber: 'INV-0003', status: 'OVERDUE', totalCents: 11500, createdAt: new Date() },
        { id: 'inv-4', invoiceNumber: 'INV-0004', status: 'DRAFT', totalCents: 9900, createdAt: new Date() },
        { id: 'inv-5', invoiceNumber: 'INV-0005', status: 'VOID', totalCents: 5500, createdAt: new Date() },
      ]

      let selectIdx = 0
      const dbMock = {
        select: vi.fn((_fields: { outstandingCents: SQL }) => {
          const call = selectIdx++
          const chain: any = {
            from: vi.fn(() => chain),
            where: vi.fn(() => chain),
            orderBy: vi.fn(() => (call === 1 ? Promise.resolve(customerJobs) : chain)),
            limit: vi.fn(() => {
              if (call === 0) return Promise.resolve([customerRow])
              return Promise.resolve(customerInvoices)
            }),
          }
          return chain
        }),
      }

      vi.doMock('../../src/middleware/auth.middleware', () => ({
        requireAuth: async (req: any) => {
          req.tradie = { id: 'tradie-1' }
          req.tenant = { orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }
        },
      }))
      vi.doMock('../../src/utils/tenant', () => ({
        requireTenant: () => ({ orgId: 'org-1', profileId: 'prof-1', accountId: 'tradie-1', role: 'owner' }),
      }))
      vi.doMock('../../src/config/db', () => ({ db: dbMock }))

      const { customerRoutes } = await import('../../src/routes/customers/index')
      const app = Fastify()
      app.register(customerRoutes, { prefix: '/api/v1/customers' })
      await app.ready()

      const res = await app.inject({ method: 'GET', url: `/api/v1/customers/${CUSTOMER_ID}` })
      expect(res.statusCode).toBe(200)
      const body = res.json()
      expect(body.success).toBe(true)
      expect(body.data.jobs).toHaveLength(1)
      expect(body.data.invoices).toHaveLength(5)
      // Inspect the actual aggregate selected by the route, independently of
      // the stubbed DB result. The limited history is not the source of the total.
      const [projection] = dbMock.select.mock.calls[0]
      const aggregate = new PgDialect().sqlToQuery(projection.outstandingCents).sql.replace(/\s+/g, ' ')
      expect(aggregate).toContain('sum(greatest(i.total_cents - i.paid_cents, 0))')
      expect(aggregate).toContain('i.org_id = "customers"."org_id"')
      expect(aggregate).toContain('i.customer_id = "customers"."id"')
      expect(aggregate).toContain("i.status in ('SENT', 'OVERDUE')")
      expect(body.data.outstandingCents).toBe(30500)

      await app.close()
    })
  })
})
