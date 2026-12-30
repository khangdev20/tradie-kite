import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { usePreventRemove } from '@react-navigation/native'
import type { FormNavigation } from '../../hooks/useDiscardChanges'
import { useOfflineQueueStore } from '../../hooks/useOfflineQueue'
import { useAppTranslation } from '../../i18n'
import api from '../../services/apiService'
import { snapshotOwner } from '../../offline/snapshots'
import { useAuthStore } from '../../store/auth.store'

// Only drafts with an account, organisation and profile can survive a screen pop.
// Never write failed online changes to storage or replay them on a different profile.
type Draft = { value: string; online: boolean }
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
  draft?: Draft
  timer?: ReturnType<typeof setTimeout>
  saving?: Promise<boolean>
  mounted: boolean
}

export function useJobNotes(jobId: string, online: boolean, enqueue: (notes: string) => boolean) {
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
  const connection = useRef({ online, enqueue })
  connection.current = { online, enqueue }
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

  const loadNotes = useCallback((text: string) => {
    if (editor.mounted && !editor.draft) setNotes(text)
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
    if (!editor.mounted || owner !== snapshotOwner()) return Promise.resolve(false)
    // Offline edits must be durable before returning. Never convert a failed online
    // request (including permission errors) into an automatic offline replay.
    if (!connection.current.online) {
      try {
        if (!editor.draft.online && connection.current.enqueue(editor.draft.value)) {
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
        if (owner !== snapshotOwner() || !editor.mounted || !connection.current.online) return false
        const response = await api.patch('/jobs/' + jobId + '/notes', { notes: draft.value }, {
          headers: profileId ? { 'X-Expected-Profile-Id': profileId } : undefined,
        })
        if (owner !== snapshotOwner() || response.data?.notes !== draft.value) return false
        // Even an empty note is a new revision. An older response must not clear it.
        if (editor.draft === draft) clearDraft()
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
    editor.draft = { value: text, online }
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
