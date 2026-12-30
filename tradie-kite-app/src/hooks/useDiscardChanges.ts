import { useEffect, useRef, useState } from 'react'
import { Alert, TextInput } from 'react-native'
import { usePreventRemove, type NavigationAction } from '@react-navigation/native'
import { useAppTranslation } from '../i18n'
import { snapshotOwner } from '../offline/snapshots'

export type FormNavigation = { dispatch(action: NavigationAction): void }

// Replaying the original action preserves its destination and React Navigation's
// list of routes already checked (including a parent navigator's popToTop).
export function useDiscardChanges(
  navigation: FormNavigation, form: 'job' | 'invoice' | 'quote', dirty: boolean, saving: boolean,
  closePicker?: () => void,
) {
  const { t } = useAppTranslation()
  const open = useRef(false)
  const mounted = useRef(false)
  const [owner] = useState(snapshotOwner)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  usePreventRemove((dirty || saving || !!closePicker) && owner === snapshotOwner(), ({ data }) => {
    if (owner !== snapshotOwner()) return navigation.dispatch(data.action)
    if (open.current || saving) return
    if (closePicker) return closePicker()
    open.current = true
    const input = TextInput.State.currentlyFocusedInput()
    const keep = () => {
      if (!open.current) return
      open.current = false
      if (mounted.current && owner === snapshotOwner()) input?.focus()
    }
    Alert.alert(t('leaveForm.title'), t(form === 'quote' ? 'fieldEditor.leaveQuote' : `leaveForm.${form}`), [
      { text: t('leaveForm.keep'), style: 'cancel', onPress: keep },
      { text: t('leaveForm.discard'), style: 'destructive', onPress: () => {
        if (!open.current || !mounted.current || owner !== snapshotOwner()) return
        open.current = false
        navigation.dispatch(data.action)
      } },
    ], { cancelable: true, onDismiss: keep })
  })
}
