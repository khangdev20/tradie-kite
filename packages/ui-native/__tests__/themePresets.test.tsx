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
  it('exports 6 curated presets and preserves exact default forest light/dark palettes', () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual([
      'forest',
      'hivis',
      'tokyo-night',
      'nord',
      'dracula',
      'solarized',
    ])
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.light).toBe(lightPalette)
    expect(THEME_SCHEMAS[DEFAULT_THEME_ID].palettes.dark).toBe(darkPalette)
    expect(isThemePresetId('tokyo-night')).toBe(true)
    expect(isThemePresetId('unknown')).toBe(false)
    expect(getThemeSchema('unknown').id).toBe('forest')
  })

  it.each(THEME_PRESETS.flatMap((p) => (['light', 'dark'] as const).map((s) => [p.id, s] as const)))(
    '%s (%s) passes WCAG AA contrast checks',
    (id, scheme) => {
      const { failures } = checkPalette(THEME_SCHEMAS[id].palettes[scheme], scheme)
      expect(failures).toEqual([])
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
    expect(StyleSheet.flatten(initial.props.style).backgroundColor).toBe(lightPalette.bg)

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
