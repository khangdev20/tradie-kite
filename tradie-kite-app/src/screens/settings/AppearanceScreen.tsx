import { useAppTranslation } from '../../i18n'
import React from 'react'
import { AccessibilityInfo, Pressable, useWindowDimensions, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import type { ProfileStackParamList } from '../../app/navigation/types'
import {
  AppText,
  Button,
  Icon,
  DEFAULT_THEME_ID,
  NavHeader,
  Screen,
  ScreenFooter,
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

const MODES: SchemePreference[] = ['system', 'light', 'dark']

export function AppearanceScreen({ navigation }: Props) {
  const { t, isChinese } = useAppTranslation()
  const modeName = (mode: SchemePreference) => t(`appearance.${mode}`)
  const spokenMode = (mode: SchemePreference) => isChinese ? modeName(mode) : mode
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const narrow = width / fontScale < 320
  const twoColumns = width / fontScale >= 360
  const { scheme: resolvedScheme, colors } = useTheme()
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
    AccessibilityInfo.announceForAccessibility(t('appearance.modeSet', { mode: spokenMode(next) }))
  }

  const handleSelectTheme = (nextId: ThemePresetId) => {
    triggerLight()
    setThemeId(nextId)
    const nextSchema = getThemeSchema(nextId)
    AccessibilityInfo.announceForAccessibility(t('appearance.themeSet', { name: nextSchema.name }))
  }

  const handleReset = () => {
    triggerLight()
    resetTheme()
    AccessibilityInfo.announceForAccessibility(t('appearance.resetDone'))
  }

  return (
    <Screen
      scroll
      onScroll={scrollHeader.onScroll}
      scrollEventThrottle={scrollHeader.scrollEventThrottle}
      contentStyle={styles.content}
      header={
        <NavHeader
          title={t('settings.appearance')}
          leadingLabel={t('auth.back')}
          divider="onScroll"
          scrolled={scrollHeader.scrolled}
          onLeadingPress={navigation.goBack}
        />
      }
      footer={
        isCustom ? (
          <ScreenFooter divider>
            <Button
              label={t('appearance.reset')}
              variant="text"
              size="sm"
              onPress={handleReset}
            />
          </ScreenFooter>
        ) : undefined
      }
    >
      <View style={styles.section}>
        <AppText variant="headline" accessibilityRole="header">{t('appearance.mode')}</AppText>
        <SegmentedControl
          style={narrow ? styles.vertical : undefined}
          accessibilityLabel={t('appearance.colourMode')}
          options={MODES.map(value => ({ value, label: modeName(value) }))}
          value={schemePreference}
          onChange={handleSelectScheme}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.previewHeader}>
          <AppText variant="headline" accessibilityRole="header">{t('appearance.live')}</AppText>
          <AppText variant="caption" tone="muted">
            {`${activeSchema.shortName} · ${modeName(resolvedScheme)}`}
          </AppText>
        </View>
        <View
          testID="appearance-preview-card"
          accessible
          accessibilityLabel={t('appearance.preview', { name: activeSchema.name, mode: spokenMode(resolvedScheme) })}
          style={styles.preview}
        >
          <View style={styles.previewHeader}>
            <View testID="appearance-preview-highlight" style={styles.invoicePill}>
              <Icon name="receipt" size={15} color={colors.ctaTintText} />
              <AppText variant="caption" weight="600" style={styles.invoicePillText}>INV-0042</AppText>
            </View>
            <StatusText label={t('invoices.paid')} tone="positive" size="sm" />
          </View>
          <View style={styles.previewHeader}>
            <AppText variant="bodyStrong">{t('appearance.job')}</AppText>
            <AppText variant="navTitle" tabular>$280.50</AppText>
          </View>
          <View
            style={styles.previewActions}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View testID="appearance-preview-primary" style={[styles.previewAction, styles.previewPrimary]}>
              <AppText variant="caption" weight="600" tone="onAccent" numberOfLines={1}>
                {t('appearance.primaryAction')}
              </AppText>
            </View>
            <View testID="appearance-preview-secondary" style={[styles.previewAction, styles.previewSecondary]}>
              <AppText variant="caption" weight="600" numberOfLines={1}>
                {t('appearance.secondaryAction')}
              </AppText>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="headline" accessibilityRole="header">{t('appearance.theme')}</AppText>
        <View
          style={[styles.themes, twoColumns && styles.grid]}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('appearance.theme')}
        >
          {THEME_PRESETS.map((preset) => {
            const selected = preset.id === themeId
            const swatchColors = preset.swatches[resolvedScheme]
            return (
              <Pressable
                key={preset.id}
                accessibilityRole="radio"
                accessibilityLabel={`${preset.name}, ${t(`themes.${preset.id}`, { defaultValue: preset.description })}`}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => handleSelectTheme(preset.id)}
                style={({ pressed }) => [
                  styles.themeRow,
                  twoColumns && styles.tile,
                  selected && styles.chosen,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.option, (narrow || twoColumns) && styles.stacked]}>
                  <View style={styles.swatches} accessible={false}>
                    {swatchColors.map((hex, idx) => (
                      <View key={idx} style={[styles.swatch, { backgroundColor: hex }]} />
                    ))}
                  </View>
                  <AppText
                    variant="bodySm"
                    weight={selected ? '600' : '500'}
                    tone={selected ? 'accent' : 'default'}
                    style={styles.name}
                  >
                    {preset.name}
                  </AppText>
                </View>
                <View style={[styles.radio, twoColumns && styles.corner, selected && styles.selected]}>
                  {selected && <Icon name="check" size={14} color={colors.onAccent} />}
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
  themes: { gap: t.space.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '48.5%' },
  corner: { position: 'absolute', right: t.space.sm, top: t.space.sm },
  chosen: { borderColor: t.colors.accentText },
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.ml },
  section: { gap: t.space.s },
  preview: {
    borderRadius: t.radius.card,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderColor: t.colors.hairline,
    padding: t.space.m,
    gap: t.space.sm,
  },
  previewHeader: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between', gap: t.space.s,
  },
  invoicePill: {
    flexDirection: 'row', alignItems: 'center', gap: t.space.xs,
    backgroundColor: t.colors.ctaTint,
    paddingHorizontal: t.space.s,
    paddingVertical: 4,
    borderRadius: t.radius.pill,
  },
  invoicePillText: { color: t.colors.ctaTintText },
  previewActions: {
    flexDirection: 'row', flexWrap: 'wrap', gap: t.space.s,
  },
  previewAction: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: 34,
    paddingHorizontal: t.space.sm,
    paddingVertical: 6,
    borderRadius: t.radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewPrimary: { backgroundColor: t.colors.accent },
  previewSecondary: { backgroundColor: t.colors.fillButton },
  themeRow: {
    minHeight: 56, paddingVertical: t.space.sm, flexDirection: 'row', alignItems: 'center',
    gap: t.space.s, paddingHorizontal: t.space.sm, borderWidth: 1, borderColor: t.colors.hairline, borderRadius: t.radius.control,
  },
  option: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  vertical: { flexDirection: 'column' },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: t.space.xs },
  name: { flexShrink: 1 },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: t.colors.textMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  selected: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
  pressed: { opacity: 0.7 },
  swatches: { flexDirection: 'row', paddingLeft: 5 },
  swatch: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 1,
    marginLeft: -5, borderColor: t.colors.hairlineStrong,
  },
}))
