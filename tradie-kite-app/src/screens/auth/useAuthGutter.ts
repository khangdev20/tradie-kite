import { useWindowDimensions } from 'react-native'
import { useTheme } from '@tradiemate/ui-native'

// These forms own their ScrollView so that the keyboard can resize it.
export function useAuthGutter() {
  const { width } = useWindowDimensions()
  const { space, size } = useTheme()
  return { paddingHorizontal: width < 360 ? space.m : size.screenPadding }
}
