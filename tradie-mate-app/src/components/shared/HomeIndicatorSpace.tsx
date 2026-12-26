import React from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '@tradiemate/ui-native'

/** Reserve the bottom inset only when neither ScreenFooter nor the tab bar is visible. */
export function HomeIndicatorSpace() {
  const { bottom } = useSafeAreaInsets()
  const { colors } = useTheme()
  return <View style={{ height: bottom, backgroundColor: colors.bg }} />
}
