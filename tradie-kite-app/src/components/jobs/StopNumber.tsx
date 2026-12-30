import React from 'react'
import { View } from 'react-native'
import { AppText, makeStyles } from '@tradiemate/ui-native'

export const STOP_SIZE = 24

export function StopNumber({ number, current = false, muted = false }: {
  number: number
  current?: boolean
  muted?: boolean
}) {
  const styles = useStyles()
  const labelStyle = current ? styles.currentText : muted ? styles.mutedText : styles.text
  return (
    <View
      style={[styles.circle, muted && styles.muted, current && styles.current]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText variant="caption" weight="600" tabular style={labelStyle}>
        {number}
      </AppText>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  circle: {
    minWidth: STOP_SIZE, minHeight: STOP_SIZE, paddingHorizontal: 4, borderRadius: t.radius.pill,
    backgroundColor: t.colors.accent, justifyContent: 'center', alignItems: 'center',
  },
  current: { backgroundColor: t.colors.text },
  muted: { backgroundColor: t.colors.fillSoft },
  mutedText: { color: t.colors.textMuted },
  text: { color: t.colors.onAccent },
  currentText: { color: t.colors.bg },
}))
