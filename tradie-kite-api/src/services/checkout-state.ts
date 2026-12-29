import type Stripe from 'stripe'
import { and, eq, inArray } from 'drizzle-orm'
import type { DbTransaction } from '../config/db'
import { paymentAttempts, paymentProviderAccounts } from '../db/schema/org-payments'

type Attempt = typeof paymentAttempts.$inferSelect
const pending = inArray(paymentAttempts.status, ['created', 'processing'])

export function matchesCheckout(session: Stripe.Checkout.Session, attempt: Attempt) {
  return session.mode === 'payment' && session.metadata?.invoice_id === attempt.invoiceId &&
    session.metadata.payment_attempt_id === attempt.id && session.amount_total === attempt.amountCents &&
    session.currency?.toUpperCase() === attempt.currency.toUpperCase() &&
    (!attempt.checkoutSessionId || session.id === attempt.checkoutSessionId)
}

export async function releaseCheckout(
  tx: Pick<DbTransaction, 'update' | 'select'>, session: Stripe.Checkout.Session, account: string,
  status: 'canceled' | 'failed',
) {
  const [row] = await tx.select({ attempt: paymentAttempts }).from(paymentAttempts)
    .innerJoin(paymentProviderAccounts, and(eq(paymentProviderAccounts.id, paymentAttempts.providerAccountId),
      eq(paymentProviderAccounts.orgId, paymentAttempts.orgId)))
    .where(and(eq(paymentProviderAccounts.externalAccountId, account),
      eq(paymentAttempts.id, session.metadata?.payment_attempt_id ?? ''),
      eq(paymentAttempts.method, 'card'), pending))
  if (!row || !matchesCheckout(session, row.attempt) || session.payment_status !== 'unpaid') return
  await tx.update(paymentAttempts).set({ status, updatedAt: new Date() })
    .where(and(eq(paymentAttempts.id, row.attempt.id), eq(paymentAttempts.orgId, row.attempt.orgId), pending))
}
