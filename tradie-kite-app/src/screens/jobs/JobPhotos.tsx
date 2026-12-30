import React, { useEffect, useRef, useState } from 'react'
import { Image, Pressable, type Text, useWindowDimensions, View } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import { restoreFocusAfterDismiss, useSheetFocus } from '../../components/shared/useSheetFocus'
import { useAppTranslation } from '../../i18n'
import { JobPhotoActions } from './JobPhotoActions'
import { JobPhotoPreview } from './JobPhotoPreview'
import { AppText, makeStyles } from '@tradiemate/ui-native'
import { useOfflineQueue, type QueueItem } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { queuedPhoto, readPhoto } from '../../offline/jobPhotos'

function JobPhoto({ jobId, entry, label, focused, target, onRemove }: {
  jobId: string; entry: QueueItem | string; label: string; focused: boolean
  target: (node: View | null) => void; onRemove: () => void
}) {
  const styles = useStyles()
  const { t } = useAppTranslation()
  const [image, setImage] = useState<string>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { visible, setVisible, trigger, dismiss } = useSheetFocus()
  useEffect(() => { if (!focused) setVisible(false) }, [focused, setVisible])
  useEffect(() => {
    let active = true
    setError(false)
    const source = typeof entry !== 'string' ? Promise.resolve(queuedPhoto(entry)) :
      entry.startsWith('job-photos/') ? readPhoto(jobId, entry) :
      Promise.resolve(entry.startsWith('https://') ? entry : undefined)
    source.then(uri => {
      if (!active) return
      if (uri) setImage(uri)
      else setError(true)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [attempt, entry, jobId])
  return (
    <>
      <Pressable ref={node => { trigger.current = node; target(node) }}
        accessibilityRole="button" accessibilityLabel={label}
        disabled={!image && !error} onPress={() => setVisible(true)} style={styles.photo}>
        {error ? <AppText variant="label" tone="accent">{t('jobPhotos.view')}</AppText>
          : image ? <Image source={{ uri: image }} onError={() => setError(true)} style={styles.image} /> : null}
      </Pressable>
      {visible && focused ? (
        <JobPhotoPreview jobId={jobId} entry={entry} label={label} uri={error ? undefined : image}
          onRemove={() => { setVisible(false); onRemove() }} dismiss={dismiss}
          retry={() => { dismiss(); setAttempt(value => value + 1) }} />
      ) : null}
    </>
  )
}

export function JobPhotos({ jobId, photos, reload, onRemoved }: {
  jobId: string; photos: string[]; reload: () => void; onRemoved: (key: string) => void
}) {
  const styles = useStyles()
  const { t } = useAppTranslation()
  const { queue, addToQueue, syncQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const heading = useRef<Text>(null)
  const targets = useRef(new Map<string, View>())
  const cancelFocus = useRef<(() => void) | undefined>(undefined)
  const focused = useIsFocused()
  useEffect(() => () => cancelFocus.current?.(), [focused])
  const { fontScale } = useWindowDimensions()
  const pending = queue.filter(item => item.action === 'ADD_JOB_PHOTO' && item.payload.jobId === jobId)
  const entries = [...photos, ...pending]
  const keys = entries.map(entry => typeof entry === 'string' ? entry : entry.id)
  const previous = useRef(pending.length)
  useEffect(() => {
    if (isConnected && pending.length < previous.current) reload()
    previous.current = pending.length
  }, [isConnected, pending.length, reload])

  function add(dataUrl: string) {
    if (!addToQueue('ADD_JOB_PHOTO', { jobId, dataUrl })) return false
    // A failed upload stays in the existing queue for the next sync.
    if (isConnected) syncQueue().catch(() => {})
    return true
  }

  function removedPhoto(entry: QueueItem | string, neighbour?: string) {
    if (typeof entry === 'string') onRemoved(entry)
    cancelFocus.current?.()
    cancelFocus.current = restoreFocusAfterDismiss(
      () => (neighbour && targets.current.get(neighbour)) || heading.current,
      t(typeof entry === 'string' ? 'jobPhotos.removed' : 'jobPhotos.cancelled'),
    )
  }

  return (
    <View style={styles.section}>
      {focused ? (
        <JobPhotoActions key={jobId} heading={heading} full={entries.length >= 12} onAdd={add} />
      ) : null}
      {entries.length ? (
        <View style={styles.grid}>
          {entries.map((entry, index) => (
            <JobPhoto
              key={keys[index]}
              target={node => {
                if (node) targets.current.set(keys[index], node)
                else targets.current.delete(keys[index])
              }}
              label={t(typeof entry === 'string' ? 'jobPhotos.label' : 'jobPhotos.pendingLabel', {
                index: index + 1, total: entries.length,
              })}
              jobId={jobId} entry={entry} focused={focused}
              onRemove={() => removedPhoto(entry, keys[index + 1] ?? keys[index - 1])}
            />
          ))}
        </View>
      ) : null}
      {pending.length ? (
        <AppText key={fontScale} variant="label" tone="muted" accessibilityLiveRegion="polite">
          {t('jobPhotos.pending', { count: pending.length })}
        </AppText>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  image: { width: '100%', height: 84 },
  section: { gap: t.space.s, borderTopWidth: 1, borderTopColor: t.colors.hairline, paddingTop: t.space.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  photo: {
    backgroundColor: t.colors.fill, width: 84, minHeight: 84, borderRadius: t.radius.control,
    overflow: 'hidden', justifyContent: 'center', alignItems: 'center',
  },
}))
