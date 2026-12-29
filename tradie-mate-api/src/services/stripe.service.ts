import { stripe } from '../config/stripe'
import { AppError } from '../utils/errors'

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

  static async createCheckoutSession(
    stripePriceId: string,
    stripeCustomerId: string,
    successUrl: string,
    cancelUrl: string,
    metadata: { tradieId: string; planCode: string }
  ) {
    try {
      // A second tap or a delayed webhook must not open a second subscription.
      const sessions = await stripe.checkout.sessions.list({ customer: stripeCustomerId, limit: 1 })
      let cursor: string | undefined
      do {
        const page = await stripe.subscriptions.list({
          customer: stripeCustomerId, status: 'all', limit: 100, starting_after: cursor,
        })
        if (page.data.some(sub => sub.status !== 'canceled' && sub.status !== 'incomplete_expired')) {
          throw new AppError('Manage the current subscription in billing.', 409, 'ALREADY_SUBSCRIBED')
        }
        cursor = page.has_more ? page.data[page.data.length - 1].id : undefined
      } while (cursor)
      // A more recent expired session can hide an earlier, still payable one.
      const recent = sessions.data[0]
      const open = recent?.mode === 'subscription' && recent.status === 'open' ? recent :
        recent && (await stripe.checkout.sessions.list({ customer: stripeCustomerId, status: 'open', limit: 100 }))
          .data.find(s => s.mode === 'subscription')
      if (open) {
        if (open.url && open.metadata?.tradieId === metadata.tradieId && open.metadata?.priceId === stripePriceId &&
            open.success_url === successUrl && open.cancel_url === cancelUrl) return open.url
        throw new AppError('A different checkout is already open.', 409, 'CHECKOUT_PENDING')
      }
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
      if (err instanceof AppError) throw err
      throw new AppError('Checkout is temporarily unavailable.', 502, 'STRIPE_ERROR')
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
