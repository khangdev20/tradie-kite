import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, useWindowDimensions } from 'react-native'
import { AppText, Button } from '@tradiemate/ui-native'
import { type QueueItem, useOfflineQueueStore } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import { snapshotOwner } from '../../offline/snapshots'
import { ApiError } from '../../services/apiService'
import { useAuthStore } from '../../store/auth.store'
import { patchJobNotes } from './useJobNotes'

type Props = {
  item: QueueItem
  owner?: string
  saved?: string
  loading: boolean
  refresh: () => Promise<void>
  onConfirmed: (notes: string) => void
}

export function JobNotesConflict({ item, owner, saved, loading, refresh, onConfirmed }: Props) {
  const { t } = useAppTranslation()
  const { fontScale } = useWindowDimensions()
  const { jobId, notes: mine } = item.payload
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const profileId = useAuthStore(state => state.profileContextCurrent && state.profileNotice !== 'writePaused'
    ? state.profileContext?.activeProfile.id : undefined)
  const mounted = useRef(false)
  const pending = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // The prompt and the response can both outlive the change being reviewed.
  const current = useCallback(() => mounted.current && owner && owner === snapshotOwner() &&
    profileId && profileId === item.profileId && useOfflineQueueStore.getState().queue.some(row =>
      row.id === item.id && row.noteConflict && row.profileId === profileId && row.payload.jobId === jobId),
  [owner, profileId, item.id, item.profileId, jobId])

  // A previous save may have succeeded without reaching this device.
  useEffect(() => {
    if (!saving && saved !== undefined && saved === mine && current()) {
      useOfflineQueueStore.getState().removeFromQueue(item.id)
    }
  }, [current, item.id, mine, saved, saving])

  async function choose(useMine: boolean) {
    if (!current() || !profileId || saved === undefined || pending.current) return
    pending.current = true
    setSaving(true)
    try {
      // Keeping the saved copy is a conditional no-op. If it changed again,
      // the server must reject this choice before we drop the local copy.
      const text = useMine ? mine : saved
      const confirmed = await patchJobNotes(jobId, profileId, text, saved)
      if (!current()) return
      if (!confirmed) return setNotice(t('noteConflict.failed'))
      onConfirmed(text)
      useOfflineQueueStore.getState().removeFromQueue(item.id)
    } catch (error) {
      if (!current()) return
      if (error instanceof ApiError && error.status === 409 && error.code === 'NOTES_CONFLICT') {
        setNotice(t('noteConflict.changed'))
        await refresh()
      } else setNotice(t('noteConflict.failed'))
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
    }
  }

  const button = (useMine: boolean) => {
    const label = t(useMine ? 'noteConflict.useMine' : 'noteConflict.useSaved')
    const message = t(useMine ? 'noteConflict.replace' : 'noteConflict.discard')
    return (
      <Button label={label} wrapLabel variant="secondary" disabled={saving} accessibilityHint={message}
        onPress={() => Alert.alert(t('noteConflict.title'), message, [
          { text: t('auth.cancel'), style: 'cancel' },
          { text: label, style: 'destructive', onPress: () => choose(useMine) },
        ], { cancelable: true })} />
    )
  }

  return (
    <React.Fragment key={fontScale}>
      <AppText variant="bodyStrong" tone="warning" accessibilityRole="alert">{t('noteConflict.title')}</AppText>
      <AppText variant="label" accessibilityRole="header">{t('noteConflict.mine')}</AppText>
      <AppText selectable>{mine || t('noteConflict.empty')}</AppText>
      {!!notice && <AppText accessibilityRole="alert" tone="danger">{notice}</AppText>}
      {saved === undefined || !profileId || profileId !== item.profileId ? (
        <>
          <AppText>{t('noteConflict.refresh')}</AppText>
          <Button label={t('fieldJob.retry')} variant="secondary" wrapLabel disabled={loading || saving} onPress={refresh} />
        </>
      ) : (
        <>
          <AppText variant="label" accessibilityRole="header">{t('noteConflict.saved')}</AppText>
          <AppText selectable>{saved || t('noteConflict.empty')}</AppText>
          {button(true)}
          {button(false)}
        </>
      )}
    </React.Fragment>
  )
}
