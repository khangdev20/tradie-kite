import { bindTenant } from '@tradiemate/contracts/tenant-db'
import { asc, eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { db } from '../../config/db'
import { invoiceItems } from '../../db/schema/invoices'
import { resolveDocumentLink } from '../../services/customer-link.service'
import { linkedInvoice, startCheckout } from '../../services/invoice-checkout.service'
import { InternalOrgService } from '../../services/internal-org.service'
import { findStripeAccount } from '../../services/payment.service'
import { AppError } from '../../utils/errors'

async function access(request: FastifyRequest) {
  const link = await resolveDocumentLink(request.headers['x-customer-link'], 'pay')
  if (!link) throw new AppError('Invoice link unavailable.', 404, 'INVOICE_LINK_UNAVAILABLE')
  bindTenant(link.orgId)
  const org = await InternalOrgService.requireActiveOrg(link.orgId)
  return { link, org }
}

export function registerPublicInvoice(app: FastifyInstance) {
  app.get('/invoice', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { link, org } = await access(request)
    const account = await findStripeAccount(link.orgId)
    const data = await db.transaction(async tx => {
      const invoice = await linkedInvoice(tx, link)
      const items = await tx.select({
        description: invoiceItems.description, quantity: invoiceItems.qty, totalCents: invoiceItems.lineTotalCents,
      }).from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id))
        .orderBy(asc(invoiceItems.sortOrder))
      return {
        issuer: invoice.issuerNameAtIssue ?? org.name, abn: invoice.abnAtIssue,
        number: invoice.invoiceNumber, status: invoice.status, timeZone: invoice.timeZone,
        issuedAt: invoice.sentAt ?? invoice.issuedAt, dueAt: invoice.dueAt, paidAt: invoice.paidAt,
        subtotalCents: invoice.subtotalCents, gstCents: invoice.gstCents,
        totalCents: invoice.totalCents, paidCents: invoice.paidCents, currency: invoice.currency,
        canPay: invoice.status !== 'PAID' && invoice.totalCents > invoice.paidCents &&
          account?.status === 'active' && account.capabilities.includes('card_payments'),
        items,
      }
    })
    return { success: true, data }
  })

  app.post('/invoice/checkout', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { link } = await access(request)
    return { success: true, data: await startCheckout(link, request.id) }
  })
}
