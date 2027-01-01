import React from 'react'
import { StyleSheet, View } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import {
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  THEME_SCHEMAS,
  ThemeProvider,
  darkPalette,
  forestDark,
  forestLight,
  getThemeSchema,
  isThemePresetId,
  lightPalette,
  makeStyles,
  neutralDarkBase,
  neutralLightBase,
  useTheme,
  type BasePalette,
} from '../src/theme'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkPalette } = require('../scripts/contrast.js')

const BASE_KEYS = Object.keys(neutralLightBase) as Array<keyof BasePalette>

const useProbeStyles = makeStyles((t) => ({
  box: {
    backgroundColor: t.colors.bg,
    borderColor: t.colors.accent,
    shadowColor: t.colors.fillButton,
  },
}))

function ThemeProbe() {
  const styles = useProbeStyles()
  const theme = useTheme()
  return (
    <View
      testID="probe"
      accessibilityLabel={`${theme.themeId}:${theme.scheme}:${theme.colors.ctaTint}`}
      style={styles.box}
    />
  )
}

describe('ADR-0074 & ADR-0181: Accent-only theme schemas on neutral Black & White base', () => {
  it('defaults to Blue, keeps all 7 preset IDs, and preserves Brand Pack 01A forest reference exports', () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual([
      'blue',
      'forest',
      'hivis',
      'tokyo-night',
      'nord',
      'dracula',
      'solarized',
    ])
    expect(forestLight.bg).toBe('#FFFDF2')
    expect(forestDark.bg).toBe('#121211')
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.light).toBe(lightPalette)
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.dark).toBe(darkPalette)
    expect(isThemePresetId('tokyo-night')).toBe(true)
    expect(isThemePresetId('unknown')).toBe(false)
    expect(DEFAULT_THEME_ID).toBe('blue')
    expect(getThemeSchema('unknown').id).toBe('blue')
    expect(THEME_SCHEMAS.blue.palettes.light.accent).toBe('#124FED')
  })

  it.each(['light', 'dark'] as const)(
    'locks all 7 presets to the exact same neutral %s base while varying Primary & Secondary tokens',
    (scheme) => {
      const expectedBase = scheme === 'light' ? neutralLightBase : neutralDarkBase
      const accents = new Set<string>()
      const tints = new Set<string>()

      for (const preset of THEME_PRESETS) {
        const palette = preset.palettes[scheme]
        for (const key of BASE_KEYS) {
          expect(palette[key]).toBe(expectedBase[key])
        }
        expect(preset.swatches[scheme]).toEqual([palette.accent, palette.ctaTint])
        accents.add(palette.accent)
        tints.add(palette.ctaTint)
      }

      expect(accents.size).toBe(THEME_PRESETS.length)
      expect(tints.size).toBe(THEME_PRESETS.length)
    },
  )

  it.each(THEME_PRESETS.flatMap((p) => (['light', 'dark'] as const).map((s) => [p.id, s] as const)))(
    '%s (%s) passes WCAG AA contrast checks with zero accent exemptions',
    (id, scheme) => {
      const palette = THEME_SCHEMAS[id].palettes[scheme]
      const { failures, exempt } = checkPalette(palette, scheme, id)
      expect(failures).toEqual([])
      expect(exempt).not.toContainEqual(expect.objectContaining({ fg: 'accent', bg: 'bg' }))
    },
  )

  it('keeps neutral background constant across presets while updating Primary/Secondary live', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer
    act(() => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider themeId="forest" scheme="light">
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const initial = renderer!.root.findByProps({ testID: 'probe' })
    expect(initial.props.accessibilityLabel).toBe(
      `forest:light:${THEME_SCHEMAS.forest.palettes.light.ctaTint}`,
    )
    expect(StyleSheet.flatten(initial.props.style).backgroundColor).toBe('#FFFFFF')
    expect(StyleSheet.flatten(initial.props.style).borderColor).toBe(
      THEME_SCHEMAS.forest.palettes.light.accent,
    )

    act(() => {
      renderer!.update(
        <ThemeProvider themeId="dracula" scheme="light">
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const switchedLight = renderer!.root.findByProps({ testID: 'probe' })
    expect(StyleSheet.flatten(switchedLight.props.style).backgroundColor).toBe('#FFFFFF')
    expect(StyleSheet.flatten(switchedLight.props.style).borderColor).toBe(
      THEME_SCHEMAS.dracula.palettes.light.accent,
    )
    expect(StyleSheet.flatten(switchedLight.props.style).shadowColor).toBe(
      THEME_SCHEMAS.dracula.palettes.light.fillButton,
    )

    act(() => {
      renderer!.update(
        <ThemeProvider themeId="tokyo-night" scheme="dark">
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const updatedDark = renderer!.root.findByProps({ testID: 'probe' })
    expect(updatedDark.props.accessibilityLabel).toBe(
      `tokyo-night:dark:${THEME_SCHEMAS['tokyo-night'].palettes.dark.ctaTint}`,
    )
    expect(StyleSheet.flatten(updatedDark.props.style).backgroundColor).toBe('#09090B')
    expect(StyleSheet.flatten(updatedDark.props.style).borderColor).toBe(
      THEME_SCHEMAS['tokyo-night'].palettes.dark.accent,
    )

    act(() => {
      renderer!.unmount()
    })
  })
})
