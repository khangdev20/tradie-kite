import { useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** The same geometry drives the floating tab bar and the last scrollable row. */
export function useDockLayout() {
  const { width, fontScale } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const height = Math.max(64, 44 + Math.ceil(16 * Math.min(fontScale, 2)))
  const bottom = insets.bottom + 8
  const margin = width < 360 ? 12 : 20
  return {
    height,
    bottom,
    left: insets.left + margin,
    right: insets.right + margin,
    paddingBottom: height + bottom + 16,
  }
}
