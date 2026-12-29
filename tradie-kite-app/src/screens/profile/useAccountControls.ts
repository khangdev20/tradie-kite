import { useRef, useState } from 'react'
import { useAppTranslation } from '../../i18n'
import { Alert } from 'react-native'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueueStore } from '../../hooks/useOfflineQueue'
import api, { type ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'

type Action = 'delete' | 'logout-all'

function pendingForAccount(accountId: string) {
  return useOfflineQueueStore.getState().queue.filter(item => item.tradieId === accountId).length
}

// A successful sync only covers the selected business. Always check the live
// account queue again before allowing an account-wide action.
async function syncBeforeSignOut(accountId: string) {
  if (useAuthStore.getState().tradieId !== accountId) return false
  const result = await useOfflineQueueStore.getState().syncQueue(true).catch(() => ({ success: false }))
  return result.success && !pendingForAccount(accountId)
}

export function useSignOut() {
  const { t } = useAppTranslation()
  return () => {
    const { tradieId, logout } = useAuthStore.getState()
    if (!tradieId || !pendingForAccount(tradieId)) return logout()
    Alert.alert(t('auth.pendingTitle'), t('auth.pendingSignOut'), [
      { text: t('auth.cancel'), style: 'cancel' },
      {
        text: t('auth.signOutDiscard'),
        style: 'destructive',
        onPress: () => {
          if (useAuthStore.getState().tradieId !== tradieId) return
          useOfflineQueueStore.getState().clearAccountQueue(tradieId)
          return logout()
        },
      },
      {
        text: t('auth.syncFirst'),
        onPress: async () => {
          const synced = await syncBeforeSignOut(tradieId)
          if (useAuthStore.getState().tradieId !== tradieId) return
          if (synced) await logout()
          else Alert.alert(t('auth.pendingTitle'), t('auth.syncFailed'))
        },
      },
    ])
  }
}

export function useAccountControls(accountId: string | null) {
  const { t } = useAppTranslation()
  const { isConnected } = useNetworkState()
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const cancel = { text: t('auth.cancel'), style: 'cancel' as const }

  function ready() {
    if (running.current || !accountId || useAuthStore.getState().tradieId !== accountId) return false
    if (!isConnected) {
      Alert.alert(t('security.offline'), t('security.connect'))
      return false
    }
    const pending = pendingForAccount(accountId)
    if (!pending) return true
    Alert.alert(t('security.sync'), t('security.pending', { count: pending }), [
      cancel,
      { text: t('auth.syncFirst'), onPress: async () => {
        if (useAuthStore.getState().tradieId !== accountId) return
        const synced = await syncBeforeSignOut(accountId)
        if (!synced && useAuthStore.getState().tradieId === accountId) Alert.alert(t('sync.failed'), t('auth.syncFailed'))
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
      if (deleting) Alert.alert(t('security.closed'), t('security.removing'))
    } catch (error) {
      if (useAuthStore.getState().tradieId !== accountId) return
      const code = (error as ApiError).code
      if (code === 'STEP_UP_REQUIRED') {
        Alert.alert(t('security.again'), t('security.verify'), [
          cancel,
          { text: t('security.login'), onPress: () => {
            if (ready()) return useAuthStore.getState().logout()
          } },
        ])
      } else if (code === 'ORG_HANDOVER_REQUIRED') {
        Alert.alert(t('security.members'), t('security.transfer'))
      } else if (code === 'DOCUMENT_REVIEW_REQUIRED') {
        Alert.alert(t('security.review'), t('security.contact'))
      } else {
        Alert.alert(t('security.failed'), t('security.check'))
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  function confirm(action: Action, name: string) {
    if (!ready()) return
    const deleting = action === 'delete'
    Alert.alert(deleting ? t('security.removeConfirm') : t('security.signOutConfirm'),
      deleting
        ? t('security.removeMessage', { name })
        : t('security.signOutMessage', { name }),
      [cancel, { text: deleting ? t('profile.delete') : t('profile.everywhere'), style: 'destructive', onPress: () => run(action) }],
      { cancelable: true })
  }
  return { busy, confirm }
}
