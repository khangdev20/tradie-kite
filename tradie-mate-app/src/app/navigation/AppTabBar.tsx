import React from 'react'
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { getFocusedRouteNameFromRoute } from '@react-navigation/native'
import { Platform, StyleSheet, UIManager, View } from 'react-native'
import { useDockLayout } from '../../hooks/useDockLayout'
import { BottomTabBar, useTheme, type IconName, type TabItem, type BottomTabBarProps as DockProps } from '@tradiemate/ui-native'
import { HomeIndicatorSpace } from '../../components/shared/HomeIndicatorSpace'

const TAB_META: Record<string, { label: string; icon: IconName }> = {
  Today: { label: 'Today', icon: 'home' },
  Jobs: { label: 'Jobs', icon: 'briefcase' },
  Invoices: { label: 'Invoices', icon: 'receipt' },
  Profile: { label: 'Profile', icon: 'user' },
}

/** The only screens that show the tab bar. */
const TAB_ROOTS = new Set(['Dashboard', 'JobList', 'InvoiceList', 'ProfileMain'])

/**
 * Only screens without their own footer belong here. Screens with conditional
 * actions render HomeIndicatorSpace in place of ScreenFooter when needed.
 */
const NEEDS_BOTTOM_SPACE = new Set([
  'Notifications', 'Calendar', 'Knockoff', 'Quote',
  'SyncHealth', 'Earnings', 'Team', 'Customers', 'Reviews',
  'Supplies', 'Integrations', 'Language', 'TaxReport',
  'BillingPlan', 'DesignCatalog',
])

export function renderTabBar({ state, navigation }: BottomTabBarProps) {
  const active = state.routes[state.index]
  // Undefined until the tab's stack has rendered, which is when it is on its root.
  const screen = getFocusedRouteNameFromRoute(active)
  if (screen && !TAB_ROOTS.has(screen)) {
    return NEEDS_BOTTOM_SPACE.has(screen) ? <HomeIndicatorSpace /> : null
  }

  const items: TabItem[] = state.routes.map((route) => {
    const meta = TAB_META[route.name] ?? { label: route.name, icon: 'home' as IconName }
    return { key: route.key, label: meta.label, icon: meta.icon }
  })
  return (
    <FloatingDock
      items={items}
      activeKey={active.key}
      onSelect={(key) => {
        const route = state.routes.find((r) => r.key === key)
        if (!route) return
        // tabPress lets a stack that is already focused return to its root.
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
        if (route.key !== active.key && !event.defaultPrevented) navigation.navigate(route.name, route.params)
      }}
    />
  )
}

// Older installed iOS binaries can still render the JS dock during development.
const GlassDock = Platform.OS === 'ios' && UIManager.hasViewManagerConfig('TMGlassDock')
  ? (require('../../native/TMGlassDockNativeComponent') as typeof import('../../native/TMGlassDockNativeComponent')).default
  : null

const styles = StyleSheet.create({ overlay: { position: 'absolute' } })

function FloatingDock({ items, activeKey, onSelect }: DockProps) {
  const { colors, scheme } = useTheme()
  const { bottom, height, left, right } = useDockLayout()
  return (
    <View pointerEvents="box-none" style={[styles.overlay, { bottom, height, left, right }]}>
      {GlassDock ? (
        <GlassDock
          style={{ height }}
          configuration={JSON.stringify({
            items, activeKey, dark: scheme === 'dark', accent: colors.accentText,
            muted: colors.textMuted, tint: colors.ctaTint, surface: colors.surface,
          })}
          onTabSelect={event => onSelect(event.nativeEvent.routeKey)}
        />
      ) : (
        <BottomTabBar items={items} activeKey={activeKey} onSelect={onSelect} floating />
      )}
    </View>
  )
}
