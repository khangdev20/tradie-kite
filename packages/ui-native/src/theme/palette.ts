// Semantic colour palette for the mobile app.
// Brand Pack 01A (Lift) canonical brand colours: branding/tradiekite/01a/07-Brand/colours.json (ADR-0075).
// Semantic status colours (positive/warn/danger) stay independent of brand accents.

export const BRAND_01A = {
  forest: '#104B38',
  ivory: '#FFFDF2',
  gold: '#FFCB4B',
  amber: '#EFAE22',
} as const

export type ColorScheme = 'light' | 'dark'

export interface Palette {
  /** Page background */
  bg: string
  /** Raised plain surface: signature pad, QR card, selected segment */
  surface: string
  /** Card / input / search background */
  fill: string
  /** Secondary button background */
  fillButton: string
  /** Segmented track, scan frame, soft avatar */
  fillSoft: string
  /** Selected segment in a segmented control */
  segmentSelected: string

  text: string
  textMuted: string
  textSubtle: string

  hairline: string
  hairlineStrong: string
  hairlineOnFill: string
  /** Switch off / empty bar */
  track: string

  /** Primary action background (same in both schemes) */
  accent: string
  onAccent: string
  /** Accent used as text or icon colour: links, positive numbers */
  accentText: string

  positiveDot: string
  warnText: string
  warnDot: string
  dangerText: string
  dangerDot: string
  neutralDot: string

  ctaTint: string
  ctaTintText: string
  warnTint: string
  dangerTint: string

  chartBar: string
  chartBarActive: string
  chartBarEmpty: string

  /** Strong neutral: selected chip, on-day, strong avatar */
  inverse: string
  onInverse: string

  fabBg: string
  fabFg: string
  avatarStrongBg: string
  avatarStrongFg: string

  knob: string
  /** Pen colour on the signature pad */
  ink: string
}

export const forestLight: Palette = {
  bg: '#FFFDF2',
  surface: '#FFFFFF',
  fill: '#F5F1E6',
  fillButton: '#EAE6DA',
  fillSoft: '#E8F1E9',
  segmentSelected: '#FFFFFF',

  text: '#142D24',
  textMuted: '#52675E',
  textSubtle: '#52675E',

  hairline: '#DCE5DE',
  hairlineStrong: '#C2D0C6',
  hairlineOnFill: '#D0DBD3',
  track: '#C8D6CC',

  accent: '#104B38',
  onAccent: '#FFFFFF',
  accentText: '#104B38',

  positiveDot: '#104B38',
  warnText: '#8A5203',
  warnDot: '#BA7517',
  dangerText: '#A32B2A',
  dangerDot: '#D94140',
  neutralDot: '#9A978E',

  ctaTint: '#E8F1E9',
  ctaTintText: '#082E23',
  warnTint: '#FBF3E2',
  dangerTint: '#FCEBEB',

  chartBar: '#DCE5DE',
  chartBarActive: '#104B38',
  chartBarEmpty: '#C8D6CC',

  inverse: '#142D24',
  onInverse: '#FFFFFF',

  fabBg: '#104B38',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#142D24',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#142D24',
}

export const forestDark: Palette = {
  bg: '#121211',
  surface: '#1C1C1A',
  fill: '#242422',
  fillButton: '#242422',
  fillSoft: '#1C1C1A',
  segmentSelected: '#242422',

  text: '#F2F1EC',
  textMuted: '#A3A19A',
  textSubtle: '#A3A19A',

  hairline: '#2E2E2B',
  hairlineStrong: '#3A3A37',
  hairlineOnFill: '#3A3A37',
  track: '#3A3A37',

  accent: '#104B38',
  onAccent: '#FFFFFF',
  accentText: '#6FBF8A',

  positiveDot: '#6FBF8A',
  warnText: '#E0A24A',
  warnDot: '#E0A24A',
  dangerText: '#F08A87',
  dangerDot: '#F08A87',
  neutralDot: '#A3A19A',

  ctaTint: '#242422',
  ctaTintText: '#6FBF8A',
  warnTint: '#242422',
  dangerTint: '#242422',

  chartBar: '#104B38',
  chartBarActive: '#6FBF8A',
  chartBarEmpty: '#3A3A37',

  inverse: '#F2F1EC',
  onInverse: '#121211',

  fabBg: '#242422',
  fabFg: '#F2F1EC',
  avatarStrongBg: '#242422',
  avatarStrongFg: '#F2F1EC',

  knob: '#FFFFFF',
  ink: '#F2F1EC',
}

// Shared neutral Black & White base (ADR-0181).
// Switching themes only swaps Primary & Secondary button and highlight tokens;
// Light and Dark backgrounds, surfaces, text, borders, and semantic status colours stay invariant.

export interface AccentTokens {
  /** Primary action background (primary button, active switch, slide action, FAB, active chart bar) */
  accent: string
  /** Foreground text/icon on top of accent */
  onAccent: string
  /** Primary highlight text/icon colour (text buttons, links, active tab label, focused input border) */
  accentText: string
  /** Secondary button background */
  fillButton: string
  /** Soft highlight card / active dock pill / badge background */
  ctaTint: string
  /** Text/icon inside ctaTint surfaces */
  ctaTintText: string
  /** Secondary (inactive) chart bar tint */
  chartBar: string
}

export type BasePalette = Omit<
  Palette,
  keyof AccentTokens | 'fabBg' | 'fabFg' | 'chartBarActive'
>

export const neutralLightBase: BasePalette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  fill: '#F4F4F5',
  fillSoft: '#EFEFF1',
  segmentSelected: '#FFFFFF',

  text: '#111111',
  textMuted: '#52525B',
  textSubtle: '#5C5C66',

  hairline: '#E4E4E7',
  hairlineStrong: '#A1A1AA',
  hairlineOnFill: '#D4D4D8',
  track: '#C7C7CE',

  positiveDot: '#0B7355',
  warnText: '#854500',
  warnDot: '#AD5F08',
  dangerText: '#B1342B',
  dangerDot: '#C63F38',
  neutralDot: '#6B6B74',

  warnTint: '#FFF3D6',
  dangerTint: '#FFECEB',

  chartBarEmpty: '#E4E4E7',

  inverse: '#111111',
  onInverse: '#FFFFFF',

  avatarStrongBg: '#111111',
  avatarStrongFg: '#FFFFFF',

  knob: '#FFFFFF',
  ink: '#111111',
}

export const neutralDarkBase: BasePalette = {
  bg: '#09090B',
  surface: '#141416',
  fill: '#1D1D20',
  fillSoft: '#17171A',
  segmentSelected: '#2C2C31',

  text: '#FAFAFA',
  textMuted: '#B8B8C2',
  textSubtle: '#A8A8B3',

  hairline: '#27272A',
  hairlineStrong: '#71717A',
  hairlineOnFill: '#3F3F46',
  track: '#52525B',

  positiveDot: '#5DDEB1',
  warnText: '#FFD188',
  warnDot: '#FFBC5D',
  dangerText: '#FFB5AF',
  dangerDot: '#FF918C',
  neutralDot: '#8E8E98',

  warnTint: '#362610',
  dangerTint: '#3D1D22',

  chartBarEmpty: '#27272A',

  inverse: '#FAFAFA',
  onInverse: '#09090B',

  avatarStrongBg: '#E4E4E7',
  avatarStrongFg: '#09090B',

  knob: '#FFFFFF',
  ink: '#FAFAFA',
}

export function createAccentPalette(base: BasePalette, tokens: AccentTokens): Palette {
  return {
    ...base,
    ...tokens,
    fabBg: tokens.accent,
    fabFg: tokens.onAccent,
    chartBarActive: tokens.accent,
  }
}

// Default (TradieKite Blue) on the shared Black & White Light/Dark base.
export const lightPalette: Palette = createAccentPalette(neutralLightBase, {
  accent: '#124FED',
  onAccent: '#FFFFFF',
  accentText: '#124BC9',
  fillButton: '#E6EEFF',
  ctaTint: '#EDF3FF',
  ctaTintText: '#124BC9',
  chartBar: '#BFD3FA',
})

export const darkPalette: Palette = createAccentPalette(neutralDarkBase, {
  accent: '#6EA3FF',
  onAccent: '#071633',
  accentText: '#8BB6FF',
  fillButton: '#1B2942',
  ctaTint: '#162540',
  ctaTintText: '#A6C8FF',
  chartBar: '#2C436B',
})

export const palettes: Record<ColorScheme, Palette> = {
  light: lightPalette,
  dark: darkPalette,
}
