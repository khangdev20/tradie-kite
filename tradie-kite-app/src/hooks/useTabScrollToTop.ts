import { useEffect, type RefObject } from 'react'
import type { ScrollableHandle } from '@tradiemate/ui-native'

/**
 * Scrolls the tab root's ScrollView/FlatList back to the top when the user taps
 * the already-active bottom tab. Safe when navigation is mocked in tests.
 */
export function useTabScrollToTop(
  navigation: any,
  ref: RefObject<ScrollableHandle | null>,
  scrollToTop: (target: ScrollableHandle | null | undefined) => void,
) {
  useEffect(() => {
    const parent = navigation?.getParent?.()
    if (!parent?.addListener) return
    return parent.addListener('tabPress', () => {
      if (navigation?.isFocused?.() === false) return
      scrollToTop(ref.current)
    })
  }, [navigation, ref, scrollToTop])
}
