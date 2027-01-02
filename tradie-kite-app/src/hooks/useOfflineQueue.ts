import { useMemo } from 'react'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { offlineStorage as storage } from '../offline/storage'
import { localId, saveSnapshot, snapshotOwner } from '../offline/snapshots'
import { clearPhotos, stagePhoto, replayJobPhoto } from '../offline/jobPhotos'
import { replayExpense } from '../offline/replayExpense'
import api, { ApiError } from '../services/apiService'
import { TokenStorage } from '../services/tokenStorage'
import { useAuthStore } from '../store/auth.store'
import { MAX_RETRIES } from '../offline/retryLimit'

type SyncResponse = { success: boolean; data: {
  results: { status: string; action?: string; serverId?: string; error?: string }[]
} }

// Leave space for the envelope and UTF-8 expansion under Core's 1 MiB limit.
// A signature may be much larger than a note. Preserve dependency order.
function syncBatches(items: QueueItem[]) {
  const batches: QueueItem[][] = []
  let size = 0
  for (const item of items) {
    const length = JSON.stringify(item).length
    if (!batches.length || size + length > 240_000) {
      batches.push([])
      size = 0
    }
    batches[batches.length - 1].push(item)
    size += length
  }
  return batches
}

// Custom storage wrapper for Zustand
const zustandStorage = {
  setItem: (name: string, value: string) => {
    storage.set(name, value)
  },
  getItem: (name: string) => {
    const value = storage.getString(name)
    return value ?? null
  },
  removeItem: (name: string) => {
    storage.delete(name)
  },
}

export interface QueueItem {
  id: string
  idempotencyKey: string
  tradieId?: string
  orgId?: string
  profileId?: string
  action: 'UPDATE_STATUS' | 'UPDATE_NOTES' | 'ADD_JOB_PHOTO' | 'CREATE_INVOICE' | 'CREATE_JOB' | 'CREATE_EXPENSE' | 'PAY_INVOICE' | 'RECORD_CASH_PAYMENT' | 'SAVE_SIGNATURE'
  payload: any
  timestamp: string
  retryCount?: number
  noteConflict?: boolean
  statusConflict?: boolean
  previousSchedule?: string
  previousZone?: string
  requiresCompletion?: boolean
  cashTimeReview?: boolean
}

interface OfflineQueueState {
  queue: QueueItem[]
  aliases: Record<string, string>
  addToQueue: (action: QueueItem['action'], payload: any, jobSaveKey?: string, noteConflict?: boolean) => boolean
  removeFromQueue: (id: string) => void
  reviewStatus: (item: QueueItem, job: { id: string; version: number; status: string },
    decision: 'refresh' | 'apply' | 'discard') => boolean
  cancelJobPhoto: (jobId: string, id: string) => 'removed' | 'syncing' | 'changed'
  clearQueue: () => void
  clearAccountQueue: (tradieId: string) => void
  syncQueue: (retryPaused?: boolean) => Promise<{ success: boolean; syncedCount: number }>
}

export function canReapply(current: string, target: string) {
  return (target === 'IN_PROGRESS' && ['UPCOMING', 'PENDING'].includes(current)) ||
    (target === 'COMPLETED' && current === 'IN_PROGRESS')
}

function needsStatusReview(item: QueueItem) {
  return item.action === 'UPDATE_STATUS' && (item.statusConflict || !item.idempotencyKey ||
    !Number.isSafeInteger(item.payload.expectedVersion) || item.payload.expectedVersion < 1 ||
    item.payload.status === 'COMMUTING')
}

type SyncResult = { success: boolean; syncedCount: number }
// Transient, shared with the sync screen. A restart must never restore a busy flag.
const useSyncActivity = create<{ scope: string | null }>(() => ({ scope: null }))
let activeSync: { token: string; scope: string; result: Promise<SyncResult> } | undefined

function aliasKey(accountId: string, orgId: string, profileId: string, id: string) {
  return `${accountId}:${orgId}:${profileId}:${id}`
}

function remap(payload: any, resolve: (id: string) => string) {
  return {
    ...payload,
    ...(payload.jobId && { jobId: resolve(payload.jobId) }),
    ...(payload.invoiceId && { invoiceId: resolve(payload.invoiceId) }),
  }
}

export const useOfflineQueueStore = create<OfflineQueueState>()(
  persist(
    (set, get) => ({
      queue: [],
      aliases: {},

      addToQueue: (action, payload, jobSaveKey, noteConflict) => {
        const accountId = TokenStorage.getTradieId()
        const context = useAuthStore.getState().profileContext
        if (!accountId || context?.account.id !== accountId) return false
        const { id: profileId, orgId } = context.activeProfile
        payload = remap(payload, id => get().aliases[aliasKey(accountId, orgId, profileId, id)] ?? id)
        if (action === 'RECORD_CASH_PAYMENT' && get().queue.some(item =>
          item.tradieId === accountId && item.orgId === orgId && item.profileId === profileId &&
          item.action === action && item.payload.invoiceId === payload.invoiceId)) return false
        if (action === 'CREATE_JOB' && jobSaveKey && get().queue.some(item =>
          item.tradieId === accountId && item.orgId === orgId && item.profileId === profileId &&
          item.action === action && item.idempotencyKey === jobSaveKey)) return true
        if (action === 'CREATE_JOB' && !payload.id) payload.id = localId('job')
        if (action === 'CREATE_INVOICE' && get().queue.some(item =>
          item.action === action && item.tradieId === accountId && item.orgId === orgId &&
          item.profileId === profileId && item.payload.jobId === payload.jobId)) return false
        const newItem: QueueItem = {
          id: Math.random().toString(36).substring(2, 15),
          tradieId: accountId,
          orgId,
          profileId,
          idempotencyKey: (action === 'CREATE_JOB' || action === 'UPDATE_STATUS') && jobSaveKey
            ? jobSaveKey : `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          action,
          payload,
          timestamp: new Date().toISOString(),
        }
        if (action === 'UPDATE_STATUS') {
          const { previousSchedule, previousZone, reviewRequired, ...command } = payload
          if (reviewRequired) newItem.statusConflict = true
          if (previousZone) newItem.previousZone = previousZone
          if (previousSchedule) newItem.previousSchedule = previousSchedule
          newItem.payload = command
        }
        if (action === 'ADD_JOB_PHOTO') {
          newItem.payload = { jobId: payload.jobId }
          stagePhoto(newItem, payload.dataUrl)
        }
        // Coalesce keystrokes, keeping the original baseline even when it was unknown.
        let previous: QueueItem | undefined
        if (action === 'UPDATE_NOTES') {
          previous = get().queue.find(item => item.action === action && item.tradieId === accountId &&
            item.orgId === orgId && item.profileId === profileId && item.payload.jobId === payload.jobId)
          if (previous) newItem.payload.baseNotes = previous.payload.baseNotes
          if (noteConflict || previous?.noteConflict) newItem.noteConflict = true
        }
        set(state => ({ queue: [...state.queue.filter(item => item !== previous), newItem] }))
        return true
      },

      removeFromQueue: (id) => {
        const removed = get().queue.filter(item => item.id === id)
        set((state) => ({ queue: state.queue.filter((item) => item.id !== id) }))
        clearPhotos(removed)
      },

      reviewStatus: (item, job, decision) => {
        const { profileContext, profileContextCurrent, profileNotice } = useAuthStore.getState()
        const profile = profileContext?.activeProfile
        if (!profileContextCurrent || profileNotice === 'writePaused' || !item.tradieId ||
            item.tradieId !== TokenStorage.getTradieId() || item.tradieId !== profileContext?.account.id ||
            item.orgId !== profile?.orgId || item.profileId !== profile?.id || !profile ||
            item.payload.jobId !== job.id || !get().queue.includes(item) ||
            !Number.isSafeInteger(job.version) || job.version < 1 ||
            decision !== 'refresh' && activeSync?.scope === aliasKey(item.tradieId, profile.orgId, profile.id, '')) return false
        const complete = job.status === 'COMPLETED'
        if (item.requiresCompletion) {
          if (decision !== 'refresh' || !complete) return false
          set(state => ({ queue: state.queue.map(row => row === item ? { ...row, requiresCompletion: false } : row) }))
          return true
        }
        if (!item.statusConflict || item.action !== 'UPDATE_STATUS') return false
        const target = item.payload.status
        if (decision === 'refresh' && job.status !== target &&
            !(target === 'COMPLETED' && job.status === 'INVOICED')) return false
        if (decision === 'apply' && !canReapply(job.status, target)) return false
        const sameJob = (row: QueueItem) => row.tradieId === item.tradieId && row.profileId === item.profileId &&
          row.orgId === item.orgId && row.payload.jobId === job.id
        set(state => ({ queue: state.queue.flatMap(row => {
          if (row === item) {
            if (decision !== 'apply') return []
            // Only explicit confirmation creates a new intent against the reviewed version.
            const timestamp = new Date().toISOString()
            const id = localId('job')
            return [{ ...row, id, idempotencyKey: 'status-' + id, timestamp, retryCount: 0, statusConflict: false,
              payload: { ...row.payload, expectedVersion: job.version, timestamp } }]
          }
          if (!sameJob(row)) return [row]
          if (row.action === 'UPDATE_STATUS' && decision !== 'apply') {
            return [{ ...row, statusConflict: true }]
          }
          if (row.action === 'CREATE_INVOICE' && target === 'COMPLETED' && !complete && decision !== 'apply') {
            return [{ ...row, requiresCompletion: true }]
          }
          return [row]
        }) }))
        return true
      },

      cancelJobPhoto: (jobId, id) => {
        // The system confirmation may have stayed open across a sync or a profile switch.
        const accountId = TokenStorage.getTradieId()
        const context = useAuthStore.getState().profileContext
        if (!accountId || context?.account.id !== accountId) return 'changed'
        const { id: profileId, orgId } = context.activeProfile
        const item = get().queue.find(row => row.id === id && row.action === 'ADD_JOB_PHOTO' &&
          row.tradieId === accountId && row.profileId === profileId && row.orgId === orgId &&
          row.payload.jobId === jobId)
        if (!item) return 'changed'
        if (activeSync?.scope === aliasKey(accountId, orgId, profileId, '')) return 'syncing'
        set(state => ({ queue: state.queue.filter(row => row !== item) }))
        clearPhotos([item])
        return 'removed'
      },

      clearQueue: () => {
        const removed = get().queue
        set({ queue: [], aliases: {} })
        clearPhotos(removed)
      },

      clearAccountQueue: (tradieId) => {
        const removed = get().queue.filter(item => item.tradieId === tradieId)
        set((state) => ({
          queue: state.queue.filter((item) => item.tradieId !== tradieId),
          aliases: Object.fromEntries(Object.entries(state.aliases).filter(([key]) => !key.startsWith(tradieId + ':'))),
        }))
        clearPhotos(removed)
      },

      syncQueue: async (retryPaused = false) => {
        const tradieId = TokenStorage.getTradieId()
        const token = TokenStorage.getAccessToken()
        if (!tradieId || !token) return { success: false, syncedCount: 0 }

        if (!get().queue.some(item => item.tradieId === tradieId)) return { success: true, syncedCount: 0 }
        const auth = useAuthStore.getState()
        if (retryPaused && !auth.profileContextCurrent && auth.profileNotice !== 'writePaused') {
          await auth.refreshProfileContext()
        }
        const { profileContext, profileContextCurrent, profileNotice } = useAuthStore.getState()
        if (TokenStorage.getAccessToken() !== token || profileContext?.account.id !== tradieId ||
            auth.profileContext?.activeProfile.id !== profileContext.activeProfile.id ||
            !profileContextCurrent || profileNotice === 'writePaused') {
          return { success: false, syncedCount: 0 }
        }

        const { id: profileId, orgId } = profileContext.activeProfile
        const scope = aliasKey(tradieId, orgId, profileId, '')
        if (activeSync?.token === token && activeSync.scope === scope) return activeSync.result
        const belongs = (item: QueueItem) => item.tradieId === tradieId && item.orgId === orgId && item.profileId === profileId
        const current = () => {
          const state = useAuthStore.getState()
          return TokenStorage.getAccessToken() === token && state.profileContextCurrent && state.profileNotice !== 'writePaused' &&
            state.profileContext?.account.id === tradieId && state.profileContext.activeProfile.id === profileId &&
            state.profileContext.activeProfile.orgId === orgId
        }
        // Core orders writes inside one request. Carry any unresolved prerequisites across requests.
        const reviewJobs = new Set<string>()
        const blockedStatuses = new Set<string>()
        const pendingCompletions = new Set<string>()
        const blockedInvoices = new Set<string>()
        const holdDependents = ({ action, payload }: QueueItem) => {
          if (action === 'UPDATE_STATUS') blockedStatuses.add(payload.jobId)
          if (action === 'UPDATE_STATUS' && payload.status === 'COMPLETED') pendingCompletions.add(payload.jobId)
          if (action === 'CREATE_INVOICE' || action === 'SAVE_SIGNATURE') blockedInvoices.add(payload.invoiceId)
        }
        // Older queues may have no version. Never infer it from the phone clock or the latest GET.
        if (get().queue.some(item => belongs(item) && needsStatusReview(item) && !item.statusConflict)) {
          set(state => ({ queue: state.queue.map(item => belongs(item) && needsStatusReview(item)
            ? { ...item, statusConflict: true } : item) }))
        }
        const heldAtStart = new Set<string>()
        const queue = get().queue.filter(item => {
          if (!belongs(item) || item.noteConflict || item.cashTimeReview) return false
          if (item.requiresCompletion || item.statusConflict ||
              (item.action === 'UPDATE_STATUS' && heldAtStart.has(item.payload.jobId))) {
            if (item.action === 'UPDATE_STATUS') heldAtStart.add(item.payload.jobId)
            if (item.statusConflict || item.requiresCompletion) reviewJobs.add(item.payload.jobId)
            holdDependents(item)
            return false
          }
          if (retryPaused || (item.retryCount ?? 0) < MAX_RETRIES) return true
          if (item.action === 'UPDATE_STATUS') heldAtStart.add(item.payload.jobId)
          holdDependents(item)
          return false
        })
        blockedStatuses.clear()
        if (queue.length === 0 && !reviewJobs.size) return { success: !get().queue.some(belongs), syncedCount: 0 }

        const result = (async () => {
          const separate = (item: QueueItem) => item.action === 'CREATE_EXPENSE' || item.action === 'ADD_JOB_PHOTO'
          const headers = { Authorization: `Bearer ${token}`, 'X-Expected-Profile-Id': profileId }
          const succeeded = new Set<string>()
          const failed = new Set<string>()
          const reviewStatus = new Set<string>()
          const reviewCash = new Set<string>()
          // A later edit has a new ID. Advance its baseline only if Core accepted this exact text.
          const noteResults = new Map<string, string | null>()
          const ids: Record<string, string> = {}
          const key = (id: string) => aliasKey(tradieId, orgId, profileId, id)
          const resolve = (id: string) => ids[key(id)] ?? id
          const permanent = (error: unknown) => error instanceof ApiError && !!error.status &&
            error.status >= 400 && error.status < 500 &&
            ![401, 403, 408, 429].includes(error.status) && error.code !== 'PROFILE_ENDED'
          for (const chunk of syncBatches(queue.filter(item => !separate(item)))) {
            if (!current()) break
            const batch = chunk.filter(item => {
              if (item.action === 'UPDATE_STATUS' && blockedStatuses.has(item.payload.jobId)) {
                holdDependents(item)
                return false
              }
              if (item.action === 'CREATE_INVOICE') {
                if (!pendingCompletions.has(item.payload.jobId)) return true
                holdDependents(item)
                return false
              }
              return !item.payload.invoiceId || !blockedInvoices.has(item.payload.invoiceId)
            })
            if (!batch.length) continue
            let response
            try {
              response = await api.post<unknown, SyncResponse>('/sync', {
                orgId,
                profileId,
                queue: batch.map((item) => ({
                  action: item.action,
                  payload: {
                    ...remap(item.payload, resolve),
                    timestamp: item.payload?.timestamp ?? item.timestamp,
                    localOperationId: item.id,
                  },
                  idempotencyKey: item.idempotencyKey,
                })),
              }, { headers })
            } catch (error) {
              if (permanent(error)) batch.forEach(item => failed.add(item.id))
              break
            }
            if (!current() || !response?.success || response.data?.results?.length !== batch.length) break
            batch.forEach((item, index) => {
              const row = response.data?.results?.[index]
              if (row?.action && row.action !== item.action) return
              if (row?.error === 'CASH_TIME_REVIEW' && (item.action === 'RECORD_CASH_PAYMENT' ||
                  (item.action === 'PAY_INVOICE' && item.payload.paymentMethod === 'CASH'))) {
                reviewCash.add(item.id)
                return
              }
              if (item.action === 'UPDATE_NOTES' && row?.error === 'NOTES_CONFLICT') {
                noteResults.set(item.payload.jobId, null)
                return
              }
              if (row?.status === 'SKIPPED' && row.error === 'Waiting for earlier change') return
              if (item.action === 'UPDATE_STATUS' && row?.status !== 'SUCCESS' && row?.error &&
                  row.error !== 'SYNC_FAILED') {
                reviewStatus.add(item.id)
                reviewJobs.add(item.payload.jobId)
                return
              }
              if (row?.status !== 'SUCCESS' && !(row?.status === 'SKIPPED' && row.error === 'Already processed')) {
                failed.add(item.id)
                return
              }
              const temporary = item.action === 'CREATE_JOB' ? item.payload.id :
                item.action === 'CREATE_INVOICE' ? item.payload.invoiceId : undefined
              if (typeof temporary === 'string' && temporary.startsWith('local-') && !row.serverId) return
              if (temporary && row.serverId) ids[key(temporary)] = row.serverId
              if (item.action === 'UPDATE_NOTES') noteResults.set(item.payload.jobId, item.payload.notes)
              succeeded.add(item.id)
            })
            for (const item of batch) if (!succeeded.has(item.id)) holdDependents(item)
          }
          for (const item of queue.filter(separate)) {
            if (!current()) break
            if (!get().queue.some(row => row.id === item.id && belongs(row))) continue
            try {
              const payload = remap(item.payload, resolve)
              if (payload.jobId?.startsWith('local-job-')) continue
              const options = { ...headers, 'Idempotency-Key': item.idempotencyKey }
              if (item.action === 'ADD_JOB_PHOTO') await replayJobPhoto(item, payload.jobId, options)
              else await replayExpense(payload, options)
              succeeded.add(item.id)
            } catch (error) {
              if (permanent(error)) failed.add(item.id)
            }
          }

          // Persist the aliases, acknowledgements and dependent IDs together. A crash
          // before this write replays the original idempotency keys on reconnect.
          if (!get().queue.some(belongs)) return { success: false, syncedCount: 0 }
          set(state => ({
            aliases: { ...state.aliases, ...ids },
            queue: state.queue.flatMap(item => {
              if (item.tradieId !== tradieId || item.orgId !== orgId || item.profileId !== profileId) return [item]
              if (succeeded.has(item.id)) return []
              const payload = remap(item.payload, resolve)
              const saved = item.action === 'UPDATE_NOTES' ? noteResults.get(item.payload.jobId) : undefined
              if (typeof saved === 'string') payload.baseNotes = saved
              return [{
                ...item, payload,
                ...(reviewStatus.has(item.id) && { statusConflict: true }),
                ...(saved === null && { noteConflict: true }),
                ...(reviewCash.has(item.id) && { cashTimeReview: true }),
                ...(failed.has(item.id) && { retryCount: Math.min(MAX_RETRIES, (item.retryCount ?? 0) + 1) }),
              }]
            }),
          }))
          clearPhotos(queue.filter(item => succeeded.has(item.id)))
          for (const id of reviewJobs) {
            const jobId = resolve(id)
            if (!current() || !jobId || jobId.startsWith('local-')) continue
            const owner = snapshotOwner()
            try {
              const fresh = await api.get<unknown, { success: boolean; data: { id: string; version: number; status: string } }>(
                '/jobs/' + jobId, { headers })
              if (!current() || !fresh?.success || fresh.data?.id !== jobId) continue
              saveSnapshot(owner, 'job:' + jobId, fresh.data)
              const item = get().queue.find(row => belongs(row) && row.payload.jobId === jobId &&
                (row.statusConflict || row.requiresCompletion))
              if (item && get().reviewStatus(item, fresh.data, 'refresh')) succeeded.add(item.id)
            } catch {
              // No authoritative read. Keep the draft for the next visit.
            }
          }
          return { success: current() && !get().queue.some(belongs), syncedCount: succeeded.size }
        })()
        activeSync = { token, scope, result }
        useSyncActivity.setState({ scope })
        try {
          return await result
        } finally {
          if (activeSync?.result === result) {
            activeSync = undefined
            useSyncActivity.setState({ scope: null })
          }
        }
      },
    }),
    {
      name: 'offline-queue-storage',
      storage: createJSONStorage(() => zustandStorage),
    }
  )
)

export function useOfflineQueue() {
  const store = useOfflineQueueStore()
  const { tradieId, profileContext } = useAuthStore()
  const profile = profileContext?.activeProfile
  const syncing = useSyncActivity(state => !!tradieId && !!profile &&
    state.scope === aliasKey(tradieId, profile.orgId, profile.id, ''))
  const queue = useMemo(() => store.queue.filter(item => !!tradieId && !!profile &&
    item.tradieId === tradieId && item.orgId === profile.orgId && item.profileId === profile.id),
  [tradieId, profile, store.queue])
  return {
    ...store, queue, syncing,
    resolveId: (id: string) => tradieId && profile
      ? store.aliases[aliasKey(tradieId, profile.orgId, profile.id, id)] ?? id : id,
    clearQueue: () => {
      const ids = new Set(queue.map(item => item.id))
      useOfflineQueueStore.setState(state => ({ queue: state.queue.filter(item => !ids.has(item.id)) }))
      clearPhotos(queue)
    },
  }
}
