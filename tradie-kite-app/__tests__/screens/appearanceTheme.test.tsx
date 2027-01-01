import React from 'react'
import { AccessibilityInfo, StyleSheet, useWindowDimensions } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import {
  SegmentedControl,
  THEME_PRESETS,
  THEME_SCHEMAS,
  ThemeProvider,
  neutralDarkBase,
  neutralLightBase,
} from '@tradiemate/ui-native'
import { createThemeStore, useThemeStore } from '../../src/store/theme.store'
import { AppearanceScreen } from '../../src/screens/settings/AppearanceScreen'
import { SettingsScreen } from '../../src/screens/settings/SettingsScreen'
import api from '../../src/services/apiService'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(() => Promise.resolve({ success: true, data: {} })) },
}))

const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(node)
  })
  live.push(r!)
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}

const hasText = (r: Renderer, text: string) =>
  r.root
    .findAll((n) => String(n.type) === 'Text')
    .some((n) => collectText(n.props.children).includes(text))

function LiveAppShell({ children }: { children: React.ReactNode }) {
  const themeId = useThemeStore((s) => s.themeId)
  const scheme = useThemeStore((s) => s.scheme)
  return (
    <ThemeProvider themeId={themeId} scheme={scheme}>
      {children}
    </ThemeProvider>
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  useThemeStore.getState().resetTheme()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
  useThemeStore.getState().resetTheme()
})

describe('ADR-0074: Theme store & AppearanceScreen', () => {
  it('persists themeId and scheme via ThemePersistence and safely falls back on unknown values', () => {
    const map = new Map<string, string>()
    const persistence = {
      getThemeId: () => map.get('id') ?? null,
      setThemeId: (v: string) => { map.set('id', v) },
      getScheme: () => map.get('scheme') ?? null,
      setScheme: (v: string) => { map.set('scheme', v) },
      clearTheme: () => { map.clear() },
    }

    expect(createThemeStore(persistence).getState().themeId).toBe('blue')
    map.set('id', 'forest')
    expect(createThemeStore(persistence).getState().themeId).toBe('forest')
    map.set('id', 'invalid-theme')
    map.set('scheme', 'weird')
    const store = createThemeStore(persistence)
    expect(store.getState().themeId).toBe('blue')
    expect(store.getState().scheme).toBe('system')

    store.getState().setThemeId('dracula')
    store.getState().setScheme('dark')
    expect(map.get('id')).toBe('dracula')
    expect(map.get('scheme')).toBe('dark')

    // Rehydrates synchronously on cold start
    const reloaded = createThemeStore(persistence)
    expect(reloaded.getState().themeId).toBe('dracula')
    expect(reloaded.getState().scheme).toBe('dark')

    reloaded.getState().resetTheme()
    expect(reloaded.getState().themeId).toBe('blue')
    expect(reloaded.getState().scheme).toBe('system')
    expect(map.size).toBe(0)
  })

  it('SettingsScreen shows Appearance row with active theme name and navigates to Appearance', async () => {
    ;(api.get as jest.Mock).mockResolvedValueOnce({ success: true, data: { isConnected: false } })
    useThemeStore.getState().setThemeId('nord')

    const r = await render(
      <LiveAppShell>
        <SettingsScreen navigation={navigation as any} route={{} as any} />
      </LiveAppShell>,
    )

    expect(hasText(r, 'Appearance')).toBe(true)
    expect(hasText(r, 'Nord')).toBe(true)
    expect(hasText(r, 'Dark mode')).toBe(false)

    const appearanceRow = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => String(n.props.accessibilityLabel || '').startsWith('Appearance,'))
    await act(async () => {
      appearanceRow?.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('Appearance')
  })

  it.each([
    { width: 360, fontScale: 1, columns: 2 },
    { width: 320, fontScale: 1, columns: 1 },
    { width: 390, fontScale: 2, columns: 1 },
  ])('lays out all themes in $columns column(s) at width $width and scale $fontScale', async ({ width, fontScale, columns }) => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 844, scale: 3, fontScale })
    const r = await render(
      <LiveAppShell>
        <AppearanceScreen navigation={navigation as any} route={{} as any} />
      </LiveAppShell>,
    )
    const group = r.root.findByProps({ accessibilityRole: 'radiogroup', accessibilityLabel: 'Colour theme' })
    const layout = StyleSheet.flatten(group.props.style)
    expect(layout.flexDirection ?? 'column').toBe(columns === 2 ? 'row' : 'column')
    if (columns === 2) expect(layout.flexWrap).toBe('wrap')
    expect(group.findAllByProps({ accessibilityRole: 'radio' }, { deep: false })).toHaveLength(THEME_PRESETS.length)
  })

  it.each(['light', 'dark'] as const)('keeps a single selected theme and labelled rows in %s mode', async scheme => {
    useThemeStore.getState().setScheme(scheme)
    const r = await render(
      <LiveAppShell>
        <AppearanceScreen navigation={navigation as any} route={{} as any} />
      </LiveAppShell>,
    )
    const rows = () => r.root.findAll(
      row => row.props.accessibilityRole === 'radio' && typeof row.props.onPress === 'function',
      { deep: false },
    )
    expect(rows()).toHaveLength(THEME_PRESETS.length)
    for (const preset of THEME_PRESETS) {
      const target = rows().find(row => row.props.accessibilityLabel.startsWith(preset.name))
      expect(target).toBeDefined()
      await act(async () => { target!.props.onPress() })
      const checked = rows().filter(row => row.props.accessibilityState.checked)
      expect(checked).toHaveLength(1)
      expect(checked[0].props.accessibilityState.selected).toBe(true)
      expect(checked[0].props.accessibilityLabel).toContain(preset.name)
      expect(useThemeStore.getState().themeId).toBe(preset.id)
      expect(useThemeStore.getState().scheme).toBe(scheme)
    }
  })

  it('AppearanceScreen renders all 7 themes, switches theme & mode live, announces, and resets', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {})

    const r = await render(
      <LiveAppShell>
        <AppearanceScreen navigation={navigation as any} route={{} as any} />
      </LiveAppShell>,
    )

    for (const preset of THEME_PRESETS) {
      expect(hasText(r, preset.name)).toBe(true)
    }
    expect(hasText(r, 'Reset to default')).toBe(false)

    // Switch mode to Dark
    const seg = r.root.findByType(SegmentedControl)
    await act(async () => {
      seg.props.onChange('dark')
    })
    expect(useThemeStore.getState().scheme).toBe('dark')
    expect(announce).toHaveBeenCalledWith('Colour mode set to dark.')

    // Switch theme to Tokyo Night
    const tokyoCard = r.root
      .findAll((n) => n.props?.accessibilityRole === 'radio')
      .find((n) => String(n.props.accessibilityLabel || '').startsWith('Tokyo Night'))
    expect(tokyoCard).toBeDefined()
    await act(async () => {
      tokyoCard?.props.onPress()
    })

    expect(useThemeStore.getState().themeId).toBe('tokyo-night')
    expect(announce).toHaveBeenCalledWith('Theme changed to Tokyo Night.')
    expect(hasText(r, 'Tokyo Night · Dark')).toBe(true)
    expect(hasText(r, 'Reset to default')).toBe(true)

    // Reset to default
    const resetBtn = r.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => collectText(n.props.children).includes('Reset to default'))
    await act(async () => {
      resetBtn?.props.onPress()
    })
    expect(useThemeStore.getState().themeId).toBe('blue')
    expect(useThemeStore.getState().scheme).toBe('system')

    announce.mockRestore()
  })

  it.each(['light', 'dark'] as const)(
    'keeps neutral Black & White base while changing only Primary, Secondary, and highlight in %s mode',
    async (scheme) => {
      useThemeStore.getState().setScheme(scheme)
      const r = await render(
        <LiveAppShell>
          <AppearanceScreen navigation={navigation as any} route={{} as any} />
        </LiveAppShell>,
      )

      const expectedBase = scheme === 'light' ? neutralLightBase : neutralDarkBase
      for (const preset of ['blue', 'dracula', 'solarized'] as const) {
        const row = r.root
          .findAll((n) => n.props?.accessibilityRole === 'radio')
          .find((n) => String(n.props.accessibilityLabel || '').startsWith(THEME_SCHEMAS[preset].name))
        await act(async () => {
          row?.props.onPress()
        })

        const palette = THEME_SCHEMAS[preset].palettes[scheme]
        const previewCard = r.root.findByProps({ testID: 'appearance-preview-card' })
        const highlight = r.root.findByProps({ testID: 'appearance-preview-highlight' })
        const primary = r.root.findByProps({ testID: 'appearance-preview-primary' })
        const secondary = r.root.findByProps({ testID: 'appearance-preview-secondary' })

        expect(StyleSheet.flatten(previewCard.props.style).backgroundColor).toBe(expectedBase.surface)
        expect(StyleSheet.flatten(highlight.props.style).backgroundColor).toBe(palette.ctaTint)
        expect(StyleSheet.flatten(primary.props.style).backgroundColor).toBe(palette.accent)
        expect(StyleSheet.flatten(secondary.props.style).backgroundColor).toBe(palette.fillButton)
      }
    },
  )
})
