import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { useNetworkState } from './useNetworkState'
import { useOfflineQueueStore } from './useOfflineQueue'
import { useAuthStore } from '../store/auth.store'
import api from '../services/apiService'
import { saveSnapshot, snapshotOwner } from '../offline/snapshots'

export function useAutoSync() {
  const { isConnected } = useNetworkState()
  const client = useQueryClient()
  const tradieId = useAuthStore((state) => state.isAuthenticated ? state.tradieId : null)
  const profileReady = useAuthStore((state) => state.profileContextCurrent && state.profileNotice !== 'writePaused')
  const profile = useAuthStore((state) => state.profileContext?.activeProfile)
  const onboarded = useAuthStore(state => state.isOnboarded)
  const syncQueue = useOfflineQueueStore((state) => state.syncQueue)
  const pending = useOfflineQueueStore(state => state.queue.filter(item =>
    item.tradieId === tradieId && item.orgId === profile?.orgId && item.profileId === profile?.id)
    .map(item => item.id).join(','))

  useEffect(() => {
    if (isConnected && tradieId) useAuthStore.getState().refreshProfileContext()
  }, [isConnected, tradieId])

  useEffect(() => {
    if (!isConnected || !tradieId || !pending) return
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') useAuthStore.getState().refreshProfileContext()
    })
    return () => listener.remove()
  }, [isConnected, tradieId, pending])

  useEffect(() => {
    if (!isConnected || !tradieId || !profileReady || !profile || !onboarded) return
    // Prepare for the first invoice on a site without coverage, even if the editor hasn't opened yet.
    const owner = snapshotOwner()
    api.get('/invoices/settings', { headers: { 'X-Expected-Profile-Id': profile.id } }).then(({ data }) => {
      if (typeof data?.gstRegistered === 'boolean' && typeof data?.hasAbn === 'boolean') {
        saveSnapshot(owner, 'invoice-settings', data)
      }
    }).catch(() => {})
  }, [isConnected, tradieId, profileReady, profile, onboarded])

  useEffect(() => {
    if (!isConnected || !tradieId || !profileReady || !profile || !pending) return
    syncQueue().then(({ syncedCount }) => {
      const context = useAuthStore.getState().profileContext
      const hasConflict = useOfflineQueueStore.getState().queue.some(row =>
        row.tradieId === tradieId && row.orgId === profile.orgId && row.profileId === profile.id && row.statusConflict)
      if ((syncedCount || hasConflict) && context?.account.id === tradieId && context.activeProfile.id === profile.id) {
        return client.invalidateQueries()
      }
    }).catch(() => {
      if (__DEV__) console.info('Offline work is waiting for the next sync.')
    })
  }, [client, isConnected, tradieId, profileReady, profile, syncQueue, pending])
}
