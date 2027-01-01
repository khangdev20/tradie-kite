import {
  createAccentPalette,
  darkPalette,
  lightPalette,
  neutralDarkBase,
  neutralLightBase,
  type AccentTokens,
  type ColorScheme,
  type Palette,
} from './palette'

export type ThemePresetId =
  | 'blue'
  | 'forest'
  | 'hivis'
  | 'tokyo-night'
  | 'nord'
  | 'dracula'
  | 'solarized'

export interface ThemeSchema {
  id: ThemePresetId
  name: string
  /** Short name shown in compact settings rows */
  shortName: string
  description: string
  /** 2 swatch hexes [primary, secondary] for live accent picker previews (ADR-0181) */
  swatches: Record<ColorScheme, readonly [string, string]>
  palettes: Record<ColorScheme, Palette>
}

export const DEFAULT_THEME_ID: ThemePresetId = 'blue'

function buildPreset(
  id: ThemePresetId,
  name: string,
  shortName: string,
  description: string,
  palettes: Record<ColorScheme, Palette>,
): ThemeSchema {
  return {
    id,
    name,
    shortName,
    description,
    swatches: {
      light: [palettes.light.accent, palettes.light.ctaTint],
      dark: [palettes.dark.accent, palettes.dark.ctaTint],
    },
    palettes,
  }
}

function accentPalettes(accents: Record<ColorScheme, AccentTokens>): Record<ColorScheme, Palette> {
  return {
    light: createAccentPalette(neutralLightBase, accents.light),
    dark: createAccentPalette(neutralDarkBase, accents.dark),
  }
}

export const THEME_SCHEMAS: Record<ThemePresetId, ThemeSchema> = {
  blue: buildPreset(
    'blue',
    'TradieKite Blue',
    'Blue',
    'Blue buttons and soft sky highlights (default)',
    { light: lightPalette, dark: darkPalette },
  ),
  forest: buildPreset(
    'forest',
    'TradieKite Forest',
    'Forest',
    'Forest green buttons and soft sage highlights',
    accentPalettes({
      light: {
        accent: '#104B38',
        onAccent: '#FFFFFF',
        accentText: '#104B38',
        fillButton: '#E2EFE8',
        ctaTint: '#E8F4ED',
        ctaTintText: '#0B3A2B',
        chartBar: '#B5D6C5',
      },
      dark: {
        accent: '#4CC38A',
        onAccent: '#061F14',
        accentText: '#6BD4A1',
        fillButton: '#162B22',
        ctaTint: '#132920',
        ctaTintText: '#8CE2B7',
        chartBar: '#234A39',
      },
    }),
  ),
  hivis: buildPreset(
    'hivis',
    'Hi-Vis Site',
    'Hi-Vis',
    'High-contrast safety amber buttons and warm highlights',
    accentPalettes({
      light: {
        accent: '#9A4800',
        onAccent: '#FFFFFF',
        accentText: '#944500',
        fillButton: '#FCEBD8',
        ctaTint: '#FFF1E0',
        ctaTintText: '#6E3200',
        chartBar: '#F2CCA3',
      },
      dark: {
        accent: '#F59E0B',
        onAccent: '#140D02',
        accentText: '#FBBF24',
        fillButton: '#2E2313',
        ctaTint: '#2B2010',
        ctaTintText: '#FCD34D',
        chartBar: '#523B16',
      },
    }),
  ),
  'tokyo-night': buildPreset(
    'tokyo-night',
    'Tokyo Night',
    'Tokyo Night',
    'Indigo buttons and cool periwinkle highlights',
    accentPalettes({
      light: {
        accent: '#3454B4',
        onAccent: '#FFFFFF',
        accentText: '#2E4BA6',
        fillButton: '#E4EAF9',
        ctaTint: '#EBF0FC',
        ctaTintText: '#1E367C',
        chartBar: '#C3CFF0',
      },
      dark: {
        accent: '#7AA2F7',
        onAccent: '#0D1326',
        accentText: '#94B6FF',
        fillButton: '#1E263D',
        ctaTint: '#1A233A',
        ctaTintText: '#AFC8FF',
        chartBar: '#33436E',
      },
    }),
  ),
  nord: buildPreset(
    'nord',
    'Nord',
    'Nord',
    'Arctic frost blue buttons and icy highlights',
    accentPalettes({
      light: {
        accent: '#2B6188',
        onAccent: '#FFFFFF',
        accentText: '#255578',
        fillButton: '#E1EDF5',
        ctaTint: '#E8F2F8',
        ctaTintText: '#1A405B',
        chartBar: '#BCD4E4',
      },
      dark: {
        accent: '#88C0D0',
        onAccent: '#0D1A1F',
        accentText: '#9DD0DF',
        fillButton: '#1A2A30',
        ctaTint: '#17282E',
        ctaTintText: '#B1DFE9',
        chartBar: '#2E4B55',
      },
    }),
  ),
  dracula: buildPreset(
    'dracula',
    'Dracula',
    'Dracula',
    'Vivid violet buttons and soft lavender highlights',
    accentPalettes({
      light: {
        accent: '#6B38B8',
        onAccent: '#FFFFFF',
        accentText: '#5F2FA8',
        fillButton: '#ECE4FA',
        ctaTint: '#F1EBFC',
        ctaTintText: '#431F7A',
        chartBar: '#D0BEF2',
      },
      dark: {
        accent: '#BD93F9',
        onAccent: '#170C29',
        accentText: '#CFAFFF',
        fillButton: '#2A203B',
        ctaTint: '#261D36',
        ctaTintText: '#DEC6FF',
        chartBar: '#4A3869',
      },
    }),
  ),
  solarized: buildPreset(
    'solarized',
    'Solarized',
    'Solarized',
    'Ocean teal buttons and cool mist highlights',
    accentPalettes({
      light: {
        accent: '#146670',
        onAccent: '#FFFFFF',
        accentText: '#125B64',
        fillButton: '#DFEFF1',
        ctaTint: '#E7F4F6',
        ctaTintText: '#0C444B',
        chartBar: '#B3D6DA',
      },
      dark: {
        accent: '#2AA198',
        onAccent: '#041C1A',
        accentText: '#4CD4C9',
        fillButton: '#132B2A',
        ctaTint: '#102927',
        ctaTintText: '#72E2D9',
        chartBar: '#1E4D49',
      },
    }),
  ),
}

export const THEME_PRESETS: ThemeSchema[] = Object.values(THEME_SCHEMAS)
export const THEME_PRESET_IDS: ThemePresetId[] = THEME_PRESETS.map((t) => t.id)

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return typeof value === 'string' && value in THEME_SCHEMAS
}

export function getThemeSchema(id?: string | null): ThemeSchema {
  if (isThemePresetId(id)) return THEME_SCHEMAS[id]
  return THEME_SCHEMAS[DEFAULT_THEME_ID]
}
