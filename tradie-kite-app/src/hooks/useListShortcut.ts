import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import type { ListShortcut } from '../app/navigation/types'

type ListNavigation = {
  setParams(params: { shortcut: undefined; owner: undefined }): void
  isFocused?(): boolean
}

// A shortcut resets only its destination. A normal tab switch carries no intent.
export function useListShortcut<T extends string>(
  navigation: ListNavigation,
  params: ListShortcut<T> | undefined,
  read: { owner: string; pending: boolean; failed: boolean },
  apply: (shortcut?: T) => void | false,
  result: string,
) {
  const owner = useRef(read.owner)
  const consumed = useRef<ListShortcut<T> | undefined>(undefined)
  const [announce, setAnnounce] = useState(false)
  useLayoutEffect(() => {
    if (owner.current !== read.owner) {
      owner.current = read.owner
      setAnnounce(false)
      apply()
    }
    if (!params?.shortcut || consumed.current === params) return
    consumed.current = params
    navigation.setParams({ shortcut: undefined, owner: undefined })
    if (params.owner !== read.owner) return
    // A shortcut that still needs an asynchronous choice announces its own final result.
    setAnnounce(apply(params.shortcut) !== false)
  }, [params, read.owner, apply, navigation])
  useEffect(() => {
    if (!announce || read.pending) return
    if (!read.failed && navigation.isFocused?.() !== false) AccessibilityInfo.announceForAccessibility(result)
    setAnnounce(false)
  }, [announce, read.pending, read.failed, result, navigation])
}
