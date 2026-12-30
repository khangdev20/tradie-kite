import React from 'react'
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, Icon, makeStyles, useHaptics, useTheme, type IconName } from '@tradiemate/ui-native'

export interface InvoiceAction {
  buttonRef?: React.Ref<View>
  label: string
  icon: IconName
  accessibilityLabel?: string
  accessibilityHint?: string
  disabled?: boolean
  loading?: boolean
  onPress: () => void
}

export function InvoiceShortcuts({ actions, compact = false }: { actions: InvoiceAction[]; compact?: boolean }) {
  const styles = useStyles()
  const { colors, size } = useTheme()
  const { triggerLight } = useHaptics()
  const { width, fontScale } = useWindowDimensions()
  const available = (width - size.screenPadding * 2) / fontScale
  const threeAcross = compact && actions.length === 3 && available >= 336
  const columns = available >= actions.length * 82 ? actions.length : available >= 190 ? 2 : 1

  return (
    <View style={compact ? styles.buttons : styles.grid}>
      {actions.map(
        ({ label, icon, accessibilityHint, accessibilityLabel, disabled, loading, onPress, buttonRef }) => (
          <Pressable
            ref={buttonRef}
            key={label}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
            disabled={disabled || loading}
            onPress={() => {
              triggerLight()
              onPress()
            }}
            style={({ pressed }) => [
              styles.shortcut,
              compact ? [styles.button, threeAcross ? styles.third : { flexBasis: 144 * fontScale }] : { width: `${100 / columns}%` },
              !compact && columns === 1 && styles.horizontal,
              pressed && styles.pressed,
            ]}
          >
            <View style={[!compact && styles.circle, !compact && disabled && styles.disabled]}>
              {loading ? (
                <ActivityIndicator color={colors.ctaTintText} />
              ) : (
                <Icon name={icon} size={threeAcross ? 16 : compact ? 20 : 24} color={disabled ? colors.textMuted : colors.ctaTintText} />
              )}
            </View>
            <AppText
              variant={threeAcross ? 'caption' : 'label'}
              weight={compact ? '600' : '500'}
              tone={disabled ? 'muted' : compact ? 'ctaTint' : 'default'}
              align={!compact && columns === 1 ? 'left' : 'center'}
              style={styles.label}
            >
              {label}
            </AppText>
          </Pressable>
        ),
      )}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  button: {
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    justifyContent: 'center',
    padding: t.space.s,
    gap: t.space.s,
    backgroundColor: t.colors.ctaTint,
    borderRadius: t.radius.control,
  },
  third: { flexBasis: 0, gap: t.space.xs, paddingHorizontal: t.space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: t.space.sm },
  shortcut: { alignItems: 'center', gap: t.space.xs, minHeight: 48, paddingHorizontal: t.space.xxs },
  horizontal: { flexDirection: 'row', gap: t.space.sm },
  circle: {
    width: 48,
    height: 48,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.ctaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flexShrink: 1 },
  disabled: { backgroundColor: t.colors.fill },
  pressed: { opacity: 0.7 },
}))
