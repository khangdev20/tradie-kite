import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert } from 'react-native'
import api from '../../services/apiService'
import { snapshotOwner } from '../../offline/snapshots'
import { useAuthStore } from '../../store/auth.store'

// Only a dirty marker is shared across navigation stacks, never note content.
const unsaved = new Set<string>()
export function hasUnsavedNotes(jobId: string) {
  return unsaved.has(snapshotOwner() + ':' + jobId)
}

type Editor = {
  key: string
  value?: string
  timer?: ReturnType<typeof setTimeout>
  saving?: Promise<boolean>
  mounted: boolean
}

export function useJobNotes(jobId: string, online: boolean, enqueue: (notes: string) => boolean) {
  const profileId = useAuthStore(state => state.profileContext?.activeProfile?.id)
  const owner = snapshotOwner()
  const key = owner + ':' + jobId
  const editor = useMemo<Editor>(() => ({ key, mounted: true }), [key])
  const [notes, setNotes] = useState('')
  const [notesSaving, setSaving] = useState(false)
  const [saveFailed, setFailed] = useState(false)
  useEffect(() => {
    editor.mounted = true
    setNotes('')
    setFailed(false)
    setSaving(false)
    return () => {
      editor.mounted = false
      clearTimeout(editor.timer)
      if (!editor.saving) unsaved.delete(editor.key)
    }
  }, [editor])

  const loadNotes = useCallback((text: string) => {
    if (editor.mounted && editor.value === undefined) setNotes(text)
  }, [editor])

  const saveNotes = useCallback((): Promise<boolean> => {
    clearTimeout(editor.timer)
    if (editor.saving) return editor.saving
    if (editor.value === undefined) return Promise.resolve(true)
    if (!online || !editor.mounted || owner !== snapshotOwner()) return Promise.resolve(false)
    setSaving(true)
    const flush = async () => {
      while (editor.value !== undefined) {
        const text = editor.value
        if (owner !== snapshotOwner()) return false
        const response = await api.patch('/jobs/' + jobId + '/notes', { notes: text }, {
          headers: profileId ? { 'X-Expected-Profile-Id': profileId } : undefined,
        })
        if (owner !== snapshotOwner() || response.data?.notes !== text) return false
        // A newer edit can arrive between the request and response. Only save the newest.
        if (editor.value === text) editor.value = undefined
      }
      unsaved.delete(key)
      return true
    }
    editor.saving = flush().catch(() => false).finally(() => {
      editor.saving = undefined
      if (editor.mounted) {
        setSaving(false)
        setFailed(editor.value !== undefined)
      } else unsaved.delete(key)
    })
    return editor.saving
  }, [editor, key, online, jobId, owner, profileId])

  function handleNotesChange(text: string) {
    setNotes(text)
    setFailed(false)
    clearTimeout(editor.timer)
    editor.value = text
    unsaved.add(key)
    if (!online) {
      if (enqueue(text)) {
        editor.value = undefined
        unsaved.delete(key)
      } else {
        setFailed(true)
        Alert.alert('Notes not saved', 'Open your organisation profile before updating notes offline.')
      }
      return
    }
    editor.timer = setTimeout(saveNotes, 1500)
  }

  return { notes, notesSaving, saveFailed, handleNotesChange, loadNotes, saveNotes }
}
