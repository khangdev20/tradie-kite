import React from 'react'
import { AccessibilityInfo, Pressable, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Button,
  Card,
  CheckCircle,
  DEFAULT_THEME_ID,
  NavHeader,
  Screen,
  ScreenFooter,
  SectionLabel,
  SegmentedControl,
  StatusText,
  THEME_PRESETS,
  getThemeSchema,
  makeStyles,
  useHaptics,
  useScrollHeader,
  useTheme,
  type SchemePreference,
  type ThemePresetId,
} from '@tradiemate/ui-native'
import { useThemeStore } from '../../store/theme.store'

type Props = NativeStackScreenProps<ProfileStackParamList, 'Appearance'>

const MODE_OPTIONS: Array<{ value: SchemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function AppearanceScreen({ navigation }: Props) {
  const styles = useStyles()
  const { scheme: resolvedScheme } = useTheme()
  const scrollHeader = useScrollHeader()
  const { triggerLight } = useHaptics()

  const themeId = useThemeStore((s) => s.themeId)
  const schemePreference = useThemeStore((s) => s.scheme)
  const setThemeId = useThemeStore((s) => s.setThemeId)
  const setScheme = useThemeStore((s) => s.setScheme)
  const resetTheme = useThemeStore((s) => s.resetTheme)

  const activeSchema = getThemeSchema(themeId)
  const isCustom = themeId !== DEFAULT_THEME_ID || schemePreference !== 'system'

  const handleSelectScheme = (next: SchemePreference) => {
    triggerLight()
    setScheme(next)
    AccessibilityInfo.announceForAccessibility(`Colour mode set to ${next}.`)
  }

  const handleSelectTheme = (nextId: ThemePresetId) => {
    triggerLight()
    setThemeId(nextId)
    const nextSchema = getThemeSchema(nextId)
    AccessibilityInfo.announceForAccessibility(`Theme changed to ${nextSchema.name}.`)
  }

  const handleReset = () => {
    triggerLight()
    resetTheme()
    AccessibilityInfo.announceForAccessibility('Appearance reset to default.')
  }

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title="Appearance"
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
      footer={
        isCustom ? (
          <ScreenFooter divider>
            <Button
              label="Reset to default"
              variant="text"
              size="sm"
              onPress={handleReset}
            />
          </ScreenFooter>
        ) : undefined
      }
    >
      <View style={styles.section}>
        <SectionLabel label="Mode" />
        <SegmentedControl
          accessibilityLabel="Colour mode"
          options={MODE_OPTIONS}
          value={schemePreference}
          onChange={handleSelectScheme}
        />
      </View>

      <View style={styles.section}>
        <SectionLabel label="Live preview" meta={`${activeSchema.shortName} · ${resolvedScheme === 'dark' ? 'Dark' : 'Light'}`} />
        <Card tone="surface" padding="md" style={styles.previewCard}>
          <View style={styles.previewTop}>
            <AppText variant="caption" weight="600" tone="muted" tabular>
              INV-0042
            </AppText>
            <StatusText label="Paid" tone="positive" size="sm" />
          </View>
          <View style={styles.previewMiddle}>
            <View style={styles.previewText}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                Kitchen Mixer Repair
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                Fortitude Valley · Sarah Jenkins
              </AppText>
            </View>
            <AppText variant="navTitle" tabular>
              $280.50
            </AppText>
          </View>
          <View style={styles.previewFooter}>
            <View style={styles.previewAccentPill}>
              <AppText variant="caption" weight="600" style={styles.previewAccentText}>
                Active Accent
              </AppText>
            </View>
            <View style={styles.previewTintPill}>
              <AppText variant="caption" weight="600" style={styles.previewTintText}>
                Soft Tint
              </AppText>
            </View>
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionLabel label="Colour theme" meta={`${THEME_PRESETS.length} themes`} />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Colour theme"
          style={styles.themeList}
        >
          {THEME_PRESETS.map((preset) => {
            const selected = preset.id === themeId
            const swatchColors = preset.swatches[resolvedScheme]
            return (
              <Pressable
                key={preset.id}
                accessibilityRole="radio"
                accessibilityLabel={`${preset.name}, ${preset.description}`}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => handleSelectTheme(preset.id)}
                style={({ pressed }) => [
                  styles.themeCard,
                  selected && styles.themeCardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.themeTop}>
                  <View
                    style={[
                      styles.swatchStrip,
                      {
                        backgroundColor: swatchColors[0],
                        borderColor: preset.palettes[resolvedScheme].hairlineStrong,
                      },
                    ]}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  >
                    {swatchColors.map((hex, idx) => (
                      <View
                        key={`${preset.id}-${idx}`}
                        style={[
                          styles.swatchDot,
                          {
                            backgroundColor: hex,
                            borderColor: preset.palettes[resolvedScheme].hairline,
                          },
                        ]}
                      />
                    ))}
                  </View>

                  <View style={styles.themeMeta}>
                    <AppText
                      variant="bodyStrong"
                      style={selected ? styles.themeNameSelected : undefined}
                      numberOfLines={1}
                    >
                      {preset.name}
                    </AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={2}>
                      {preset.description}
                    </AppText>
                  </View>

                  <CheckCircle checked={selected} />
                </View>
              </Pressable>
            )
          })}
        </View>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingTop: t.space.m,
    paddingBottom: t.space.xxl,
    gap: t.space.l,
  },
  section: {
    gap: t.space.s,
  },
  previewCard: {
    gap: t.space.sm,
  },
  previewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewMiddle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: t.space.m,
  },
  previewText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  previewFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.s,
    paddingTop: t.space.s,
    borderTopWidth: 1,
    borderTopColor: t.colors.hairline,
  },
  previewAccentPill: {
    paddingHorizontal: t.space.sm,
    paddingVertical: 5,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.accent,
  },
  previewAccentText: {
    color: t.colors.onAccent,
  },
  previewTintPill: {
    paddingHorizontal: t.space.sm,
    paddingVertical: 5,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.ctaTint,
  },
  previewTintText: {
    color: t.colors.ctaTintText,
  },
  themeList: {
    gap: t.space.sm,
  },
  themeCard: {
    minHeight: 84,
    padding: t.space.m,
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    justifyContent: 'center',
  },
  themeCardSelected: {
    backgroundColor: t.colors.ctaTint,
    borderColor: t.colors.accent,
    borderWidth: 1.5,
  },
  pressed: {
    opacity: 0.78,
  },
  themeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
  },
  swatchStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: t.radius.control,
    borderWidth: 1,
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
  },
  themeMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  themeNameSelected: {
    color: t.colors.ctaTintText,
  },
}))
