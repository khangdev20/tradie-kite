import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  Alert, Image, Modal, Pressable, View, useWindowDimensions,
} from 'react-native'
import { AppText, Button, Icon, NavHeader, Screen, ScreenFooter, makeStyles, useTheme } from '@tradiemate/ui-native'
import { restoreFocusAfterDismiss } from '../../components/shared/useSheetFocus'
import { useNetworkState } from '../../hooks/useNetworkState'
import { useOfflineQueue, type QueueItem } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import { removeUploadedPhoto } from '../../offline/jobPhotos'
import { snapshotOwner } from '../../offline/snapshots'
import { ApiError } from '../../services/apiService'

type Props = {
  jobId: string
  entry: QueueItem | string
  label: string
  uri?: string
  retry: () => void
  onRemove: () => void
  dismiss: () => void
}

type Issue = 'protected' | 'changed' | 'reopen' | 'removeFailed'

export function JobPhotoPreview({ jobId, entry, label, uri, retry, onRemove, dismiss }: Props) {
  const { t } = useAppTranslation()
  const styles = useStyles()
  const { colors } = useTheme()
  const { height, fontScale } = useWindowDimensions()
  const { isConnected } = useNetworkState()
  const { cancelJobPhoto, syncing } = useOfflineQueue()
  const [owner] = useState(snapshotOwner)
  const [issue, setIssue] = useState<Issue>()
  const [busy, setBusy] = useState(false)
  const action = useRef<View>(null)
  const cancelFocus = useRef<(() => void) | undefined>(undefined)
  const active = useRef(false)
  const pending = typeof entry !== 'string'
  const blocker = pending ? (syncing ? 'syncing' : undefined) : (!isConnected ? 'offline' : undefined)
  const disabled = busy || !!blocker || issue === 'protected'
  const phase = useRef<'idle' | 'confirming' | 'removing'>('idle')
  const blocked = useRef(blocker)
  useLayoutEffect(() => { blocked.current = blocker }, [blocker])
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false; cancelFocus.current?.() }
  }, [])

  function cancel() {
    if (!active.current || phase.current !== 'confirming') return
    phase.current = 'idle'
    cancelFocus.current = restoreFocusAfterDismiss(() => action.current)
  }

  async function remove() {
    if (!active.current || phase.current !== 'confirming') return
    phase.current = 'removing'
    setBusy(true)
    try {
      if (!owner || owner !== snapshotOwner()) return setIssue('reopen')
      if (blocked.current) return
      if (pending) {
        const result = cancelJobPhoto(jobId, entry.id)
        if (result !== 'removed') return setIssue('changed')
      } else {
        await removeUploadedPhoto(owner, jobId, entry)
      }
      if (owner === snapshotOwner()) onRemove()
    } catch (error) {
      if (!active.current || owner !== snapshotOwner()) return
      const code = error instanceof ApiError ? error.code : undefined
      setIssue(code === 'JOB_PHOTO_IN_PROOF' ? 'protected' : code === 'PROFILE_ENDED' ? 'reopen' : 'removeFailed')
    } finally {
      phase.current = 'idle'
      if (active.current) setBusy(false)
    }
  }

  function confirm() {
    if (disabled || phase.current !== 'idle') return
    cancelFocus.current?.()
    phase.current = 'confirming'
    setIssue(undefined)
    Alert.alert(t('jobPhotos.removeTitle'), t(pending ? 'jobPhotos.cancelUploadBody' : 'jobPhotos.removeBody'), [
      { text: t('auth.cancel'), style: 'cancel', onPress: cancel, isPreferred: true },
      { text: t('jobPhotos.confirm'), style: 'destructive', onPress: remove },
    ], { cancelable: true, onDismiss: cancel })
  }

  const message = issue ?? blocker
  return (
    <Modal visible statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <Screen scroll padded={false} contentStyle={styles.content} header={
        <NavHeader title={t('queue.photo')} leading="close" leadingLabel={t('jobPhotos.close')} onLeadingPress={dismiss} />
      }>
        <View style={[styles.preview, { minHeight: height * 0.35 }]} onAccessibilityEscape={dismiss}>
          {uri ? (
            <Image source={{ uri }} style={styles.image} resizeMode="contain" accessible accessibilityLabel={label} />
          ) : (
            <>
              <AppText variant="body" accessibilityRole="alert">{t('jobPhotos.unavailable')}</AppText>
              <Button label={t('jobPhotos.retry')} accessibilityLabel={t('jobPhotos.retryLabel', { label })}
                variant="secondary" onPress={retry} disabled={busy} />
            </>
          )}
        </View>
        {pending || entry.startsWith('job-photos/') ? (
          <ScreenFooter>
            {message ? (
              <AppText key={fontScale} variant="bodySm" tone="muted" accessibilityRole="alert" accessibilityLiveRegion="polite">
                {t(`jobPhotos.${message}`)}
              </AppText>
            ) : null}
            <Pressable ref={action} accessibilityRole="button" accessibilityState={{ disabled, busy }}
              accessibilityLabel={t(busy ? 'jobPhotos.removing' : 'jobPhotos.remove')}
              onAccessibilityEscape={dismiss} onPress={confirm} disabled={disabled}
              style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
              <Icon name="trash" size={20} color={disabled ? colors.textMuted : colors.dangerText} />
              <AppText key={fontScale} variant="bodyStrong" tone={disabled ? 'muted' : 'danger'} style={styles.label}>
                {t(busy ? 'jobPhotos.removing' : 'jobPhotos.remove')}
              </AppText>
            </Pressable>
          </ScreenFooter>
        ) : null}
      </Screen>
    </Modal>
  )
}

const useStyles = makeStyles(t => ({
  content: { flexGrow: 1 },
  preview: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: t.space.m, marginHorizontal: t.space.m },
  image: { position: 'absolute', width: '100%', height: '100%' },
  remove: {
    flexDirection: 'row', gap: t.space.s, minHeight: 52, alignItems: 'center', justifyContent: 'center',
    padding: t.space.sm, backgroundColor: t.colors.fill, borderRadius: t.radius.control,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { backgroundColor: t.colors.hairline },
}))
