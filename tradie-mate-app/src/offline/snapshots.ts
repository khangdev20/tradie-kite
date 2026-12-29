import { TokenStorage } from '../services/tokenStorage'
import { useAuthStore } from '../store/auth.store'
import { offlineStorage } from './storage'

export function snapshotOwner() {
  const accountId = TokenStorage.getTradieId()
  const profile = accountId && TokenStorage.getProfileContext(accountId)?.activeProfile
  if (!profile || !profile.orgId || !profile.id) return undefined
  return `snapshot:${accountId}:${profile.orgId}:${profile.id}:`
}

// Capture ownership before starting a read. Never relabel an old HTTP response with a new business.
export function saveSnapshot(owner: string | undefined, key: string, value: unknown) {
  if (!owner || owner !== snapshotOwner()) return
  // A GET may already reflect a different business when the API signals a
  // profile change. Wait for /auth/me to confirm the new scope before caching.
  if (useAuthStore.getState?.()?.profileContextCurrent === false) return
  try {
    const data = JSON.stringify(value, (field, child) => {
      if (/token|signatureData|(?:link|url|path)$/i.test(field)) return undefined
      if (field === 'photos' && Array.isArray(child)) {
        return child.filter(entry => typeof entry === 'string' && !entry.includes('?') && !entry.includes('#'))
      }
      return child
    })
    offlineStorage.set(owner + key, data)
  } catch {
    // A failed cache refresh must not hide the successful online read.
  }
}

export function snapshot<T>(key: string): T | undefined {
  const owner = snapshotOwner()
  if (!owner) return undefined
  try {
    const stored = offlineStorage.getString(owner + key)
    if (stored) return JSON.parse(stored)
  } catch {
    return undefined
  }
}

export function localId(kind: 'job' | 'invoice') {
  return `local-${kind}-${Date.now()}-${Math.random().toString(36).slice(2)}`
}
