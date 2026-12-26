import React from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { makeStyles, useTheme } from '../../theme'
import { AppText } from './AppText'
import { Icon, type IconName } from './Icon'

export interface TabItem {
  key: string
  label: string
  icon: IconName
  /** Unread count read out to screen readers and shown as a dot */
  badgeCount?: number
}

export interface BottomTabBarProps {
  floating?: boolean
  items: TabItem[]
  activeKey: string
  onSelect: (key: string) => void
}

/** Default tabs from the design: Today, Jobs, Invoices, Profile. */
export const DEFAULT_TABS: TabItem[] = [
  { key: 'today', label: 'Today', icon: 'home' },
  { key: 'jobs', label: 'Jobs', icon: 'briefcase' },
  { key: 'invoices', label: 'Invoices', icon: 'receipt' },
  { key: 'profile', label: 'Profile', icon: 'user' },
]

/**
 * Presentational bottom tab bar. Active tab uses a soft brand pill behind the icon
 * plus brand-green icon & bold label so the current destination is unmistakable.
 */
export function BottomTabBar({ items, activeKey, onSelect, floating = false }: BottomTabBarProps) {
  const styles = useStyles()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View accessibilityRole="tablist" style={floating ? styles.dock : [styles.root, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {items.map((item) => {
        const active = item.key === activeKey
        const iconColor = active ? colors.ctaTintText : colors.textSubtle
        const labelColor = active ? colors.accentText : colors.textSubtle
        const badge = item.badgeCount ? `, ${item.badgeCount} new` : ''
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={`${item.label}${badge}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(item.key)}
            style={({ pressed }) => [styles.tab, floating && styles.dockTab, floating && active && styles.iconPillActive, pressed && styles.pressed]}
          >
            <View
              testID={active ? `tab-pill-${item.key}` : undefined}
              style={[styles.iconPill, floating && styles.dockIcon, !floating && active && styles.iconPillActive]}
            >
              <Icon name={item.icon} color={iconColor} />
              {item.badgeCount ? <View style={styles.badge} /> : null}
            </View>
            <AppText
              variant="micro"
              weight={active ? '600' : '500'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              align="center"
              style={{ color: labelColor }}
            >
              {item.label}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const useStyles = makeStyles((t) => ({
  root: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
    backgroundColor: t.colors.bg,
    paddingTop: 6,
  },
  dock: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 2,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.surface,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 9,
  },
  dockTab: { minHeight: 48, borderRadius: t.radius.pill, paddingHorizontal: 2, gap: 2 },
  dockIcon: { height: 24 },
  tab: {
    flex: 1,
    minHeight: t.size.tabBar,
    paddingHorizontal: t.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xs,
  },
  iconPill: {
    width: 56,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: t.colors.ctaTint,
  },
  pressed: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    top: 3,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: t.colors.accentText,
  },
}))
