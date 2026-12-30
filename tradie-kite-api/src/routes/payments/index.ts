import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth, requireOnboarded } from '../../middleware/auth.middleware'
import { StripeService } from '../../services/stripe.service'
import { EntitlementService } from '../../services/entitlement.service'
import { PaymentService, expectedAmountSchema, requireStripeAccount } from '../../services/payment.service'
import { AppError } from '../../utils/errors'
import { requireTenant } from '../../utils/tenant'
import { InternalOrgService } from '../../services/internal-org.service'
import { and, eq } from 'drizzle-orm'
import { db } from '../../config/db'
import { invoices } from '../../db/schema/invoices'
import { issueDocumentLink } from '../../services/customer-link.service'
import { closeInvoiceCheckout, publicInvoiceOrigin } from '../../services/invoice-checkout.service'

const invoiceBody = z.object({ invoiceId: z.string().uuid() })
const collectionBody = invoiceBody.extend({ expectedAmountCents: expectedAmountSchema })
const confirmBody = invoiceBody.extend({ paymentIntentId: z.string().startsWith('pi_').max(255) })
const reconcileBody = z.object({ invoiceIds: z.array(z.string().uuid()).max(50).optional() })

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body)
  if (!result.success) throw new AppError('Invalid payment request.', 422, 'VALIDATION_ERROR', result.error.issues)
  return result.data
}

async function requireTapToPay(orgId: string) {
  const org = await InternalOrgService.requireActiveOrg(orgId)
  await EntitlementService.requireEntitlement(org.ownerId, 'tapToPayEnabled')
}

export async function paymentRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireAuth)
  fastify.addHook('preHandler', requireOnboarded)

  fastify.post('/invoice-link', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { invoiceId } = parseBody(invoiceBody, request.body)
    const { orgId } = requireTenant(request)
    const origin = publicInvoiceOrigin()
    const { token, expiresAt } = await db.transaction(async tx => {
      const [invoice] = await tx.select({ status: invoices.status }).from(invoices)
        .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId))).for('share')
      if (!invoice) throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND')
      if (!['SENT', 'OVERDUE', 'PAID'].includes(invoice.status)) {
        throw new AppError('Only issued invoices and receipts can be shared.', 409, 'INVOICE_NOT_ISSUED')
      }
      return issueDocumentLink(tx, orgId, invoiceId, 'pay')
    })
    return { success: true, data: { url: `${origin}/invoice#${token}`, expiresAt } }
  })

  fastify.post('/close-checkout', async (request) => {
    const { invoiceId } = parseBody(invoiceBody, request.body)
    await closeInvoiceCheckout(requireTenant(request).orgId, invoiceId)
    return { success: true }
  })

  fastify.post('/connection-token', async (request) => {
    const { orgId } = requireTenant(request)
    await requireTapToPay(orgId)
    const { externalAccountId } = await requireStripeAccount(orgId, 'card_payments')
    const secret = await StripeService.createConnectionToken(externalAccountId)
    return { success: true, data: { secret } }
  })

  fastify.post('/tap-to-pay', async (request) => {
    const body = parseBody(collectionBody, request.body)
    const { orgId } = requireTenant(request)
    await requireTapToPay(orgId)
    const data = await PaymentService.startStripePayment({ ...body, orgId, method: 'card_present', requestId: request.id })
    return { success: true, data }
  })

  fastify.post('/tap-to-pay/cancel', async (request) => {
    const body = parseBody(confirmBody, request.body)
    const { orgId, profileId } = requireTenant(request)
    const data = await PaymentService.cancelTapToPay({ ...body, orgId, profileId, requestId: request.id })
    return { success: true, data }
  })

  fastify.post('/confirm', async (request) => {
    const body = parseBody(confirmBody, request.body)
    const { orgId, profileId } = requireTenant(request)
    const { invoice, alreadyPaid } = await PaymentService.confirmStripePayment({
      ...body, orgId, profileId, requestId: request.id, source: 'client',
    })
    return { success: true, data: { invoiceId: invoice.id, status: invoice.status, alreadyPaid } }
  })

  fastify.post('/record-cash', async (request) => {
    const body = parseBody(collectionBody, request.body)
    const { orgId, profileId } = requireTenant(request)
    const { invoice } = await PaymentService.markInvoicePaid({
      ...body, orgId, profileId, method: 'CASH', source: 'client', requestId: request.id,
    })
    return { success: true, data: { invoiceId: invoice.id, status: invoice.status } }
  })

  fastify.post('/reconcile', async (request) => {
    const { invoiceIds } = parseBody(reconcileBody, request.body ?? {})
    const { orgId } = requireTenant(request)
    const results = await PaymentService.reconcile(orgId, request.id, invoiceIds)
    return { success: true, data: { results } }
  })
}
