import { offlineStorage } from './storage'
import { snapshotOwner } from './snapshots'

export function pendingTrip(owner: string | undefined, jobId: string) {
  if (!owner || owner !== snapshotOwner()) return
  try {
    const text = offlineStorage.getString(`${owner}pending-job:${jobId}`)
    const saved = text && JSON.parse(text)
    if (saved?.status !== 'COMMUTING' || typeof saved.key !== 'string' || !Number.isSafeInteger(saved.version)) return
    return { key: saved.key as string, version: saved.version as number }
  } catch { return }
}

// No address, location, link or note belongs in a receipt. Persist before
// handing control to the transport: the OS can interrupt a successful request.
export function beginJobCommand(owner: string | undefined, jobId: string, version: number, status: string) {
  if (!owner || owner !== snapshotOwner()) return
  const slot = `${owner}pending-job:${jobId}`
  try {
    const text = offlineStorage.getString(slot)
    const saved = text && JSON.parse(text)
    if (saved && saved.version >= version &&
        (saved.status !== status || saved.version !== version || Date.now() - saved.at >= 30 * 86400000)) return
    const key: string = saved && saved.version === version ? saved.key :
      `job:${Date.now()}:${Math.random().toString(36).slice(2)}:${Math.random().toString(36).slice(2)}`
    if (!key) return
    if (!saved || saved.version !== version) {
      offlineStorage.set(slot, JSON.stringify({ key, version, status, at: Date.now() }))
    }
    return {
      key,
      confirmed() {
        if (owner !== snapshotOwner()) return
        const latest = offlineStorage.getString(slot)
        if (latest && JSON.parse(latest).key === key) offlineStorage.delete(slot)
      },
    }
  } catch {
    // A failed local write must not turn into an unprotected request.
    return
  }
}
