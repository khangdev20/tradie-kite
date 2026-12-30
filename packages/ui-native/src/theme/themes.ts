import { darkPalette, lightPalette, forestDark, forestLight, type ColorScheme, type Palette } from './palette'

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
  /** 4 swatch hexes [bg, surface, accent, text] for live theme picker previews */
  swatches: Record<ColorScheme, readonly [string, string, string, string]>
  palettes: Record<ColorScheme, Palette>
}

export const DEFAULT_THEME_ID: ThemePresetId = 'blue'

const hivisLight: Palette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  fill: '#F2F3F5',
  fillButton: '#E7E9EE',
  fillSoft: '#ECEEF2',
  segmentSelected: '#FFFFFF',

  text: '#0D1117',
  textMuted: '#424A53',
  textSubtle: '#4B535D',

  hairline: '#D0D7DE',
  hairlineStrong: '#8C959F',
  hairlineOnFill: '#C2C9D1',
  track: '#C2C9D1',

  accent: '#9A4800',
  onAccent: '#FFFFFF',
  accentText: '#9A4800',

  positiveDot: '#1A7F37',
  warnText: '#8A4500',
  warnDot: '#B35900',
  dangerText: '#A40E26',
  dangerDot: '#CF222E',
  neutralDot: '#6E7781',

  ctaTint: '#FFF1E0',
  ctaTintText: '#6E3200',
  warnTint: '#FFF3D6',
  dangerTint: '#FFEBE9',

  chartBar: '#D8DEE4',
  chartBarActive: '#9A4800',
  chartBarEmpty: '#D0D7DE',

  inverse: '#0D1117',
  onInverse: '#FFFFFF',

  fabBg: '#9A4800',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#0D1117',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#0D1117',
}

const hivisDark: Palette = {
  bg: '#0D1117',
  surface: '#161B22',
  fill: '#21262D',
  fillButton: '#21262D',
  fillSoft: '#161B22',
  segmentSelected: '#21262D',

  text: '#F0F6FC',
  textMuted: '#B1BAC4',
  textSubtle: '#B1BAC4',

  hairline: '#30363D',
  hairlineStrong: '#484F58',
  hairlineOnFill: '#484F58',
  track: '#484F58',

  accent: '#F59E0B',
  onAccent: '#111111',
  accentText: '#FBBF24',

  positiveDot: '#4ADE80',
  warnText: '#FBBF24',
  warnDot: '#F59E0B',
  dangerText: '#FF7B72',
  dangerDot: '#F85149',
  neutralDot: '#8B949E',

  ctaTint: '#2B2212',
  ctaTintText: '#FCD34D',
  warnTint: '#2B2212',
  dangerTint: '#2D1619',

  chartBar: '#4D3815',
  chartBarActive: '#F59E0B',
  chartBarEmpty: '#30363D',

  inverse: '#F0F6FC',
  onInverse: '#0D1117',

  fabBg: '#F59E0B',
  fabFg: '#111111',
  avatarStrongBg: '#21262D',
  avatarStrongFg: '#F0F6FC',

  knob: '#FFFFFF',
  ink: '#F0F6FC',
}

const tokyoNightLight: Palette = {
  bg: '#F3F5FB',
  surface: '#FFFFFF',
  fill: '#E6EAF5',
  fillButton: '#DCE2F0',
  fillSoft: '#E2E6F3',
  segmentSelected: '#FFFFFF',

  text: '#1A1E36',
  textMuted: '#4C5372',
  textSubtle: '#525978',

  hairline: '#D5DCF0',
  hairlineStrong: '#B5BFE0',
  hairlineOnFill: '#C5CEE8',
  track: '#C2CBE5',

  accent: '#3454B4',
  onAccent: '#FFFFFF',
  accentText: '#2E4BA6',

  positiveDot: '#277A52',
  warnText: '#8A5203',
  warnDot: '#B56E0C',
  dangerText: '#A8263C',
  dangerDot: '#D1364F',
  neutralDot: '#767E9E',

  ctaTint: '#E3EAFD',
  ctaTintText: '#1E367C',
  warnTint: '#FBF1DD',
  dangerTint: '#FDE8EC',

  chartBar: '#CFD8F2',
  chartBarActive: '#3454B4',
  chartBarEmpty: '#C2CBE5',

  inverse: '#1A1E36',
  onInverse: '#FFFFFF',

  fabBg: '#3454B4',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#1A1E36',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#1A1E36',
}

const tokyoNightDark: Palette = {
  bg: '#1A1B26',
  surface: '#24283B',
  fill: '#292E42',
  fillButton: '#292E42',
  fillSoft: '#222638',
  segmentSelected: '#2F354D',

  text: '#E0E7FF',
  textMuted: '#A9B1D6',
  textSubtle: '#A9B1D6',

  hairline: '#333952',
  hairlineStrong: '#475073',
  hairlineOnFill: '#475073',
  track: '#414868',

  accent: '#7AA2F7',
  onAccent: '#11131C',
  accentText: '#8CB4FF',

  positiveDot: '#9ECE6A',
  warnText: '#E0AF68',
  warnDot: '#E0AF68',
  dangerText: '#FF8A9E',
  dangerDot: '#F7768E',
  neutralDot: '#787C99',

  ctaTint: '#252E4A',
  ctaTintText: '#9AB8FF',
  warnTint: '#332C24',
  dangerTint: '#38222B',

  chartBar: '#3B4973',
  chartBarActive: '#7AA2F7',
  chartBarEmpty: '#333952',

  inverse: '#E0E7FF',
  onInverse: '#1A1B26',

  fabBg: '#7AA2F7',
  fabFg: '#11131C',
  avatarStrongBg: '#292E42',
  avatarStrongFg: '#E0E7FF',

  knob: '#FFFFFF',
  ink: '#E0E7FF',
}

const nordLight: Palette = {
  bg: '#F5F7FA',
  surface: '#FFFFFF',
  fill: '#E7ECF2',
  fillButton: '#DCE3EC',
  fillSoft: '#E3E9F0',
  segmentSelected: '#FFFFFF',

  text: '#242933',
  textMuted: '#4C566A',
  textSubtle: '#515C70',

  hairline: '#D8DEE9',
  hairlineStrong: '#B6C1D2',
  hairlineOnFill: '#C5CEDD',
  track: '#C2CBD9',

  accent: '#2B6188',
  onAccent: '#FFFFFF',
  accentText: '#26577A',

  positiveDot: '#2F7A57',
  warnText: '#8A5203',
  warnDot: '#B36E10',
  dangerText: '#A82E3A',
  dangerDot: '#BF404C',
  neutralDot: '#7B88A1',

  ctaTint: '#E1EEF6',
  ctaTintText: '#1A405B',
  warnTint: '#FAF0DC',
  dangerTint: '#FCE9EB',

  chartBar: '#CBD8E6',
  chartBarActive: '#2B6188',
  chartBarEmpty: '#C2CBD9',

  inverse: '#2E3440',
  onInverse: '#FFFFFF',

  fabBg: '#2B6188',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#2E3440',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#242933',
}

const nordDark: Palette = {
  bg: '#242933',
  surface: '#2E3440',
  fill: '#3B4252',
  fillButton: '#3B4252',
  fillSoft: '#2E3440',
  segmentSelected: '#434C5E',

  text: '#ECEFF4',
  textMuted: '#C5CEDB',
  textSubtle: '#C5CEDB',

  hairline: '#434C5E',
  hairlineStrong: '#556075',
  hairlineOnFill: '#556075',
  track: '#4C566A',

  accent: '#88C0D0',
  onAccent: '#181E26',
  accentText: '#9AD0DF',

  positiveDot: '#A3BE8C',
  warnText: '#EBCB8B',
  warnDot: '#EBCB8B',
  dangerText: '#F098A0',
  dangerDot: '#E07A84',
  neutralDot: '#9AA5B8',

  ctaTint: '#2C3D47',
  ctaTintText: '#A5D8E6',
  warnTint: '#3D382E',
  dangerTint: '#402B30',

  chartBar: '#4C6678',
  chartBarActive: '#88C0D0',
  chartBarEmpty: '#434C5E',

  inverse: '#ECEFF4',
  onInverse: '#242933',

  fabBg: '#88C0D0',
  fabFg: '#181E26',
  avatarStrongBg: '#3B4252',
  avatarStrongFg: '#ECEFF4',

  knob: '#FFFFFF',
  ink: '#ECEFF4',
}

const draculaLight: Palette = {
  bg: '#F8F7FC',
  surface: '#FFFFFF',
  fill: '#ECEAF5',
  fillButton: '#E2DFF0',
  fillSoft: '#E8E5F3',
  segmentSelected: '#FFFFFF',

  text: '#1F1E2E',
  textMuted: '#53516E',
  textSubtle: '#585674',

  hairline: '#DCD8EC',
  hairlineStrong: '#BCB5D9',
  hairlineOnFill: '#CBC5E3',
  track: '#C8C2E0',

  accent: '#6B38B8',
  onAccent: '#FFFFFF',
  accentText: '#5F2FA8',

  positiveDot: '#1F7A4D',
  warnText: '#8A5203',
  warnDot: '#B36C0E',
  dangerText: '#B02542',
  dangerDot: '#D63858',
  neutralDot: '#7D7A99',

  ctaTint: '#EFE7FC',
  ctaTintText: '#431F7A',
  warnTint: '#FCF1DC',
  dangerTint: '#FDE8ED',

  chartBar: '#D8CEF0',
  chartBarActive: '#6B38B8',
  chartBarEmpty: '#C8C2E0',

  inverse: '#1F1E2E',
  onInverse: '#FFFFFF',

  fabBg: '#6B38B8',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#1F1E2E',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#1F1E2E',
}

const draculaDark: Palette = {
  bg: '#1E1F29',
  surface: '#282A36',
  fill: '#323546',
  fillButton: '#323546',
  fillSoft: '#282A36',
  segmentSelected: '#3A3E52',

  text: '#F8F8F2',
  textMuted: '#BFC4DF',
  textSubtle: '#BFC4DF',

  hairline: '#3E4259',
  hairlineStrong: '#525775',
  hairlineOnFill: '#525775',
  track: '#44475A',

  accent: '#BD93F9',
  onAccent: '#181922',
  accentText: '#CFAFFF',

  positiveDot: '#50FA7B',
  warnText: '#F1FA8C',
  warnDot: '#FFB86C',
  dangerText: '#FF8E9E',
  dangerDot: '#FF6E7A',
  neutralDot: '#949AC0',

  ctaTint: '#362D4D',
  ctaTintText: '#D5B8FF',
  warnTint: '#3D3628',
  dangerTint: '#42242E',

  chartBar: '#5C4B80',
  chartBarActive: '#BD93F9',
  chartBarEmpty: '#3E4259',

  inverse: '#F8F8F2',
  onInverse: '#1E1F29',

  fabBg: '#BD93F9',
  fabFg: '#181922',
  avatarStrongBg: '#323546',
  avatarStrongFg: '#F8F8F2',

  knob: '#FFFFFF',
  ink: '#F8F8F2',
}

const solarizedLight: Palette = {
  bg: '#FDF6E3',
  surface: '#FFFDF7',
  fill: '#EEE8D5',
  fillButton: '#E5DEC9',
  fillSoft: '#EAE3CE',
  segmentSelected: '#FFFDF7',

  text: '#073642',
  textMuted: '#4A5F65',
  textSubtle: '#4E6369',

  hairline: '#DDD6C1',
  hairlineStrong: '#BEB59C',
  hairlineOnFill: '#CCC4AE',
  track: '#C9C1AB',

  accent: '#186490',
  onAccent: '#FFFFFF',
  accentText: '#155A82',

  positiveDot: '#267A4B',
  warnText: '#854D03',
  warnDot: '#B06A0C',
  dangerText: '#A82625',
  dangerDot: '#DC322F',
  neutralDot: '#74858A',

  ctaTint: '#DFEEF4',
  ctaTintText: '#0E3F5B',
  warnTint: '#F9EBD0',
  dangerTint: '#FBE5E3',

  chartBar: '#CBDAD7',
  chartBarActive: '#186490',
  chartBarEmpty: '#C9C1AB',

  inverse: '#073642',
  onInverse: '#FDF6E3',

  fabBg: '#186490',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#073642',
  avatarStrongFg: '#FDF6E3',

  knob: '#FFFFFF',
  ink: '#073642',
}

const solarizedDark: Palette = {
  bg: '#002B36',
  surface: '#073642',
  fill: '#0E4352',
  fillButton: '#0E4352',
  fillSoft: '#073642',
  segmentSelected: '#124D5E',

  text: '#F3EFE0',
  textMuted: '#B3C4C7',
  textSubtle: '#B3C4C7',

  hairline: '#164E5E',
  hairlineStrong: '#246375',
  hairlineOnFill: '#246375',
  track: '#1D5566',

  accent: '#2AA198',
  onAccent: '#001B22',
  accentText: '#4CD4C9',

  positiveDot: '#85C46C',
  warnText: '#E6B85C',
  warnDot: '#E6B85C',
  dangerText: '#FF8A85',
  dangerDot: '#F06A65',
  neutralDot: '#8CA3A8',

  ctaTint: '#093F48',
  ctaTintText: '#6CE0D7',
  warnTint: '#323828',
  dangerTint: '#3A232B',

  chartBar: '#195D66',
  chartBarActive: '#2AA198',
  chartBarEmpty: '#164E5E',

  inverse: '#F3EFE0',
  onInverse: '#002B36',

  fabBg: '#2AA198',
  fabFg: '#001B22',
  avatarStrongBg: '#0E4352',
  avatarStrongFg: '#F3EFE0',

  knob: '#FFFFFF',
  ink: '#F3EFE0',
}

export const THEME_SCHEMAS: Record<ThemePresetId, ThemeSchema> = {
  blue: {
    id: 'blue',
    name: 'TradieKite Blue',
    shortName: 'Blue',
    description: 'Clear blue actions and navy text (default)',
    swatches: {
      light: [lightPalette.bg, lightPalette.ctaTint, lightPalette.accent, lightPalette.text],
      dark: [darkPalette.bg, darkPalette.surface, darkPalette.accent, darkPalette.text],
    },
    palettes: { light: lightPalette, dark: darkPalette },
  },
  forest: {
    id: 'forest',
    name: 'TradieKite Forest',
    shortName: 'Forest',
    description: 'Brand Pack 01A warm ivory and deep forest green',
    swatches: {
      light: [forestLight.bg, forestLight.surface, forestLight.accent, forestLight.text],
      dark: [forestDark.bg, forestDark.surface, forestDark.accentText, forestDark.text],
    },
    palettes: {
      light: forestLight,
      dark: forestDark,
    },
  },
  hivis: {
    id: 'hivis',
    name: 'Hi-Vis Site',
    shortName: 'Hi-Vis',
    description: 'High-contrast safety amber tuned for bright outdoor sun',
    swatches: {
      light: [hivisLight.bg, hivisLight.fill, hivisLight.accent, hivisLight.text],
      dark: [hivisDark.bg, hivisDark.surface, hivisDark.accent, hivisDark.text],
    },
    palettes: {
      light: hivisLight,
      dark: hivisDark,
    },
  },
  'tokyo-night': {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    shortName: 'Tokyo Night',
    description: 'Crisp indigo daylight and deep Tokyo midnight slate',
    swatches: {
      light: [tokyoNightLight.bg, tokyoNightLight.surface, tokyoNightLight.accent, tokyoNightLight.text],
      dark: [tokyoNightDark.bg, tokyoNightDark.surface, tokyoNightDark.accent, tokyoNightDark.text],
    },
    palettes: {
      light: tokyoNightLight,
      dark: tokyoNightDark,
    },
  },
  nord: {
    id: 'nord',
    name: 'Nord',
    shortName: 'Nord',
    description: 'Arctic snow storm and polar night frost blue',
    swatches: {
      light: [nordLight.bg, nordLight.surface, nordLight.accent, nordLight.text],
      dark: [nordDark.bg, nordDark.surface, nordDark.accent, nordDark.text],
    },
    palettes: {
      light: nordLight,
      dark: nordDark,
    },
  },
  dracula: {
    id: 'dracula',
    name: 'Dracula',
    shortName: 'Dracula',
    description: 'Classic VS Code dark charcoal with vivid violet accents',
    swatches: {
      light: [draculaLight.bg, draculaLight.surface, draculaLight.accent, draculaLight.text],
      dark: [draculaDark.bg, draculaDark.surface, draculaDark.accent, draculaDark.text],
    },
    palettes: {
      light: draculaLight,
      dark: draculaDark,
    },
  },
  solarized: {
    id: 'solarized',
    name: 'Solarized',
    shortName: 'Solarized',
    description: 'Warm parchment light and deep ocean teal dark',
    swatches: {
      light: [solarizedLight.bg, solarizedLight.fill, solarizedLight.accent, solarizedLight.text],
      dark: [solarizedDark.bg, solarizedDark.surface, solarizedDark.accent, solarizedDark.text],
    },
    palettes: {
      light: solarizedLight,
      dark: solarizedDark,
    },
  },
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
