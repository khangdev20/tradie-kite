import React from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Icon } from './Icon'

export interface Stat {
  value: string
  label: string
  /** Optional accent emphasis for actionable counts (e.g. pending invoices). */
  tone?: 'default' | 'accent'
  /** Optional tap handler to turn the metric cell into a shortcut button. */
  onPress?: () => void
  accessibilityHint?: string
}

export interface StatStripProps {
  items: Stat[]
  /** 'valueFirst' (Today: "3 / Jobs") or 'labelFirst' (Earnings: "Jobs / 9") */
  order?: 'valueFirst' | 'labelFirst'
  style?: StyleProp<ViewStyle>
}

/** Row of 2–4 figures between hairlines, split by vertical hairlines. */
export function StatStrip({ items, order = 'valueFirst', style }: StatStripProps) {
  const styles = useStyles()
  const { colors } = useTheme()

  return (
    <View style={[styles.root, style]}>
      {items.map((item, i) => {
        const valueTone = item.tone === 'accent' ? 'accent' : 'default'
        const cellStyle = [
          styles.cell,
          i > 0 && styles.cellDivider,
        ]
        const labelNode = (
          <View style={styles.labelRow}>
            <AppText
              variant={order === 'labelFirst' ? 'label' : 'caption'}
              tone="muted"
              align="center"
              numberOfLines={1}
            >
              {item.label}
            </AppText>
            {item.onPress ? (
              <Icon name="chevronRight" size={13} color={colors.textSubtle} />
            ) : null}
          </View>
        )
        const content =
          order === 'labelFirst' ? (
            <>
              {labelNode}
              <AppText
                variant="stat"
                tone={valueTone}
                align="center"
                style={styles.valueBelow}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {item.value}
              </AppText>
            </>
          ) : (
            <>
              <AppText
                variant="stat"
                tone={valueTone}
                align="center"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {item.value}
              </AppText>
              <View style={styles.labelBelow}>{labelNode}</View>
            </>
          )

        if (item.onPress) {
          return (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={`${item.label}: ${item.value}`}
              accessibilityHint={item.accessibilityHint}
              onPress={item.onPress}
              style={({ pressed }) => [...cellStyle, pressed && styles.pressed]}
            >
              {content}
            </Pressable>
          )
        }

        return (
          <View
            key={item.label}
            accessible
            accessibilityLabel={`${item.label}: ${item.value}`}
            style={cellStyle}
          >
            {content}
          </View>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    paddingVertical: t.space.m,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: t.colors.hairline,
  },
  // Equal-width centered columns so dividers sit symmetrically (50/50 or 33/33/33)
  // and numbers never look crooked or vertically shifted between interactive and static cells.
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: t.size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.s,
  },
  cellDivider: { borderLeftWidth: 1, borderLeftColor: t.colors.hairline },
  valueBelow: { marginTop: 2 },
  labelBelow: { marginTop: 2 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.65 },
}))
