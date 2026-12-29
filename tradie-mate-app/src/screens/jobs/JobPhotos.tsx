import React, { useEffect, useRef, useState } from 'react'
import { Alert, Image, Modal, Pressable, View } from 'react-native'
import { pick, types, errorCodes, isErrorWithCode } from '@react-native-documents/picker'
import { AppText, Button, NavHeader, Screen, makeStyles } from '@tradiemate/ui-native'
import { useOfflineQueue, type QueueItem } from '../../hooks/useOfflineQueue'
import { useNetworkState } from '../../hooks/useNetworkState'
import { queuedPhoto, readPhoto } from '../../offline/jobPhotos'
import { snapshotOwner } from '../../offline/snapshots'

const maxSize = 3 * 1024 * 1024

async function choosePhoto() {
  try {
    const [file] = await pick({ type: [types.images], allowMultiSelection: false })
    if (!file) return
    const mime = file.type === 'image/jpg' ? 'image/jpeg' : file.type
    const invalid = new Error('Choose a JPEG or PNG photo up to 3 MB.')
    if (!mime || !['image/jpeg', 'image/png'].includes(mime) || (file.size ?? 0) > maxSize) throw invalid
    const blob = await (await fetch(file.uri)).blob()
    if (!blob.size || blob.size > maxSize) throw invalid
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(invalid)
      reader.onload = () => {
        const bytes = String(reader.result).split(',')[1]
        if (!bytes || (mime === 'image/png' ? !bytes.startsWith('iVBORw0KGgo') : !bytes.startsWith('/9j/'))) {
          reject(invalid)
        } else {
          resolve(`data:${mime};base64,${bytes}`)
        }
      }
      reader.readAsDataURL(blob)
    })
  } catch (error) {
    if (!isErrorWithCode(error) || error.code !== errorCodes.OPERATION_CANCELED) throw error
  }
}

function JobPhoto({ jobId, entry, label, open }: {
  jobId: string; entry: QueueItem | string; label: string; open: (uri: string) => void
}) {
  const styles = useStyles()
  const [image, setImage] = useState<string>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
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
  if (error) {
    return (
      <Button
        label="Retry photo" variant="secondary" fullWidth={false} size="sm"
        accessibilityLabel={`Retry ${label}`} onPress={() => setAttempt(attempt + 1)}
      />
    )
  }
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label}
      disabled={!image} onPress={() => image && open(image)} style={styles.photo}
    >
      {image ? <Image source={{ uri: image }} onError={() => setError(true)} style={styles.flex} /> : null}
    </Pressable>
  )
}

export function JobPhotos({ jobId, photos, reload }: { jobId: string; photos: string[]; reload: () => void }) {
  const styles = useStyles()
  const { queue, addToQueue, syncQueue } = useOfflineQueue()
  const { isConnected } = useNetworkState()
  const [preview, setPreview] = useState<string>()
  const [busy, setBusy] = useState(false)
  const pending = queue.filter(item => item.action === 'ADD_JOB_PHOTO' && item.payload.jobId === jobId)
  const entries = [...photos, ...pending]
  const previous = useRef(pending.length)
  useEffect(() => {
    if (isConnected && pending.length < previous.current) reload()
    previous.current = pending.length
  }, [isConnected, pending.length, reload])

  async function add() {
    if (busy) return
    const owner = snapshotOwner()
    setBusy(true)
    try {
      const dataUrl = await choosePhoto()
      if (!dataUrl) return
      if (!owner || owner !== snapshotOwner() || !addToQueue('ADD_JOB_PHOTO', { jobId, dataUrl })) {
        throw new Error('Reopen this job under the same business and try again.')
      }
      if (isConnected) await syncQueue()
    } catch (err) {
      Alert.alert('Couldn’t add photo', err instanceof Error ? err.message : 'Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <AppText variant="navTitle" accessibilityRole="header">Photos</AppText>
        {entries.length < 12 ? (
          <Button
            variant="text" size="sm" label="Add photo" loading={busy} onPress={add}
            accessibilityHint="Choose a JPEG or PNG up to 3 megabytes."
          />
        ) : null}
      </View>
      {entries.length ? (
        <View style={styles.grid}>
          {entries.map((entry, index) => (
            <JobPhoto
              key={typeof entry === 'string' ? entry : entry.id}
              label={`Job photo ${index + 1} of ${entries.length}${typeof entry === 'string' ? '' : ', waiting to sync'}`}
              jobId={jobId} entry={entry} open={setPreview}
            />
          ))}
        </View>
      ) : null}
      {pending.length ? (
        <AppText variant="label" tone="muted" accessibilityLiveRegion="polite">
          {pending.length === 1 ? '1 photo waiting to sync' : `${pending.length} photos waiting to sync`}
        </AppText>
      ) : null}
      {preview ? (
        <Modal visible onRequestClose={() => setPreview(undefined)}>
          <Screen
            header={<NavHeader title="Job photo" leading="close" onLeadingPress={() => setPreview(undefined)} />}
          >
            <Image
              style={styles.flex} resizeMode="contain" source={{ uri: preview }} accessible
              accessibilityLabel="Job photo" onAccessibilityEscape={() => setPreview(undefined)}
            />
          </Screen>
        </Modal>
      ) : null}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  flex: { flex: 1 },
  section: { gap: t.space.s },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  photo: { backgroundColor: t.colors.fill, width: 84, height: 84, borderRadius: t.radius.control, overflow: 'hidden' },
}))
