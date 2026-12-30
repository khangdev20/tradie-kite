import React from 'react'
import { StyleSheet, View } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import {
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  THEME_SCHEMAS,
  ThemeProvider,
  darkPalette,
  getThemeSchema,
  isThemePresetId,
  lightPalette,
  makeStyles,
  useTheme,
} from '../src/theme'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkPalette } = require('../scripts/contrast.js')

const useProbeStyles = makeStyles((t) => ({
  box: {
    backgroundColor: t.colors.bg,
    borderColor: t.colors.accent,
  },
}))

function ThemeProbe() {
  const styles = useProbeStyles()
  const theme = useTheme()
  return <View testID="probe" accessibilityLabel={`${theme.themeId}:${theme.scheme}`} style={styles.box} />
}

describe('ADR-0074: VS Code-style theme schemas & ThemeProvider', () => {
  it('defaults to Blue and preserves the original Forest palettes', () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual([
      'blue',
      'forest',
      'hivis',
      'tokyo-night',
      'nord',
      'dracula',
      'solarized',
    ])
    expect(THEME_SCHEMAS.forest.palettes.light.bg).toBe('#FFFDF2')
    expect(THEME_SCHEMAS.forest.palettes.dark.bg).toBe('#121211')
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.light).toBe(lightPalette)
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.dark).toBe(darkPalette)
    expect(isThemePresetId('tokyo-night')).toBe(true)
    expect(isThemePresetId('unknown')).toBe(false)
    expect(DEFAULT_THEME_ID).toBe('blue')
    expect(getThemeSchema('unknown').id).toBe('blue')
    expect(THEME_SCHEMAS.blue.palettes.light.accent).toBe('#124FED')
  })

  it.each(THEME_PRESETS.flatMap((p) => (['light', 'dark'] as const).map((s) => [p.id, s] as const)))(
    '%s (%s) passes WCAG AA contrast checks',
    (id, scheme) => {
      const palette = THEME_SCHEMAS[id].palettes[scheme]
      const { failures, exempt } = checkPalette(palette, scheme, id)
      expect(failures).toEqual([])
      const accentException = expect.objectContaining({ fg: 'accent', bg: 'bg' })
      if (id === 'forest' && scheme === 'dark') {
        expect(exempt).toContainEqual(accentException)
      } else {
        expect(exempt).not.toContainEqual(accentException)
      }
    },
  )

  it('dynamically updates makeStyles and useTheme when themeId or scheme changes', () => {
    let renderer: ReactTestRenderer.ReactTestRenderer
    act(() => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider themeId="forest" scheme="light">
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const initial = renderer!.root.findByProps({ testID: 'probe' })
    expect(initial.props.accessibilityLabel).toBe('forest:light')
    expect(StyleSheet.flatten(initial.props.style).backgroundColor).toBe(THEME_SCHEMAS.forest.palettes.light.bg)

    act(() => {
      renderer!.update(
        <ThemeProvider themeId="tokyo-night" scheme="dark">
          <ThemeProbe />
        </ThemeProvider>,
      )
    })

    const updated = renderer!.root.findByProps({ testID: 'probe' })
    expect(updated.props.accessibilityLabel).toBe('tokyo-night:dark')
    expect(StyleSheet.flatten(updated.props.style).backgroundColor).toBe(
      THEME_SCHEMAS['tokyo-night'].palettes.dark.bg,
    )
    expect(StyleSheet.flatten(updated.props.style).borderColor).toBe(
      THEME_SCHEMAS['tokyo-night'].palettes.dark.accent,
    )

    act(() => {
      renderer!.unmount()
    })
  })
})
