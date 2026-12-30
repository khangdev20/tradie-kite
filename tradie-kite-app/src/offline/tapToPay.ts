import { offlineStorage } from './storage'

// Keep only a recovery flag. Card details and Stripe client secrets never go to disk.
export function tapToPayLock(profileId: string, invoiceId: string) {
  const key = `tap-to-pay:${profileId}:${invoiceId}`
  return {
    pending: () => offlineStorage.getBoolean(key) === true,
    lock: () => offlineStorage.set(key, true),
    clear: () => offlineStorage.delete(key),
  }
}
