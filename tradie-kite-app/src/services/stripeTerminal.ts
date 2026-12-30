import { Platform } from 'react-native'
import type * as Terminal from '@stripe/stripe-terminal-react-native'
import { tapToPayLock } from '../offline/tapToPay'
import api, { ApiError } from './apiService'

let nativeTerminal: typeof Terminal | undefined
try {
  nativeTerminal = require('@stripe/stripe-terminal-react-native')
} catch {
  nativeTerminal = undefined
}

export const terminalSdk = Platform.OS === 'web' ? undefined : nativeTerminal

export async function getConnectionToken(profileId: string) {
  const response = await api.post<unknown, { data: { secret: string } }>(
    '/payments/connection-token', {}, { headers: { 'X-Expected-Profile-Id': profileId } },
  )
  return response.data.secret
}

export type TapResult = 'paid' | 'pending' | 'resumable' | 'canceled'
type PaymentStatus = { invoiceId: string; status: string; tapToPay?: TapResult }

export async function readPaymentStatus(invoiceId: string, profileId: string): Promise<TapResult> {
  const response = await api.post<unknown, { data: { results: PaymentStatus[] } }>(
    '/payments/reconcile', { invoiceIds: [invoiceId] }, { headers: { 'X-Expected-Profile-Id': profileId } },
  )
  const result = response.data.results.find(row => row.invoiceId === invoiceId)
  if (result?.status === 'PAID' || result?.tapToPay === 'canceled') {
    tapToPayLock(profileId, invoiceId).clear()
    return result.status === 'PAID' ? 'paid' : 'canceled'
  }
  return result?.tapToPay === 'resumable' ? 'resumable' : 'pending'
}

/** App-open sweep of open payments. Never throws, but a failure is logged, not swallowed. */
export async function reconcileOpenPayments(): Promise<void> {
  try {
    await api.post('/payments/reconcile', {})
  } catch (error) {
    console.warn('Payment reconcile on app open failed:', error)
  }
}

export async function collectTerminalPayment(
  terminal: ReturnType<typeof Terminal.useStripeTerminal>,
  invoiceId: string,
  profileId: string,
  expectedAmountCents: number,
  onStatusChange: (status: string) => void,
): Promise<TapResult> {
  const headers = { 'X-Expected-Profile-Id': profileId }
  const ready = await terminal.initialize()
  if (ready.error) throw new Error(ready.error.message)
  const support = await terminal.supportsReadersOfType({
    deviceType: 'tapToPay', discoveryMethod: 'tapToPay', simulated: __DEV__,
  })
  if (support.error || !support.readerSupportResult) {
    throw Object.assign(new Error('Tap to Pay is unavailable on this device. Choose another payment method.'), {
      code: 'UNSUPPORTED_READER',
    })
  }
  if ((await terminal.getConnectionStatus()) === 'connected') {
    const disconnected = await terminal.disconnectReader()
    if (disconnected?.error) throw new Error(disconnected.error.message)
  }
  const cleared = await terminal.clearCachedCredentials()
  if (cleared.error) throw new Error(cleared.error.message)

  onStatusChange('Connecting to the card reader')
  const locations = await terminal.getLocations({ limit: 1 })
  if (locations.error) throw new Error(locations.error.message)
  const location = locations.locations?.[0]
  if (!location) throw new Error('Add a Terminal location to your connected account in Stripe.')
  const connected = await terminal.easyConnect({ discoveryMethod: 'tapToPay', locationId: location.id, simulated: __DEV__ })
  if (connected.error) throw new Error(connected.error.message)

  const lock = tapToPayLock(profileId, invoiceId)
  const wasPending = lock.pending()
  try {
    // A timeout on the first request can still leave a reservation on the server.
    lock.lock()
    let intent
    try {
      const { data } = await api.post<unknown, { data: { clientSecret: string | null; paymentIntentId: string } }>(
        '/payments/tap-to-pay', { invoiceId, expectedAmountCents }, { headers },
      )
      intent = data
    } catch (error) {
      if (!wasPending && error instanceof ApiError && (error.status === 403 ||
        error.code === 'INVOICE_BALANCE_CHANGED' || error.code === 'INVOICE_NOT_PAYABLE' ||
        error.code === 'STRIPE_CONNECT_NOT_READY' || error.code === 'STRIPE_CONNECT_NOT_CONFIGURED')) {
        lock.clear()
        throw error
      }
      return await readPaymentStatus(invoiceId, profileId).catch(() => 'pending' as const)
    }
    if (!intent.clientSecret || !intent.paymentIntentId) return 'pending'
    const request = { invoiceId, paymentIntentId: intent.paymentIntentId }
    try {
      const retrieved = await terminal.retrievePaymentIntent(intent.clientSecret)
      if (retrieved.error || retrieved.paymentIntent?.id !== intent.paymentIntentId) return 'pending'

      onStatusChange('Hold the card or phone near the reader')
      // Only cancellation from collect is before confirmation. The same SDK code
      // from retrieval or confirmation must never trigger a cancellation request.
      const collected = await terminal.collectPaymentMethod({ paymentIntent: retrieved.paymentIntent, skipTipping: true })
        .catch((error: unknown) => {
          if ((error as { code?: string } | null)?.code === 'CANCELED') return { error: { code: 'CANCELED' } } as const
          throw error
        })
      if (collected.error?.code === 'CANCELED') {
        onStatusChange('Checking cancellation with Stripe')
        const result = await api.post<unknown, { data: { state: TapResult } }>(
          '/payments/tap-to-pay/cancel', request, { headers },
        )
        const state = result.data.state
        if (state !== 'canceled' && state !== 'paid') return 'pending'
        lock.clear()
        return state
      }
      if (collected.error || collected.paymentIntent?.id !== intent.paymentIntentId) return 'pending'

      onStatusChange('Confirming payment')
      const confirmed = await terminal.confirmPaymentIntent({ paymentIntent: collected.paymentIntent })
      if (confirmed.error) return 'pending'
      const result = await api.post<unknown, { data: { status: string } }>('/payments/confirm', request, { headers })
      if (result.data.status !== 'PAID') return 'pending'
      lock.clear()
      return 'paid'
    } catch {
      return 'pending'
    }
  } finally {
    await terminal.disconnectReader().catch(() => undefined)
  }
}
