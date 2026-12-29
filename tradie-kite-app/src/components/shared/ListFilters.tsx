import React from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AppText, makeStyles } from '@tradiemate/ui-native'

interface Props<T extends string> {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  accessibilityLabel: string
}

/** Scroll the filters instead of truncating labels or pushing search results under the keyboard. */
export function ListFilters<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const styles = useStyles()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {options.map((option) => {
          const selected = option.value === value
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [styles.target, pressed && styles.pressed]}
            >
              <View style={[styles.pill, selected && styles.selected]}>
                <AppText variant="label" weight="500" tone={selected ? 'onInverse' : 'default'}>
                  {option.label}
                </AppText>
              </View>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.space.s },
  target: { minWidth: 48, minHeight: 48, justifyContent: 'center' },
  pill: {
    backgroundColor: t.colors.fill,
    paddingHorizontal: t.space.sm,
    paddingVertical: t.space.s,
    borderRadius: t.radius.pill,
    alignItems: 'center',
  },
  selected: { backgroundColor: t.colors.inverse },
  pressed: { opacity: 0.75 },
}))
