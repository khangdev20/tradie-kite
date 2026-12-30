import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { usePreventRemove } from '@react-navigation/native'
import type { FormNavigation } from '../../hooks/useDiscardChanges'
import { useOfflineQueueStore } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import api, { ApiError } from '../../services/apiService'
import { snapshotOwner } from '../../offline/snapshots'
import { useAuthStore } from '../../store/auth.store'

// Only drafts with an account, organisation and profile can survive a screen pop.
// A refused or interrupted write stays in memory. Only a confirmed conflict
// belongs in the paused queue, where it can survive closing the app.
type Draft = { value: string; online: boolean; baseNotes?: string }
const drafts = new Map<string, Draft>()
useAuthStore.subscribe?.((state, previous) => {
  if (!state.isAuthenticated || state.tradieId !== previous.tradieId) drafts.clear()
})

// A queued CREATE_JOB can sync while its note could not be queued. Resolve either
// ID against this profile's aliases, looking only at drafts still in memory.
function draftKey(owner: string | undefined, jobId: string) {
  const prefix = owner + ':'
  if (!owner || !drafts.size) return prefix + jobId
  const aliases = useOfflineQueueStore?.getState?.().aliases
  const scope = owner.replace(/^snapshot:/, '')
  const resolved = aliases?.[scope + jobId] ?? jobId
  if (drafts.has(prefix + resolved)) return prefix + resolved
  for (const key of drafts.keys()) {
    if (key.startsWith(prefix + 'local-job-') && aliases?.[scope + key.slice(prefix.length)] === resolved) return key
  }
  return prefix + resolved
}

export function hasUnsavedNotes(jobId: string) {
  return drafts.has(draftKey(snapshotOwner(), jobId))
}

type Editor = {
  key: string
  baseNotes?: string
  draft?: Draft
  timer?: ReturnType<typeof setTimeout>
  saving?: Promise<boolean>
  mounted: boolean
}

export async function patchJobNotes(jobId: string, profileId: string, notes: string, baseNotes?: string) {
  const response = await api.patch('/jobs/' + jobId + '/notes', { notes, baseNotes }, {
    headers: { 'X-Expected-Profile-Id': profileId },
  })
  const saved = response.data
  return saved?.id === jobId && (saved.notes === null ? '' : saved.notes) === notes
}

type Enqueue = (notes: string, baseNotes?: string, conflict?: boolean) => boolean

export function useJobNotes(jobId: string, online: boolean, enqueue: Enqueue, onSaved?: (notes: string) => void) {
  const profileId = useAuthStore(state => state.profileContext?.activeProfile?.id)
  const owner = snapshotOwner()
  const editor = useMemo<Editor>(() => {
    const key = draftKey(owner, jobId)
    return { key, draft: owner ? drafts.get(key) : undefined, mounted: true }
  }, [jobId, owner])
  const key = editor.key
  const [notes, setNotes] = useState(editor.draft?.value ?? '')
  const [notesSaving, setSaving] = useState(false)
  const [saveFailed, setFailed] = useState(!!editor.draft)
  const [dirty, setDirty] = useState(!!editor.draft)
  const connection = useRef({ online, enqueue, onSaved })
  connection.current = { online, enqueue, onSaved }
  useEffect(() => {
    editor.mounted = true
    setNotes(editor.draft?.value ?? '')
    setFailed(!!editor.draft)
    setDirty(!!editor.draft)
    setSaving(false)
    return () => {
      editor.mounted = false
      clearTimeout(editor.timer)
    }
  }, [editor])

  const loadNotes = useCallback((text?: string | null) => {
    if (!editor.mounted || editor.draft) return
    // null is a known empty note. Older list snapshots can omit notes entirely.
    editor.baseNotes = text === null ? '' : text
    setNotes(text ?? '')
  }, [editor])

  const clearDraft = useCallback(() => {
    clearTimeout(editor.timer)
    if (drafts.get(key) === editor.draft) drafts.delete(key)
    editor.draft = undefined
    if (editor.mounted) {
      setDirty(false)
      setFailed(false)
    }
  }, [editor, key])

  const saveNotes = useCallback((): Promise<boolean> => {
    clearTimeout(editor.timer)
    if (editor.saving) return editor.saving
    if (!editor.draft) return Promise.resolve(true)
    if (!owner || !editor.mounted || owner !== snapshotOwner()) return Promise.resolve(false)
    // Offline edits must be durable before returning. Never convert a failed online
    // request (including permission errors) into an automatic offline replay.
    if (!connection.current.online) {
      try {
        if (!editor.draft.online && connection.current.enqueue(editor.draft.value, editor.draft.baseNotes)) {
          // While an item is queued the store preserves its first base. After
          // acknowledgement the displayed text is the base for the next edit.
          editor.baseNotes = editor.draft.value
          clearDraft()
          return Promise.resolve(true)
        }
      } catch {
        // Storage may be full. Keep the exact draft and let the user retry.
      }
      setFailed(true)
      return Promise.resolve(false)
    }
    setSaving(true)
    const flush = async () => {
      while (editor.draft) {
        const draft = editor.draft
        if (!profileId || owner !== snapshotOwner() || !editor.mounted || !connection.current.online) return false
        try {
          if (!await patchJobNotes(jobId, profileId, draft.value, draft.baseNotes)) return false
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 409 && error.code === 'NOTES_CONFLICT') ||
              owner !== snapshotOwner() || !editor.mounted) return false
          const latest = editor.draft
          if (!connection.current.enqueue(latest.value, latest.baseNotes, true)) return false
          clearDraft()
          return true
        }
        if (owner !== snapshotOwner() || !editor.mounted) return false
        editor.baseNotes = draft.value
        connection.current.onSaved?.(draft.value)
        // Even an empty note is a new revision. An older response must not clear it.
        if (editor.draft === draft) clearDraft()
        else editor.draft.baseNotes = draft.value
      }
      return true
    }
    editor.saving = flush().catch(() => false).finally(() => {
      editor.saving = undefined
      if (editor.mounted) {
        setSaving(false)
        setFailed(!!editor.draft)
      }
    })
    return editor.saving
  }, [editor, clearDraft, jobId, owner, profileId])

  function handleNotesChange(text: string) {
    if (owner !== snapshotOwner() || !editor.mounted) return
    setNotes(text)
    setFailed(false)
    clearTimeout(editor.timer)
    editor.draft = { value: text, online, baseNotes: editor.draft ? editor.draft.baseNotes : editor.baseNotes }
    if (owner) drafts.set(key, editor.draft)
    setDirty(true)
    if (online) editor.timer = setTimeout(saveNotes, 1500)
    else saveNotes()
  }

  return { notes, notesSaving, saveFailed, handleNotesChange, loadNotes, saveNotes, dirty, clearDraft, owner }
}

export function useJobNotesExit(navigation: FormNavigation, state: ReturnType<typeof useJobNotes>) {
  const { t } = useAppTranslation()
  const { owner, dirty, saveNotes, clearDraft, notesSaving, saveFailed } = state
  const leaving = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [clearDraft])
  usePreventRemove(dirty || notesSaving, async ({ data }) => {
    if (owner !== snapshotOwner()) return navigation.dispatch(data.action)
    if (leaving.current) return
    leaving.current = true
    const active = () => leaving.current && mounted.current && owner === snapshotOwner()
    const stay = () => { leaving.current = false }
    const leave = () => {
      if (!active()) return
      stay()
      navigation.dispatch(data.action)
    }
    if ((!saveFailed || notesSaving) && await saveNotes()) return leave()
    if (!active()) return
    const keep = { text: t('leaveForm.keep'), style: 'cancel' as const, onPress: stay }
    Alert.alert(t('fieldEditor.keepTitle'), t(owner ? 'fieldEditor.keepMessage' : 'fieldEditor.writeFailed'), [
      keep,
      ...(owner ? [{ text: t('fieldEditor.keepDraft'), onPress: leave }] : []),
      { text: t('leaveForm.discard'), style: 'destructive', onPress: () => {
        if (!active()) return
        Alert.alert(t('fieldEditor.discardNote'), t('fieldEditor.confirmDiscard'), [
          keep,
          { text: t('leaveForm.discard'), style: 'destructive', onPress: () => {
            if (!active()) return
            clearDraft()
            leave()
          } },
        ])
      } },
    ])
  })
}
