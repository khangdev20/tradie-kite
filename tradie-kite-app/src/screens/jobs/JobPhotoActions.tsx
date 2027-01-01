import { SectionIcon } from '../../components/shared/Group'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, Alert, AppState, Linking, Platform, Pressable, type Text, useWindowDimensions, View,
} from 'react-native'
import { AppText, makeStyles, useHaptics, useTheme } from '@tradiemate/ui-native'
import { ActionSheet } from '../../components/shared/ActionSheet'
import { restoreFocusAfterDismiss } from '../../components/shared/useSheetFocus'
import { useAppTranslation } from '../../i18n'
import { snapshotOwner } from '../../offline/snapshots'
import { pickJobPhoto, type PhotoIssue, type PhotoSource } from './jobPhotoPicker'

type Choice = PhotoSource | 'settings' | 'cancel'
type Request = { owner: string; choice?: Choice | 'running' }

type Props = {
  full: boolean
  onAdd: (dataUrl: string) => boolean
  heading: React.RefObject<Text | null>
}

export function JobPhotoActions({ full, onAdd, heading }: Props) {
  const { t } = useAppTranslation()
  const { colors } = useTheme()
  const { triggerLight } = useHaptics()
  const { fontScale } = useWindowDimensions()
  const styles = useStyles()
  const trigger = useRef<View>(null)
  const request = useRef<Request | null>(null)
  const [phase, setPhase] = useState<'idle' | 'choosing' | 'busy'>('idle')
  const [issue, setIssue] = useState<PhotoIssue>()
  const busy = phase === 'busy'
  const restore = useRef(false)
  const latest = useRef({ full, onAdd })
  useLayoutEffect(() => { latest.current = { full, onAdd } }, [full, onAdd])
  useLayoutEffect(() => () => { request.current = null }, [])

  useLayoutEffect(() => {
    if (Platform.OS !== 'android' || phase !== 'choosing') return
    // Escape can dismiss the Android dialog without onRequestClose. Only react
    // to focus returning from this dialog, never from the permission prompt.
    let lostFocus = false
    const blur = AppState.addEventListener('blur', () => { lostFocus = true })
    const focus = AppState.addEventListener('focus', () => { if (lostFocus) choose('cancel') })
    return () => { blur.remove(); focus.remove() }
  }, [phase])

  useEffect(() => {
    if (phase !== 'idle' || !restore.current) return
    restore.current = false
    return restoreFocusAfterDismiss(() => trigger.current ?? heading.current)
  }, [phase, heading])

  function open() {
    if (request.current || full) return
    const owner = snapshotOwner()
    if (!owner) return Alert.alert(t('jobPhotos.failed'), t('jobPhotos.reopen'))
    triggerLight()
    request.current = { owner }
    setIssue(undefined)
    setPhase('choosing')
  }

  function choose(choice: Choice) {
    const current = request.current
    if (!current || current.choice) return
    current.choice = choice
    setPhase('busy')
  }

  async function afterDismiss() {
    const current = request.current
    const choice = current?.choice
    if (!current || !choice || choice === 'running') return
    current.choice = 'running'
    const isCurrent = () => request.current === current && current.owner === snapshotOwner() && !latest.current.full
    try {
      if (choice === 'cancel' || !isCurrent()) return
      if (choice === 'settings') return await Linking.openSettings()
      const result = await pickJobPhoto(choice, isCurrent)
      if (!result || !isCurrent()) return
      if ('issue' in result) {
        current.choice = undefined
        setIssue(result.issue)
        setPhase('choosing')
        return
      }
      if (!latest.current.onAdd(result.dataUrl)) Alert.alert(t('jobPhotos.failed'), t('jobPhotos.reopen'))
    } catch {
      if (isCurrent()) Alert.alert(t('jobPhotos.failed'), t('jobPhotos.tryAgain'))
    } finally {
      if (request.current === current && current.choice === 'running') {
        request.current = null
        restore.current = true
        setPhase('idle')
      }
    }
  }

  const camera = { label: t('jobPhotos.camera'), onPress: () => choose('camera') }
  const library = { label: t('jobPhotos.library'), onPress: () => choose('library') }
  const settings = { label: t('jobPhotos.settings'), onPress: () => choose('settings') }
  const options = issue === 'cameraBlocked' ? [library, settings]
    : issue === 'cameraUnavailable' || issue === 'cameraDenied' ? [library]
    : issue === 'libraryUnavailable' ? [camera] : [camera, library]

  return (
    <View style={styles.row}>
      <SectionIcon name="image">
        <AppText key={fontScale} ref={heading} variant="navTitle" accessibilityRole="header">
          {t('jobPhotos.title')}
        </AppText>
      </SectionIcon>
      {!full ? (
        <Pressable
          ref={trigger} accessibilityRole="button" accessibilityLabel={t('jobPhotos.add')}
          accessibilityHint={t('jobPhotos.hint')} accessibilityState={{ busy, disabled: busy }}
          disabled={busy} onPress={open} style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          {busy ? <ActivityIndicator color={colors.accentText} /> : (
            <AppText key={fontScale} variant="bodySm" weight="500" tone="accent">{t('jobPhotos.add')}</AppText>
          )}
        </Pressable>
      ) : null}
      <ActionSheet
        visible={phase === 'choosing'} title={t('jobPhotos.add')}
        subtitle={issue ? t(`jobPhotos.${issue}`) : undefined}
        options={options} onClose={() => choose('cancel')} onDismiss={afterDismiss}
      />
    </View>
  )
}

const useStyles = makeStyles(t => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.s },
  action: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
}))
