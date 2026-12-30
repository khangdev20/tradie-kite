import type Stripe from 'stripe'
import { stripe } from '../config/stripe'
import { AppError } from '../utils/errors'

// Web and app share customer and attempt keys, even with different redirects.
// Stripe may refuse a concurrent request before the winning session is visible.
export function checkoutError(err: unknown): AppError {
  if (err instanceof AppError) return err
  if (err instanceof Error && ('type' in err && err.type === 'StripeIdempotencyError' ||
      'code' in err && err.code === 'idempotency_key_in_use')) {
    return new AppError('Another checkout is pending.', 409, 'CHECKOUT_PENDING')
  }
  return new AppError('Checkout is temporarily unavailable.', 502, 'STRIPE_ERROR')
}

export class StripeService {
  static async createConnectionToken(stripeAccount: string) {
    try {
      const token = await stripe.terminal.connectionTokens.create({}, { stripeAccount })
      return token.secret
    } catch (err: any) {
      console.error('Failed to create Stripe Terminal connection token:', err)
      throw new AppError(
        err.message || 'Stripe returned an error when generating the terminal token.',
        502
      )
    }
  }

  static async createPaymentIntent(params: {
    stripeAccount: string
    invoiceId: string
    attemptId: string
    amountCents: number
    currency: string
    method: 'card' | 'card_present'
  }) {
    return stripe.paymentIntents.create({
      amount: params.amountCents,
      currency: params.currency.toLowerCase(),
      ...(params.method === 'card_present' ? { payment_method_types: ['card_present'] } : {}),
      capture_method: 'automatic',
      metadata: { invoice_id: params.invoiceId, payment_attempt_id: params.attemptId },
    }, {
      stripeAccount: params.stripeAccount,
      idempotencyKey: `invoice-payment:${params.attemptId}`,
    })
  }

  static async findOpenCheckout(customer: string) {
    let cursor: string | undefined
    do {
      const page = await stripe.checkout.sessions.list(
        { customer, status: 'open', limit: 100, starting_after: cursor },
        { timeout: 4_000, maxNetworkRetries: 0 },
      )
      const session = page.data.find(s => s.mode === 'subscription' && s.status === 'open')
      if (session) return session
      cursor = page.has_more ? page.data[page.data.length - 1].id : undefined
    } while (cursor)
    return undefined
  }

  static matchesCheckout(
    session: Stripe.Checkout.Session,
    tradieId: string,
    priceId: string,
    returns: { successUrl: string; cancelUrl: string },
  ) {
    return !!session.url && session.metadata?.tradieId === tradieId &&
      session.metadata.planCode === 'SOLO' && session.metadata.priceId === priceId &&
      session.success_url === returns.successUrl && session.cancel_url === returns.cancelUrl
  }

  static async createCheckoutSession(
    stripePriceId: string,
    stripeCustomerId: string,
    successUrl: string,
    cancelUrl: string,
    metadata: { tradieId: string; planCode: string },
    resumeId: string | null = null,
  ) {
    try {
      // A second tap or a delayed webhook must not open a second subscription.
      const sessions = await stripe.checkout.sessions.list({ customer: stripeCustomerId, limit: 1 })
      const recent = sessions.data[0]
      const open = recent?.mode === 'subscription' && recent.status === 'open' ? recent :
        recent && await this.findOpenCheckout(stripeCustomerId)

      const pending = () => new AppError('Another checkout is pending.', 409, 'CHECKOUT_PENDING')
      let cursor: string | undefined
      let incomplete: string | undefined
      do {
        const page = await stripe.subscriptions.list({
          customer: stripeCustomerId, status: 'all', limit: 100, starting_after: cursor,
        })
        for (const sub of page.data) {
          if (sub.status === 'canceled' || sub.status === 'incomplete_expired') continue
          if (sub.status !== 'incomplete') {
            throw new AppError('Manage the current subscription in billing.', 409, 'ALREADY_SUBSCRIBED')
          }
          // A declined card can create an incomplete subscription before the next attempt.
          if (incomplete || sub.metadata?.tradieId !== metadata.tradieId ||
              sub.metadata.planCode !== metadata.planCode || sub.metadata.priceId !== stripePriceId) throw pending()
          incomplete = sub.id
        }
        cursor = page.has_more ? page.data[page.data.length - 1].id : undefined
      } while (cursor)

      if (resumeId && resumeId !== incomplete) throw pending()
      if (open) {
        const subscription = typeof open.subscription === 'string' ? open.subscription : open.subscription?.id
        if ((subscription && subscription !== incomplete) ||
            !this.matchesCheckout(open, metadata.tradieId, stripePriceId, { successUrl, cancelUrl })) throw pending()
        return open.url
      }
      // Wait for cancellation/expiry to reach Core before replacing a pending subscription.
      if (incomplete) throw pending()
      // A completed or expired session starts a new attempt. Concurrent calls
      // reading the same previous session share Stripe's idempotency key.
      const previous = sessions.data[0]?.id ?? 'first'
      const session = await stripe.checkout.sessions.create({
        customer: stripeCustomerId,
        mode: 'subscription',
        metadata: { ...metadata, priceId: stripePriceId },
        subscription_data: { metadata: { ...metadata, priceId: stripePriceId } },
        line_items: [
          {
            price: stripePriceId,
            quantity: 1,
          },
        ],
        success_url: successUrl,
        cancel_url: cancelUrl,
      }, { idempotencyKey: `plan:${stripeCustomerId}:${stripePriceId}:${previous}` })

      return session.url
    } catch (err) {
      throw checkoutError(err)
    }
  }

  static async createPortalSession(stripeCustomerId: string, returnUrl: string) {
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: stripeCustomerId,
        return_url: returnUrl,
      })
      return session.url
    } catch {
      throw new AppError('Billing is temporarily unavailable.', 502, 'STRIPE_ERROR')
    }
  }
}
