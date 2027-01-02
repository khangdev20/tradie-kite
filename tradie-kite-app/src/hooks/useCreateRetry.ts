import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useAppTranslation } from '../i18n'
import { snapshot, snapshotOwner } from '../offline/snapshots'
import { offlineStorage } from '../offline/storage'
import api from '../services/apiService'
import { useAuthStore } from '../store/auth.store'
import { appointmentLabel } from '../utils/appointmentTime'

type PendingCreate<T> = { payload: T; key: string }

// Keep one unresolved POST per form and profile. Never infer intent from matching fields.
export function useCreateRetry<T extends Record<string, unknown>>(form: 'job' | 'quick-job' | 'customer') {
  const { t, language } = useAppTranslation()
  const [owner] = useState(snapshotOwner)
  const [profileId] = useState(() => useAuthStore.getState?.()?.profileContext?.activeProfile?.id)
  const storageKey = 'pending-create:' + form
  const [pending, setPending] = useState(() => snapshot<PendingCreate<T>>(storageKey))
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const current = () => mounted.current && owner === snapshotOwner() &&
    profileId === useAuthStore.getState?.()?.profileContext?.activeProfile?.id

  function matchesProfile() {
    const { tradieId, profileContext } = useAuthStore.getState()
    const profile = profileContext?.activeProfile
    return !!tradieId && tradieId === profileContext?.account?.id && !!profileId &&
      profile?.id === profileId && !!profile.orgId && owner === `snapshot:${tradieId}:${profile.orgId}:${profileId}:`
  }

  function clear(attempt: PendingCreate<T>) {
    // A late response belongs to the original profile and cannot clear a newer save.
    if (owner && offlineStorage.getString(owner + storageKey) === JSON.stringify(attempt)) {
      offlineStorage.delete(owner + storageKey)
    }
    if (current()) setPending(undefined)
  }

  async function post<R extends { id: string }>(payload: T, retryKey?: string) {
    if (!current() || !owner || !profileId || !matchesProfile() || !useAuthStore.getState().profileContextCurrent) {
      throw new Error(t('createRetry.profile'))
    }
    const key = retryKey ?? `${form}-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const attempt = { payload, key }
    const previous = snapshot<PendingCreate<T>>(storageKey)
    if (previous?.key !== retryKey) {
      setPending(previous)
      throw new Error(t('createRetry.check'))
    }
    // Write before sending so killing the app during the request cannot lose the key.
    offlineStorage.set(owner + storageKey, JSON.stringify(attempt))
    try {
      const response = await api.post<unknown, { data: R }>(form === 'customer' ? '/customers' : '/jobs', payload, {
        headers: { 'Idempotency-Key': key, 'X-Expected-Profile-Id': profileId },
      })
      if (!response?.data?.id) throw new Error(t('createRetry.unknown'))
      clear(attempt)
      return response.data
    } catch (error: any) {
      if (!retryKey && error?.status >= 400 && error.status < 500 && error.status !== 408) {
        clear(attempt)
        throw error
      }
      if (current()) setPending(attempt)
      throw new Error(t('createRetry.unknown'))
    }
  }

  function review(retry: (attempt: PendingCreate<T>) => void) {
    if (!pending) return
    const { payload, key } = pending
    // A previous screen's POST may finish before review or while the alert is open.
    const unchanged = () => {
      if (!current()) return false
      if (!matchesProfile()) {
        Alert.alert(t('createRetry.profile'))
        return false
      }
      const latest = snapshot<PendingCreate<T>>(storageKey)
      if (latest?.key === key) return true
      setPending(latest)
      Alert.alert(t('createRetry.changed'), t('createRetry.check'))
      return false
    }
    if (!unchanged()) return
    const scheduled = new Date(String(payload.scheduledAt))
    const summary = form === 'customer'
      ? [payload.name, payload.phone]
      : [payload.title, payload.customerName, payload.address,
        Number.isFinite(scheduled.getTime()) && appointmentLabel(scheduled.toISOString(), payload.appointmentTimeZone as string | undefined, language, t('appointment.unconfirmed'))]
    Alert.alert(t('createRetry.heading'), [summary.filter(Boolean).join(' · '), t('createRetry.help')].join('\n\n'), [
      { text: t('jobForm.cancel'), style: 'cancel' },
      { text: t('createRetry.fresh'), onPress: () => { if (unchanged()) clear(pending) } },
      { text: t('createRetry.retry'), onPress: () => { if (unchanged()) return retry(pending) } },
    ])
  }

  return { post, current, clear, review, reviewLabel: pending ? t('createRetry.review') : undefined }
}
