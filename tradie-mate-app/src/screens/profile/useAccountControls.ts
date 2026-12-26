import { useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueueStore } from '../../hooks/useOfflineQueue'
import api, { type ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'

type Action = 'delete' | 'logout-all'

export function useAccountControls(accountId: string | null, pendingCount: number, sync: () => Promise<{ success: boolean }>) {
  const { isConnected } = useNetworkState()
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const cancel = { text: 'Cancel', style: 'cancel' as const }

  function ready() {
    if (running.current || !accountId || useAuthStore.getState().tradieId !== accountId) return false
    if (!isConnected) {
      Alert.alert('Connection required', 'Reconnect and try again. No request has been queued.')
      return false
    }
    const pending = useOfflineQueueStore?.getState().queue.filter(item => item.tradieId === accountId).length ?? pendingCount
    if (!pending) return true
    Alert.alert('Sync before continuing', `You have ${pending} unsynced change(s) on this device. Sync, then try again.`, [
      cancel,
      { text: 'Sync now', onPress: async () => {
        if (useAuthStore.getState().tradieId !== accountId) return
        const result = await sync().catch(() => ({ success: false }))
        if (!result.success) Alert.alert('Sync failed', 'Keep your changes on this device and try again later.')
      } },
    ])
    return false
  }

  async function run(action: Action) {
    if (!accountId || !ready()) return
    running.current = true
    setBusy(true)
    const deleting = action === 'delete'
    try {
      const response = deleting
        ? await api.delete('/account', { data: { accountId, confirm: 'DELETE' } })
        : await api.post('/auth/logout-all', { accountId })
      if (response.data?.status !== (deleting ? 'cleanup_pending' : 'signed_out')) throw new Error()
      if (useAuthStore.getState().tradieId !== accountId) return
      await useAuthStore.getState().finishAccountControl(accountId)
      if (deleting) Alert.alert('Account closed', 'You’ve been signed out. Document removal is still in progress.')
    } catch (error) {
      if (useAuthStore.getState().tradieId !== accountId) return
      const code = (error as ApiError).code
      if (code === 'STEP_UP_REQUIRED') {
        Alert.alert('Sign in again', 'Sign out on this device and sign back in to the same account. Return to Security to confirm your choice again.', [
          cancel,
          { text: 'Sign out and sign in', onPress: () => {
            if (ready()) return useAuthStore.getState().logout()
          } },
        ])
      } else if (code === 'ORG_HANDOVER_REQUIRED') {
        Alert.alert('Other members still have access', 'Transfer ownership or close your organisation before deleting your account.')
      } else if (code === 'DOCUMENT_REVIEW_REQUIRED') {
        Alert.alert('Document review needed', 'Contact support about your older documents before trying again.')
      } else {
        Alert.alert('Couldn’t confirm the change', 'Check your connection and sign-in status before trying again.')
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  function confirm(action: Action, name: string) {
    if (!ready()) return
    const deleting = action === 'delete'
    Alert.alert(deleting ? 'Permanently delete account?' : 'Sign out everywhere?',
      deleting
        ? `${name} will lose access on every device. Your personal details and documents will be removed. Financial records are kept for 7 years. Cancel any paid subscription separately before deleting. Other teams keep their job history. This can’t be undone.`
        : `Sign ${name} out on all devices, including this one. Personal customer links will stop working. Sign in again to continue.`,
      [cancel, { text: deleting ? 'Delete account' : 'Sign out everywhere', style: 'destructive', onPress: () => run(action) }],
      { cancelable: true })
  }
  return { busy, confirm }
}
