import type { QueueItem } from '../hooks/useOfflineQueue'
import api, { ApiError } from '../services/apiService'
import { TokenStorage } from '../services/tokenStorage'
import { useAuthStore } from '../store/auth.store'
import type { LocalJobInput } from './repositories/jobRepository'
import { offlineStorage } from './storage'
import { snapshot, snapshotOwner, saveSnapshot } from './snapshots'

// A list or image GET started before a successful removal must not refill its cache.
export let photoRevision = 0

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
  const revision = photoRevision
  const cached = snapshot<string>('photo:' + key)
  if (cached) return cached
  const fileName = key.split('/').pop()
  if (!fileName || !/^[a-f0-9]{64}\.(jpg|png)$/.test(fileName)) throw new Error('Invalid photo key.')
  const res = await api.get(`/jobs/${jobId}/photos/${fileName}`)
  const data = res?.data?.dataUrl
  if (typeof data !== 'string' || !/^data:image\/(jpeg|png);base64,/.test(data) || owner !== snapshotOwner()) {
    throw new Error('Photo not available.')
  }
  if (revision === photoRevision) saveSnapshot(owner, 'photo:' + key, data)
  return data
}

function forgetPhoto(owner: string, jobId: string, key: string) {
  ++photoRevision
  offlineStorage.delete(owner + 'photo:' + key)
  // localJob merges both sources. Edit only existing records for the original
  // owner, even if another profile became active while DELETE was in flight.
  for (const cacheKey of [owner + 'job:' + jobId, owner + 'jobs']) {
    const stored = offlineStorage.getString(cacheKey)
    if (!stored) continue
    try {
      const data: LocalJobInput | LocalJobInput[] = JSON.parse(stored)
      const job = Array.isArray(data) ? data.find(row => row.id === jobId) : data
      if (job?.id !== jobId || !job.photos?.includes(key)) continue
      job.photos = job.photos.filter(photo => photo !== key)
      offlineStorage.set(cacheKey, JSON.stringify(data))
    } catch {
      // A corrupt snapshot must not make the successful request look like a failure.
      offlineStorage.delete(cacheKey)
    }
  }
}

export async function removeUploadedPhoto(owner: string, jobId: string, key: string) {
  const accountId = TokenStorage.getTradieId()
  const { profileContext, profileContextCurrent, profileNotice } = useAuthStore.getState()
  const profile = profileContext?.activeProfile
  const token = TokenStorage.getAccessToken()
  const [folder, org, job, name, extra] = key.split('/')
  if (!token || !profile || !profileContextCurrent || profileNotice === 'writePaused' ||
      !accountId || profileContext.account.id !== accountId || org !== profile.orgId ||
      owner !== snapshotOwner() || owner !== `snapshot:${accountId}:${org}:${profile.id}:`) {
    throw new ApiError('Profile changed.', 409, 'PROFILE_ENDED')
  }
  if (folder !== 'job-photos' || job?.toLowerCase() !== jobId.toLowerCase() ||
      extra !== undefined || !/^[a-f0-9]{64}\.(jpg|png)$/.test(name)) throw new Error('Invalid photo key.')
  const result = await api.delete<unknown, { success: boolean; data: { jobId: string; name: string } }>(
    `/jobs/${encodeURIComponent(jobId)}/photos/${name}`,
    { headers: { Authorization: `Bearer ${token}`, 'X-Expected-Profile-Id': profile.id, 'Content-Type': undefined } },
  )
  if (!result?.success || result.data?.jobId !== jobId.toLowerCase() || result.data.name !== name) {
    throw new Error('Photo removal was not confirmed.')
  }
  forgetPhoto(owner, jobId, key)
}
