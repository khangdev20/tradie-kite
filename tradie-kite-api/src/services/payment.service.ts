import { planReview } from './review-requests'
import type Stripe from 'stripe'
import { z } from 'zod'
import { expectedAmountSchema } from '@tradiemate/contracts'
import { and, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { stripe } from '../config/stripe'
import { matchesCheckout, releaseCheckout } from './checkout-state'
import { invoices } from '../db/schema/invoices'
import { quotes } from '../db/schema/quotes'
import { jobs } from '../db/schema/jobs'
import { paymentEvents } from '../db/schema/financials'
import { paymentAttempts, paymentLedger, paymentProviderAccounts } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { uuidV7 } from '../utils/uuid-v7'
import { NotificationService } from './notification.service'
import { StripeService } from './stripe.service'
import { PartnerWebhookService } from './partner-webhook.service'
import { formatAUD } from '../utils/currency'
import { invoiceInOrg, lockInvoice, openAttempt, openStatuses, setJobBilled } from './invoice-lifecycle.service'

export type PaymentEventSource = 'client' | 'webhook' | 'reconciliation' | 'offline_sync'
type ManualMethod = 'CASH' | 'BANK_TRANSFER'
type CardMethod = 'STRIPE_TAP_TO_PAY' | 'STRIPE_CARD'
type Invoice = typeof invoices.$inferSelect
type Attempt = typeof paymentAttempts.$inferSelect
type SettlementActor = { orgId: string; profileId?: string; requestId: string }
type PaymentScope = { invoiceId: string; orgId: string }
type Settlement = { invoice: Invoice; alreadyPaid: boolean; receivedCents?: number }
type StripeEvidence = { intent: Stripe.PaymentIntent; stripeAccount: string | null | undefined }
type TapState = 'canceled' | 'paid' | 'pending' | 'resumable'
type TapResult = { state: TapState; status: Invoice['status'] }

const receiptTime = z.string().datetime({ offset: true })
const CASH_REVIEW_MS = 30 * 86_400_000

function offlineCashTime(value: unknown, confirmed = false) {
  if (value === undefined) return undefined // Older clients sent no timestamp.
  const parsed = receiptTime.safeParse(value)
  const received = parsed.success ? Date.parse(parsed.data) : NaN
  const age = Date.now() - received
  if (!Number.isFinite(age) || age < 0 || (!confirmed && age > CASH_REVIEW_MS)) {
    throw new AppError('Check when you received the cash.', 422, 'CASH_TIME_REVIEW')
  }
  return new Date(received)
}

export function parseExpectedAmount(value: unknown) {
  const result = expectedAmountSchema.safeParse(value)
  if (!result.success) throw new AppError('Invalid expected payment amount.', 422, 'VALIDATION_ERROR')
  return result.data
}

// Always charge the locked balance. The amount shown by the app is only a precondition.
function checkedBalance(invoice: Invoice, expectedAmountCents?: number) {
  const balance = invoice.totalCents - invoice.paidCents
  if (invoice.status === 'PAID' || invoice.status === 'VOID' || balance <= 0) {
    throw new AppError('This invoice is no longer payable.', 409, 'INVOICE_NOT_PAYABLE')
  }
  if (expectedAmountCents !== undefined && expectedAmountCents !== balance) {
    throw new AppError('The balance has changed. Check the invoice before collecting payment.', 409, 'INVOICE_BALANCE_CHANGED')
  }
  return balance
}

export function requireManualMethod(value: unknown): ManualMethod {
  if (value !== 'CASH' && value !== 'BANK_TRANSFER') {
    throw new AppError('Choose cash or bank transfer. Card payments require Stripe confirmation.', 422, 'MANUAL_PAYMENT_REQUIRED')
  }
  return value
}

export async function findStripeAccount(orgId: string) {
  const [account] = await db.select().from(paymentProviderAccounts).where(and(
    eq(paymentProviderAccounts.orgId, orgId),
    eq(paymentProviderAccounts.provider, 'stripe'),
    eq(paymentProviderAccounts.isDefault, true),
  )).limit(1)
  return account
}

export async function requireStripeAccount(orgId: string, capability: 'card_payments' | 'transfers') {
  const account = await findStripeAccount(orgId)
  if (!account) throw new AppError('Connect a Stripe account for this organisation.', 409, 'STRIPE_CONNECT_NOT_CONFIGURED')
  if (account.status !== 'active' || !account.capabilities.includes(capability)) {
    throw new AppError('Complete Stripe setup for this organisation.', 409, 'STRIPE_CONNECT_NOT_READY')
  }
  return account
}

function rejectStripePayment(reason: string, intentId: string, invoiceId?: string): never {
  console.warn('Stripe payment verification refused', { reason, intentId, invoiceId })
  throw new AppError('Stripe payment could not be verified for this invoice.', 422, 'PAYMENT_MISMATCH')
}

function verifyReservation(intent: Stripe.PaymentIntent, attempt: Attempt) {
  if ((attempt.externalId && intent.id !== attempt.externalId) ||
    intent.metadata.invoice_id !== attempt.invoiceId || intent.metadata.payment_attempt_id !== attempt.id ||
    intent.amount !== attempt.amountCents || intent.currency.toUpperCase() !== attempt.currency.toUpperCase() ||
    intent.transfer_data != null || intent.application_fee_amount ||
    (attempt.method === 'card_present' && (intent.capture_method !== 'automatic' ||
      !intent.payment_method_types?.includes('card_present') ||
      (intent.status === 'canceled' && (intent.amount_received !== 0 || intent.amount_capturable !== 0))))) {
    rejectStripePayment('intent reservation does not match', intent.id, attempt.invoiceId)
  }
}

function canCollect(intent: Stripe.PaymentIntent) {
  return intent.status === 'requires_payment_method' && intent.amount_received === 0 && intent.amount_capturable === 0
}

// Stripe may prune the idempotency key after 24 hours. Leave room for a slow request.
function canRetryCreation(createdAt: Date) {
  return Date.now() - createdAt.getTime() < 23 * 60 * 60_000
}

export class PaymentService {
  static async startStripePayment(params: PaymentScope & {
    requestId: string
    method: 'card' | 'card_present'
    expectedAmountCents?: number
  }) {
    const account = await requireStripeAccount(params.orgId, 'card_payments')
    const attempt = await db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      // Older mobile clients displayed only the original total. Panel card payments have their own flow.
      const expected = params.method === 'card_present' ? params.expectedAmountCents ?? invoice.totalCents : undefined
      const amountCents = checkedBalance(invoice, expected)
      const [existing] = await tx.select().from(paymentAttempts).where(openAttempt(params)).limit(1)
      if (existing) {
        checkedBalance(invoice, existing.amountCents)
        if (existing.checkoutSessionId || existing.requestId.startsWith('checkout/')) {
          throw new AppError('Resolve the open checkout first.', 409, 'PAYMENT_IN_PROGRESS')
        }
        return existing
      }
      const [created] = await tx.insert(paymentAttempts).values({
        orgId: params.orgId,
        invoiceId: invoice.id,
        providerAccountId: account.id,
        provider: 'stripe',
        method: params.method,
        amountCents,
        currency: invoice.currency,
        requestId: params.requestId,
      }).returning()
      return created
    })

    if (attempt.providerAccountId !== account.id || attempt.method !== params.method) {
      throw new AppError('Resolve the current payment attempt before starting another.', 409, 'PAYMENT_IN_PROGRESS')
    }

    // After Stripe's idempotency window a create call could create a second intent.
    if (!attempt.externalId && !canRetryCreation(attempt.createdAt)) {
      throw new AppError('This payment needs reconciliation before it can be retried.', 409, 'PAYMENT_IN_PROGRESS')
    }

    const stripeAccount = account.externalAccountId
    const intent = attempt.externalId
      ? await stripe.paymentIntents.retrieve(attempt.externalId, {}, { stripeAccount })
      : await StripeService.createPaymentIntent({
        stripeAccount,
        invoiceId: params.invoiceId,
        attemptId: attempt.id,
        amountCents: attempt.amountCents,
        currency: attempt.currency,
        method: params.method,
      })

    verifyReservation(intent, attempt)

    await db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      const [linked] = await tx.update(paymentAttempts)
        .set({ externalId: intent.id, status: intent.status === 'canceled' ? 'canceled' : 'processing', updatedAt: new Date() })
        .where(and(eq(paymentAttempts.id, attempt.id), inArray(paymentAttempts.status, openStatuses), isNull(paymentAttempts.externalId)))
        .returning({ id: paymentAttempts.id })

      if (linked && invoice.status !== 'PAID') {
        await tx.insert(paymentEvents).values({
          orgId: params.orgId,
          invoiceId: invoice.id,
          tradieId: invoice.tradieId,
          eventType: 'payment_intent_created',
          source: 'client',
          stripePaymentIntentId: intent.id,
        })
      } else if (intent.status === 'canceled') {
        await tx.update(paymentAttempts).set({ status: 'canceled', updatedAt: new Date() })
          .where(and(eq(paymentAttempts.id, attempt.id), inArray(paymentAttempts.status, openStatuses)))
      } else if (!linked) {
        // The reader or a webhook may have finished this attempt during the Stripe call.
        const [active] = await tx.select({ id: paymentAttempts.id }).from(paymentAttempts)
          .where(and(openAttempt(params), eq(paymentAttempts.id, attempt.id), eq(paymentAttempts.externalId, intent.id)))
        if (!active) throw new AppError('Check payment status before trying again.', 409, 'PAYMENT_CONFIRMATION_REQUIRED')
      }
    })

    if (intent.status === 'canceled') {
      throw new AppError('The previous attempt was cancelled. Start payment again.', 409, 'PAYMENT_CANCELLED')
    }
    if (intent.status === 'succeeded' || intent.status === 'processing' ||
      (attempt.method === 'card_present' && !canCollect(intent))) {
      if (intent.status === 'succeeded') {
        await this.verifyAndSettleStripePayment({
          ...params, evidence: { intent, stripeAccount }, source: 'reconciliation',
        })
      }
      throw new AppError('Check the current payment status before trying again.', 409, 'PAYMENT_CONFIRMATION_REQUIRED')
    }

    return { clientSecret: intent.client_secret, paymentIntentId: intent.id }
  }

  static async cancelTapToPay(params: PaymentScope & SettlementActor & { paymentIntentId: string }) {
    const [row] = await db.select({
      attempt: paymentAttempts, account: paymentProviderAccounts.externalAccountId, status: invoices.status,
    }).from(paymentAttempts)
      .innerJoin(invoices, and(eq(invoices.orgId, paymentAttempts.orgId), eq(invoices.id, paymentAttempts.invoiceId)))
      .innerJoin(paymentProviderAccounts, and(eq(paymentProviderAccounts.orgId, params.orgId),
        eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId), eq(paymentProviderAccounts.provider, 'stripe')))
      .where(and(eq(paymentAttempts.orgId, params.orgId), eq(paymentAttempts.invoiceId, params.invoiceId),
        eq(paymentAttempts.externalId, params.paymentIntentId), eq(paymentAttempts.method, 'card_present'),
        eq(paymentAttempts.provider, 'stripe'), isNull(paymentAttempts.checkoutSessionId))).limit(1)
    if (!row) rejectStripePayment('terminal attempt not found', params.paymentIntentId, params.invoiceId)
    return this.resolveTapToPay(params, row.attempt, row.account, row.status, true)
  }

  private static async resolveTapToPay(
    scope: PaymentScope & SettlementActor, attempt: Attempt, stripeAccount: string,
    status: Invoice['status'], cancelRequested: boolean,
  ): Promise<TapResult> {
    const pending = { state: 'pending', status } as const
    const paymentIntentId = attempt.externalId
    if (!paymentIntentId || attempt.checkoutSessionId || attempt.method !== 'card_present') return pending
    if (status === 'PAID') return { state: 'paid', status }
    if (attempt.status !== 'canceled') {
      if (!openStatuses.includes(attempt.status)) return pending
      const retrieve = () => stripe.paymentIntents.retrieve(paymentIntentId, {}, { stripeAccount })
      let intent = await retrieve()
      verifyReservation(intent, attempt)
      if (canCollect(intent)) {
        if (!cancelRequested) return { state: 'resumable', status }
        // Never hold an invoice lock over a network call. A concurrent confirmation can win.
        try {
          intent = await stripe.paymentIntents.cancel(intent.id, { cancellation_reason: 'abandoned' },
            { stripeAccount, idempotencyKey: `tap-cancel:${attempt.id}` })
        } catch {
          intent = await retrieve()
        }
        verifyReservation(intent, attempt)
      }
      if (intent.status === 'succeeded') {
        const result = await this.verifyAndSettleStripePayment({
          ...scope, evidence: { intent, stripeAccount }, source: 'reconciliation',
        })
        return { state: 'paid', status: result.invoice.status }
      }
      if (intent.status !== 'canceled') return pending
    }

    return db.transaction(async (tx): Promise<TapResult> => {
      const invoice = await lockInvoice(tx, scope)
      if (invoice.status === 'PAID') return { state: 'paid', status: invoice.status }
      await tx.update(paymentAttempts).set({ status: 'canceled', updatedAt: new Date() })
        .where(and(openAttempt(scope), eq(paymentAttempts.id, attempt.id), eq(paymentAttempts.externalId, paymentIntentId)))
      // A delayed duplicate must never unlock a newer attempt, including Checkout.
      const [open] = await tx.select({ id: paymentAttempts.id }).from(paymentAttempts).where(openAttempt(scope))
      return { state: open || invoice.status === 'VOID' ? 'pending' : 'canceled', status: invoice.status }
    })
  }

  static async markInvoicePaid(params: PaymentScope & SettlementActor & {
    method: ManualMethod
    source: 'client' | 'offline_sync'
    expectedAmountCents?: number
    timestamp?: unknown
    timestampConfirmed?: boolean
  }): Promise<Settlement> {
    const method = requireManualMethod(params.method)
    return db.transaction(async (tx) => {
      const invoice = await lockInvoice(tx, params)
      if (invoice.status === 'PAID') {
        if (invoice.paymentMethod !== method) {
          throw new AppError('Invoice was settled using another payment method.', 409, 'PAYMENT_ALREADY_SETTLED')
        }
        return { invoice, alreadyPaid: true }
      }
      checkedBalance(invoice, params.expectedAmountCents ?? invoice.totalCents)
      const [pendingCard] = await tx.select({ id: paymentAttempts.id }).from(paymentAttempts)
        .where(openAttempt(params)).limit(1)
      if (pendingCard) throw new AppError('Resolve the card payment before recording a manual payment.', 409, 'PAYMENT_IN_PROGRESS')
      // A draft can predate cancellation. Keep the job locked until this manual payment commits.
      if (invoice.jobId) {
        const [job] = await tx.select({ status: jobs.status }).from(jobs)
          .where(and(eq(jobs.orgId, params.orgId), eq(jobs.id, invoice.jobId))).for('update')
        if (!job || job.status === 'CANCELLED') {
          throw new AppError('This job is no longer payable.', 409, 'INVOICE_NOT_PAYABLE')
        }
      }
      return this.settle(tx, invoice, {
        ...params, method,
        receivedAt: method === 'CASH' && params.source === 'offline_sync'
          ? offlineCashTime(params.timestamp, params.timestampConfirmed) : undefined,
        externalId: `invoice:${invoice.id}`,
      })
    })
  }

  static async confirmStripePayment(params: PaymentScope & SettlementActor & {
    paymentIntentId: string
    source: 'client' | 'reconciliation'
  }) {
    const [attempt] = await db.select({ account: paymentProviderAccounts.externalAccountId })
      .from(paymentAttempts)
      .innerJoin(paymentProviderAccounts, and(
        eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
        eq(paymentProviderAccounts.orgId, paymentAttempts.orgId),
      ))
      .where(and(eq(paymentAttempts.orgId, params.orgId), eq(paymentAttempts.invoiceId, params.invoiceId),
        eq(paymentAttempts.externalId, params.paymentIntentId), eq(paymentAttempts.provider, 'stripe')))
      .limit(1)
    if (!attempt) rejectStripePayment('attempt not found for organisation', params.paymentIntentId, params.invoiceId)

    const intent = await stripe.paymentIntents.retrieve(params.paymentIntentId, {}, { stripeAccount: attempt.account })
    return this.verifyAndSettleStripePayment({ ...params, evidence: { intent, stripeAccount: attempt.account } })
  }

  static async verifyAndSettleStripePayment(params: SettlementActor & {
    invoiceId: string
    evidence: StripeEvidence
    source: PaymentEventSource
  }, tx?: DbTransaction): Promise<Settlement> {
    const { intent, stripeAccount } = params.evidence
    if (intent.status !== 'succeeded') {
      throw new AppError('Stripe has not confirmed this payment.', 422, 'PAYMENT_NOT_COMPLETE')
    }
    if (intent.metadata.invoice_id !== params.invoiceId || !stripeAccount || intent.transfer_data != null || intent.application_fee_amount) {
      rejectStripePayment('invoice metadata or account context mismatch', intent.id, params.invoiceId)
    }

    const settle = async (executor: DbTransaction) => {
      const invoice = await lockInvoice(executor, params).catch((error: unknown) => {
        if (params.source === 'webhook' && error instanceof AppError && error.code === 'INVOICE_NOT_FOUND') {
          rejectStripePayment('invoice does not belong to the connected account', intent.id, params.invoiceId)
        }
        throw error
      })
      const attemptId = intent.metadata.payment_attempt_id
      const reservation = (attemptId && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(attemptId))
        ? and(eq(paymentAttempts.id, attemptId), isNull(paymentAttempts.externalId))
        : undefined
      const [row] = await executor
        .select({ attempt: paymentAttempts, account: paymentProviderAccounts.externalAccountId })
        .from(paymentAttempts)
        .innerJoin(paymentProviderAccounts, and(
          eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
          eq(paymentProviderAccounts.orgId, paymentAttempts.orgId),
        ))
        .where(and(eq(paymentAttempts.invoiceId, invoice.id), eq(paymentAttempts.orgId, params.orgId),
          eq(paymentAttempts.provider, 'stripe'), or(eq(paymentAttempts.externalId, intent.id), reservation)))
        .limit(1)

      if (!row || row.account !== stripeAccount || (attemptId && row.attempt.id !== attemptId)) {
        rejectStripePayment('connected account or attempt mismatch', intent.id, invoice.id)
      }
      if (intent.currency.toUpperCase() !== invoice.currency.toUpperCase() ||
        intent.currency.toUpperCase() !== row.attempt.currency.toUpperCase() ||
        intent.amount_received !== row.attempt.amountCents) {
        rejectStripePayment('amount or currency mismatch', intent.id, invoice.id)
      }

      const deposit = row.attempt.requestId.startsWith('checkout/deposit/')
      if (deposit) {
        const [agreement] = await executor.select({ amount: quotes.depositCents }).from(quotes).where(and(
          eq(quotes.orgId, invoice.orgId), eq(quotes.invoiceId, invoice.id), eq(quotes.status, 'accepted'),
        ))
        if (!agreement || agreement.amount !== intent.amount_received || !row.attempt.checkoutSessionId) {
          rejectStripePayment('deposit agreement mismatch', intent.id, invoice.id)
        }
      }
      // The final payment may already have replaced the invoice's last intent.
      // Replay recognition belongs to this particular verified attempt.
      if (row.attempt.status === 'succeeded' && row.attempt.externalId === intent.id &&
          (deposit || (invoice.status === 'PAID' && invoice.stripePaymentIntentId === intent.id))) {
        return { invoice, alreadyPaid: true }
      }
      if (invoice.status === 'PAID' || invoice.status === 'VOID' ||
        !openStatuses.includes(row.attempt.status) || (deposit
          ? invoice.paidCents !== 0 || intent.amount_received > invoice.totalCents || row.attempt.method !== 'card'
          : intent.amount_received !== invoice.totalCents - invoice.paidCents)) {
        rejectStripePayment('invoice already settled, cancelled, or amount due changed', intent.id, invoice.id)
      }

      return this.settle(executor, invoice, {
        ...params,
        method: row.attempt.method === 'card_present' ? 'STRIPE_TAP_TO_PAY' : 'STRIPE_CARD',
        attempt: row.attempt,
        externalId: intent.id,
      })
    }

    if (tx) return settle(tx)
    const result = await db.transaction(settle)
    await this.notifyCardSettlement(result)
    return result
  }

  private static async settle(tx: DbTransaction, invoice: Invoice, params: SettlementActor & {
    method: ManualMethod | CardMethod
    receivedAt?: Date
    attempt?: Attempt
    externalId: string
    source: PaymentEventSource
  }): Promise<Settlement> {
    const amountCents = params.attempt?.amountCents ?? invoice.totalCents - invoice.paidCents
    const paidCents = invoice.paidCents + amountCents
    const complete = paidCents === invoice.totalCents
    const gstAt = (paid: number) => Math.min(invoice.gstCents, Math.round(paid / 11))
    if (invoice.status === 'VOID' || amountCents < 0) {
      throw new AppError('This invoice is no longer payable.', 409, 'INVOICE_NOT_PAYABLE')
    }

    const provider = params.attempt ? 'stripe' : 'manual'
    await tx.insert(paymentLedger).values({
      id: uuidV7(),
      orgId: params.orgId,
      invoiceId: invoice.id,
      kind: params.attempt ? 'charge' : params.method === 'CASH' ? 'cash' : 'bank_transfer',
      amountCents,
      gstCents: gstAt(paidCents) - gstAt(invoice.paidCents),
      currency: invoice.currency,
      provider,
      externalId: params.externalId,
      attemptId: params.attempt?.id,
      recordedByProfileId: params.profileId,
      requestId: params.requestId,
    })

    if (params.attempt) {
      await tx.update(paymentAttempts)
        .set({ status: 'succeeded', externalId: params.externalId, updatedAt: new Date() })
        .where(eq(paymentAttempts.id, params.attempt.id))
    }

    const now = new Date()
    const invitation = complete ? await planReview(tx, invoice, now) : {}
    const intentId = params.attempt ? params.externalId : null
    const [updated] = await tx.update(invoices).set({
      ...(complete && { status: 'PAID' as const, paidAt: params.receivedAt ?? now }),
      ...invitation,
      paidCents,
      paymentMethod: params.method,
      stripePaymentIntentId: intentId,
      lockedAt: now,
      updatedAt: now,
    }).where(invoiceInOrg({ invoiceId: invoice.id, orgId: params.orgId })).returning()
    if (complete) await setJobBilled(tx, invoice, true)

    await tx.insert(paymentEvents).values({
      orgId: params.orgId,
      invoiceId: invoice.id,
      tradieId: invoice.tradieId,
      source: params.source,
      eventType: params.attempt
        ? params.source === 'webhook' ? 'webhook_succeeded' : params.source === 'reconciliation' ? 'reconciliation' : 'client_confirmed'
        : params.method === 'CASH' ? 'offline_cash_recorded' : 'manual_payment_recorded',
      stripePaymentIntentId: intentId,
    })
    if (!complete) return { invoice: updated, alreadyPaid: false, receivedCents: amountCents }
    try {
      await PartnerWebhookService.enqueue(tx, {
        orgId: params.orgId,
        type: 'invoice.paid',
        data: {
          invoiceId: invoice.id,
          totalCents: invoice.totalCents,
          method: params.method,
        },
        eventId: invoice.id,
      })
    } catch {
      // Partner webhooks are best-effort; settlement must not roll back on delivery fan-out.
    }
    return { invoice: updated, alreadyPaid: false, receivedCents: amountCents }
  }

  static async reconcile(orgId: string, requestId: string, invoiceIds?: string[]) {
    const pending = await db.select({
      reservation: paymentAttempts,
      account: paymentProviderAccounts.externalAccountId,
      status: invoices.status,
    }).from(paymentAttempts)
      .innerJoin(invoices, and(eq(invoices.orgId, paymentAttempts.orgId), eq(invoices.id, paymentAttempts.invoiceId)))
      .innerJoin(paymentProviderAccounts, and(eq(paymentProviderAccounts.orgId, paymentAttempts.orgId),
        eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId)))
      .where(and(eq(paymentAttempts.orgId, orgId), inArray(paymentAttempts.status, openStatuses),
        or(isNotNull(paymentAttempts.externalId), isNotNull(paymentAttempts.checkoutSessionId)),
        invoiceIds?.length ? inArray(paymentAttempts.invoiceId, invoiceIds) : undefined))
      .orderBy(paymentAttempts.updatedAt)
      .limit(50)

    const results: Array<{ invoiceId: string; status: Invoice['status']; reconciled: boolean; tapToPay?: TapState }> = []
    for (const { reservation: attempt, status, account } of pending) {
      try {
        const scope = { orgId, invoiceId: attempt.invoiceId, requestId, source: 'reconciliation' as const }
        if (attempt.method === 'card_present') {
          const tap = await this.resolveTapToPay(scope, attempt, account, status, false)
          if (tap.state === 'pending' || tap.state === 'resumable') {
            await db.update(paymentAttempts).set({ updatedAt: new Date() })
              .where(and(openAttempt(scope), eq(paymentAttempts.id, attempt.id)))
          }
          results.push({ invoiceId: attempt.invoiceId, status: tap.status, tapToPay: tap.state,
            reconciled: tap.state === 'paid' || tap.state === 'canceled' })
          continue
        }
        let result: Settlement
        if (attempt.checkoutSessionId) {
          const session = await stripe.checkout.sessions.retrieve(attempt.checkoutSessionId,
            { expand: ['payment_intent'] }, { stripeAccount: account })
          if (!matchesCheckout(session, attempt)) throw new Error('Mismatched checkout')
          if (session.status === 'expired') await releaseCheckout(db, session, account, 'canceled')
          const intent = session.payment_intent
          if (session.status !== 'complete' || session.payment_status !== 'paid' || !intent ||
            typeof intent === 'string' || intent.metadata.payment_attempt_id !== attempt.id) {
            throw new Error('Unsettled checkout')
          }
          result = await this.verifyAndSettleStripePayment({ ...scope, evidence: { intent, stripeAccount: account } })
        } else {
          result = await this.confirmStripePayment({ ...scope, paymentIntentId: attempt.externalId! })
        }
        const { invoice } = result
        results.push({ invoiceId: invoice.id, status: invoice.status, reconciled: true })
      } catch {
        // Rotate unresolved attempts so a backlog cannot starve more recent payments.
        await db.update(paymentAttempts).set({ updatedAt: new Date() })
          .where(and(eq(paymentAttempts.orgId, orgId), eq(paymentAttempts.id, attempt.id),
            inArray(paymentAttempts.status, openStatuses)))
        results.push({ invoiceId: attempt.invoiceId, status, reconciled: false })
      }
    }
    const remainingIds = invoiceIds?.filter((id) => !results.some((result) => result.invoiceId === id))
    if (remainingIds?.length) {
      // A cancellation webhook may have closed the attempt before the user checked it.
      // Include unlinked reservations in the open check, even after a lost create response.
      const remaining = await db.selectDistinctOn([invoices.id], {
        invoiceId: invoices.id, status: invoices.status, method: paymentAttempts.method, attemptStatus: paymentAttempts.status,
        createdAt: paymentAttempts.createdAt, externalId: paymentAttempts.externalId,
      })
        .from(invoices).leftJoin(paymentAttempts, and(eq(paymentAttempts.orgId, orgId),
          eq(paymentAttempts.invoiceId, invoices.id)))
        .where(and(eq(invoices.orgId, orgId), inArray(invoices.id, remainingIds)))
        .orderBy(invoices.id, desc(inArray(paymentAttempts.status, openStatuses)), desc(paymentAttempts.createdAt))
      for (const { invoiceId, status, method, attemptStatus, createdAt, externalId } of remaining) {
        let tapToPay: TapState | undefined
        if (status !== 'VOID' && status !== 'PAID') {
          if (method === 'card_present' && attemptStatus === 'canceled') tapToPay = 'canceled'
          // The phone may have lost the first request before either Core or Stripe responded.
          // Only an explicit retry can create or recover it. Checking never creates an intent.
          if (!attemptStatus || (method === 'card_present' && openStatuses.includes(attemptStatus) &&
            !externalId && createdAt && canRetryCreation(createdAt))) tapToPay = 'resumable'
        }
        results.push({ invoiceId, status, reconciled: status === 'PAID', tapToPay })
      }
    }
    return results
  }

  static async notifyCardSettlement({ invoice, alreadyPaid, receivedCents }: Settlement) {
    if (alreadyPaid) return
    await NotificationService.notifyTradie(invoice.tradieId, {
      type: 'PAYMENT_RECEIVED',
      title: 'Payment received',
      body: `${formatAUD(receivedCents ?? invoice.totalCents)} paid for ${invoice.invoiceNumber}`,
      data: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
    })
  }
}
