import type Stripe from 'stripe'
import { and, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { customerWebOrigin } from '../config/integrations'
import { paymentAttempts, paymentProviderAccounts } from '../db/schema/org-payments'
import { invoices } from '../db/schema/invoices'
import { AppError } from '../utils/errors'
import { matchesCheckout, releaseCheckout } from './checkout-state'
import { requireStripeAccount } from './payment.service'
import { invoiceDates } from './invoice-dates'

export type InvoiceLink = { orgId: string; targetId: string; hash: string }
const pending = inArray(paymentAttempts.status, ['created', 'processing'])
const unavailable = () => new AppError('Invoice link unavailable.', 404, 'INVOICE_LINK_UNAVAILABLE')
const conflict = () => new AppError('A payment is already being checked. Refresh the invoice before trying again.', 409, 'PAYMENT_IN_PROGRESS')

export const publicInvoiceOrigin = customerWebOrigin

// Lock in the same order as void and settlement. Recheck access after waiting for the document.
export async function linkedInvoice(tx: DbTransaction, link: InvoiceLink, forPayment = false) {
  const query = tx.select({ ...getTableColumns(invoices), ...invoiceDates(link.orgId) })
    .from(invoices).where(and(eq(invoices.id, link.targetId), eq(invoices.orgId, link.orgId)))
  const [invoice] = await (forPayment ? query.for('update') : query.for('share'))
  if (!invoice || !['SENT', 'OVERDUE', 'PAID'].includes(invoice.status)) throw unavailable()
  const [valid] = await tx.execute(sql`update customer_link_tokens set last_used_at = now()
    where token_hash = ${link.hash} and org_id = ${link.orgId} and purpose = 'pay'
      and invoice_id = ${link.targetId} and revoked_at is null and expires_at > clock_timestamp()
    returning expires_at`)
  if (!valid) throw unavailable()
  return invoice
}

async function reserve(link: InvoiceLink, accountId: string, requestId: string) {
  return db.transaction(async tx => {
    const invoice = await linkedInvoice(tx, link, true)
    const amountCents = invoice.totalCents - invoice.paidCents
    if (invoice.status === 'PAID' || amountCents <= 0) {
      throw new AppError('This invoice has already been settled.', 409, 'INVOICE_NOT_PAYABLE')
    }
    const [existing] = await tx.select().from(paymentAttempts).where(and(
      eq(paymentAttempts.orgId, link.orgId), eq(paymentAttempts.invoiceId, invoice.id), pending,
    ))
    if (existing) {
      if (existing.method !== 'card' || existing.providerAccountId !== accountId ||
        existing.amountCents !== amountCents || existing.currency !== invoice.currency ||
        existing.externalId || !existing.requestId.startsWith('checkout/')) throw conflict()
      if (existing.checkoutSessionId || existing.createdAt.getTime() > Date.now() - 29 * 60_000) {
        return { attempt: existing, number: invoice.invoiceNumber }
      }
      // The URL is never returned before the session ID is persisted. Invalidate
      // abandoned reservations under lock so a late response cannot publish one.
      const [closed] = await tx.update(paymentAttempts).set({ status: 'failed', updatedAt: new Date() })
        .where(and(eq(paymentAttempts.id, existing.id), pending, isNull(paymentAttempts.externalId),
          isNull(paymentAttempts.checkoutSessionId))).returning({ id: paymentAttempts.id })
      if (!closed) throw conflict()
    }
    const [attempt] = await tx.insert(paymentAttempts).values({
      orgId: link.orgId, invoiceId: invoice.id, providerAccountId: accountId,
      amountCents, currency: invoice.currency, provider: 'stripe', method: 'card', requestId: `checkout/${requestId}`,
    }).returning()
    return { attempt, number: invoice.invoiceNumber }
  })
}

export async function startCheckout(link: InvoiceLink, requestId: string) {
  const account = await requireStripeAccount(link.orgId, 'card_payments')
  const origin = publicInvoiceOrigin()
  const { attempt, number } = await reserve(link, account.id, requestId)
  const stripeAccount = account.externalAccountId
  const metadata = { invoice_id: attempt.invoiceId, payment_attempt_id: attempt.id }
  const expiresAt = Math.floor(attempt.createdAt.getTime() / 1000) + 60 * 60
  // Retry with the original parameters even if a client timed out before we stored the session ID.
  if (!attempt.checkoutSessionId && expiresAt < Date.now() / 1000 + 1800) throw conflict()
  let session: Stripe.Checkout.Session
  try {
    session = attempt.checkoutSessionId
      ? await stripe.checkout.sessions.retrieve(attempt.checkoutSessionId, {}, { stripeAccount })
      : await stripe.checkout.sessions.create({
        mode: 'payment', metadata, expires_at: expiresAt,
        payment_intent_data: { metadata },
        line_items: [{ quantity: 1, price_data: {
          currency: attempt.currency.toLowerCase(), unit_amount: attempt.amountCents,
          product_data: { name: `Invoice ${number}` },
        } }],
        success_url: `${origin}/invoice/return`,
        cancel_url: `${origin}/invoice/return?cancelled=1`,
      }, { stripeAccount, idempotencyKey: `invoice-checkout-${attempt.id}` })
  } catch {
    throw new AppError('Unable to open Stripe. Please try again.', 502, 'CHECKOUT_UNAVAILABLE')
  }
  if (!matchesCheckout(session, attempt)) throw conflict()
  if (session.status === 'expired') {
    await releaseCheckout(db, session, stripeAccount, 'canceled')
    throw new AppError('This payment session expired. Please try again.', 409, 'CHECKOUT_EXPIRED')
  }
  if (session.status !== 'open' || !session.url || session.payment_status !== 'unpaid') throw conflict()
  const [linked] = await db.update(paymentAttempts).set({
    checkoutSessionId: session.id, status: 'processing', updatedAt: new Date(),
  }).where(and(eq(paymentAttempts.id, attempt.id), eq(paymentAttempts.orgId, link.orgId),
    pending, isNull(paymentAttempts.externalId))).returning({ id: paymentAttempts.id })
  if (!linked) throw conflict()
  return { url: session.url }
}

// Only the issuing business may close an abandoned hosted checkout to switch
// methods. Never release the reservation on a redirect, timeout or client claim.
export async function closeInvoiceCheckout(orgId: string, invoiceId: string) {
  const [invoice] = await db.select({ status: invoices.status }).from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)))
  if (!invoice) throw unavailable()
  if (!['SENT', 'OVERDUE'].includes(invoice.status)) throw conflict()
  const [row] = await db.select({ attempt: paymentAttempts, account: paymentProviderAccounts.externalAccountId })
    .from(paymentAttempts).innerJoin(paymentProviderAccounts, and(
      eq(paymentProviderAccounts.orgId, orgId), eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
    )).where(and(eq(paymentAttempts.orgId, orgId), eq(paymentAttempts.invoiceId, invoiceId), pending))
  if (!row) return
  const { attempt, account: stripeAccount } = row
  if (attempt.method !== 'card' || !attempt.requestId.startsWith('checkout/') || attempt.externalId) throw conflict()
  if (!attempt.checkoutSessionId) {
    // Publication and cancellation compete on the same reservation.
    const [closed] = await db.update(paymentAttempts).set({ status: 'canceled', updatedAt: new Date() })
      .where(and(eq(paymentAttempts.id, attempt.id), pending, isNull(paymentAttempts.checkoutSessionId),
        isNull(paymentAttempts.externalId))).returning({ id: paymentAttempts.id })
    if (!closed) throw conflict()
    return
  }
  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.retrieve(attempt.checkoutSessionId, {}, { stripeAccount })
    if (matchesCheckout(session, attempt) && session.status === 'open' && session.payment_status === 'unpaid') {
      session = await stripe.checkout.sessions.expire(attempt.checkoutSessionId, {}, { stripeAccount })
    }
  } catch {
    throw conflict()
  }
  if (!matchesCheckout(session, attempt) || session.status !== 'expired' || session.payment_status !== 'unpaid') throw conflict()
  await releaseCheckout(db, session, stripeAccount, 'canceled')
}
