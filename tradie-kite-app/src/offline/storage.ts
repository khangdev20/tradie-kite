import { MMKV } from 'react-native-mmkv'

// Keep the established store and key so upgrading does not strand unsent work.
export const offlineStorage = new MMKV({ id: 'offline-sync-queue', encryptionKey: 'tradiemate-offline-key-secure' })

export function forgetSnapshots(accountId: string, keepPendingCreates = false) {
  const prefix = `snapshot:${accountId}:`
  for (const key of offlineStorage.getAllKeys?.() ?? []) {
    if (!key.startsWith(prefix)) continue
    if (keepPendingCreates && key.includes(':pending-create:')) continue
    offlineStorage.delete(key)
  }
}
