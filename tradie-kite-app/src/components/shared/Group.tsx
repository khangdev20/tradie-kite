import React from 'react'
import { View, type ViewProps } from 'react-native'
import { Icon, makeStyles, useTheme, type IconName } from '@tradiemate/ui-native'

type GroupProps = React.PropsWithChildren<Pick<ViewProps, 'style' | 'onLayout'> & {
  tone?: 'surface' | 'tint' | 'soft'
  spaced?: boolean
  flush?: boolean
}>

/** Visual grouping only. Each child retains its own focus and accessibility actions. */
export function Group({ children, tone = 'surface', spaced, flush, style, onLayout }: GroupProps) {
  const styles = useStyles()
  return (
    <View
      onLayout={onLayout}
      style={[styles.group, styles[tone], !flush && styles.inset, spaced && styles.spaced, style]}
    >
      {children}
    </View>
  )
}

export function SectionIcon({ name, children, fill }: React.PropsWithChildren<{ name: IconName; fill?: boolean }>) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.row}>
      <Icon name={name} size={19} color={colors.accentText} />
      <View style={fill ? styles.fill : styles.copy}>{children}</View>
    </View>
  )
}

const useStyles = makeStyles(t => ({
  group: { borderRadius: t.radius.card },
  inset: { paddingVertical: t.space.sm, paddingHorizontal: t.space.sm },
  spaced: { gap: t.space.sm },
  surface: { borderWidth: 1, borderColor: t.colors.hairline, backgroundColor: t.colors.surface },
  tint: { backgroundColor: t.colors.ctaTint },
  soft: { backgroundColor: t.colors.fill },
  row: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  copy: { flexShrink: 1 },
  fill: { flex: 1 },
}))
