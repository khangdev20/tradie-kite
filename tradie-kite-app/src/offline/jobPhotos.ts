import type { QueueItem } from '../hooks/useOfflineQueue'
import api from '../services/apiService'
import { offlineStorage } from './storage'
import { snapshot, snapshotOwner, saveSnapshot } from './snapshots'

function queuedPhotoKey(item: QueueItem) {
  return `upload:${item.tradieId}:${item.orgId}:${item.profileId}:${item.id}`
}

export function stagePhoto(item: QueueItem, dataUrl: string) {
  // The queue contains only a reference, so editing a note never reserialises megabytes of photos.
  if (!dataUrl || dataUrl.length > 4 * 1024 * 1024 + 32) throw new Error('Photo exceeds 3 MB.')
  const key = queuedPhotoKey(item)
  offlineStorage.set(key, dataUrl)
  if (!offlineStorage.getString(key)) throw new Error('Unable to save photo.')
}

export function queuedPhoto(item: QueueItem) {
  return offlineStorage.getString(queuedPhotoKey(item))
}

export function clearPhotos(items: QueueItem[]) {
  for (const item of items) {
    if (item.action === 'ADD_JOB_PHOTO') offlineStorage.delete(queuedPhotoKey(item))
  }
}

export async function replayJobPhoto(item: QueueItem, jobId: string, headers: Record<string, string>) {
  const owner = snapshotOwner()
  const dataUrl = queuedPhoto(item)
  if (!dataUrl) throw new Error('Could not load the pending photo.')
  const result = await api.put(`/jobs/${jobId}/photos`, { dataUrl }, { headers })
  const key = result?.data?.key
  if (!key || !key.startsWith(`job-photos/${item.orgId}/${jobId}/`)) throw new Error('Photo not confirmed.')
  if (owner === `snapshot:${item.tradieId}:${item.orgId}:${item.profileId}:`) {
    saveSnapshot(owner, 'photo:' + key, dataUrl)
  }
}

export async function readPhoto(jobId: string, key: string) {
  const owner = snapshotOwner()
  const cached = snapshot<string>('photo:' + key)
  if (cached) return cached
  const fileName = key.split('/').pop()
  if (!fileName || !/^[a-f0-9]{64}\.(jpg|png)$/.test(fileName)) throw new Error('Invalid photo key.')
  const res = await api.get(`/jobs/${jobId}/photos/${fileName}`)
  const data = res?.data?.dataUrl
  if (typeof data !== 'string' || !/^data:image\/(jpeg|png);base64,/.test(data) || owner !== snapshotOwner()) {
    throw new Error('Photo not available.')
  }
  saveSnapshot(owner, 'photo:' + key, data)
  return data
}
