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

const MODES: SchemePreference[] = ['system', 'light', 'dark']

export function AppearanceScreen({ navigation }: Props) {
  const { t, isChinese } = useAppTranslation()
  const modeName = (mode: SchemePreference) => t(`appearance.${mode}`)
  const spokenMode = (mode: SchemePreference) => isChinese ? modeName(mode) : mode
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const narrow = width / fontScale < 320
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
        <SectionLabel label={t('appearance.mode')} />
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
          <SectionLabel label={t('appearance.live')} />
          <AppText variant="caption" tone="muted">
            {`${activeSchema.shortName} · ${modeName(resolvedScheme)}`}
          </AppText>
        </View>
        <View
          accessible
          accessibilityLabel={t('appearance.preview', { name: activeSchema.name, mode: spokenMode(resolvedScheme) })}
          style={styles.preview}
        >
          <View style={styles.previewHeader}>
            <View style={styles.invoice}>
              <Icon name="receipt" size={17} color={colors.accentText} />
              <AppText variant="caption" tone="accent" weight="600">INV-0042</AppText>
            </View>
            <StatusText label={t('invoices.paid')} tone="positive" size="sm" />
          </View>
          <View style={styles.previewHeader}>
            <AppText variant="bodyStrong">{t('appearance.job')}</AppText>
            <AppText variant="navTitle" tabular>$280.50</AppText>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <SectionLabel label={t('appearance.theme')} />
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('appearance.theme')}
          style={styles.themeList}
        >
          {THEME_PRESETS.map((preset, index) => {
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
                  index > 0 && styles.divider,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.option, narrow && styles.stacked]}>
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
                {selected ? <Icon name="check" size={22} color={colors.accentText} /> : null}
              </Pressable>
            )
          })}
        </View>
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  content: { paddingTop: t.space.m, paddingBottom: t.space.xxl, gap: t.space.ml },
  section: { gap: t.space.s },
  preview: {
    borderRadius: t.radius.card,
    backgroundColor: t.colors.ctaTint,
    padding: t.space.m,
    gap: t.space.s,
  },
  previewHeader: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    justifyContent: 'space-between', gap: t.space.s,
  },
  invoice: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  themeList: { paddingHorizontal: t.space.m, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  themeRow: { minHeight: 54, paddingVertical: t.space.sm, flexDirection: 'row', alignItems: 'center', gap: t.space.s },
  option: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  vertical: { flexDirection: 'column' },
  stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: t.space.xs },
  name: { flexShrink: 1 },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.hairline },
  pressed: { opacity: 0.7 },
  swatches: { flexDirection: 'row', paddingLeft: 5 },
  swatch: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 1,
    marginLeft: -5, borderColor: t.colors.hairlineStrong,
  },
}))
