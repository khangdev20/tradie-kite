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

// The Option B job sheet uses white paper, navy type and a single action colour.
export const lightPalette: Palette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  fill: '#F3F5F9',
  fillButton: '#E5EBF4',
  fillSoft: '#EFF3F9',
  segmentSelected: '#FFFFFF',
  text: '#0C192E',
  textMuted: '#4D6179',
  textSubtle: '#566980',
  hairline: '#E0E6EE',
  hairlineStrong: '#8191A7',
  hairlineOnFill: '#CFDAEC',
  track: '#BBC9DE',
  accent: '#124FED',
  onAccent: '#FFFFFF',
  accentText: '#124BC9',
  positiveDot: '#0B7355',
  warnText: '#854500',
  warnDot: '#AD5F08',
  dangerText: '#B1342B',
  dangerDot: '#C63F38',
  neutralDot: '#647790',
  ctaTint: '#EDF3FF',
  ctaTintText: '#124BC9',
  warnTint: '#FFF3D6',
  dangerTint: '#FFECEB',
  chartBar: '#CBDAF9',
  chartBarActive: '#124FED',
  chartBarEmpty: '#DFE6F1',
  inverse: '#0C192E',
  onInverse: '#FFFFFF',
  fabBg: '#124FED',
  fabFg: '#FFFFFF',
  avatarStrongBg: '#0C192E',
  avatarStrongFg: '#FFFFFF',
  knob: '#FFFFFF',
  ink: '#0C192E',
}

export const darkPalette: Palette = {
  bg: '#0B1220',
  surface: '#131E31',
  fill: '#1B293E',
  fillButton: '#263650',
  fillSoft: '#182438',
  segmentSelected: '#31425E',
  text: '#F4F7FF',
  textMuted: '#BAC9DE',
  textSubtle: '#A7B5CC',
  hairline: '#2B3B56',
  hairlineStrong: '#758CAB',
  hairlineOnFill: '#415475',
  track: '#536682',
  accent: '#87B0FF',
  onAccent: '#071A3D',
  accentText: '#9DBFFF',
  positiveDot: '#5DDEB1',
  warnText: '#FFD188',
  warnDot: '#FFBC5D',
  dangerText: '#FFB5AF',
  dangerDot: '#FF918C',
  neutralDot: '#90A5C2',
  ctaTint: '#192F57',
  ctaTintText: '#A9C9FF',
  warnTint: '#422E13',
  dangerTint: '#4B2227',
  chartBar: '#30476D',
  chartBarActive: '#87B0FF',
  chartBarEmpty: '#233551',
  inverse: '#DEE9FD',
  onInverse: '#0C192E',
  fabBg: '#87B0FF',
  fabFg: '#071A3D',
  avatarStrongBg: '#C5DBFF',
  avatarStrongFg: '#0C192E',
  knob: '#FFFFFF',
  ink: '#0C192E',
}

export const palettes: Record<ColorScheme, Palette> = {
  light: lightPalette,
  dark: darkPalette,
}
