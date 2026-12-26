/**
 * TradieKite Design System — Brand Pack 01A (Lift) tokens (light mode)
 *
 * Canonical brand palette: branding/tradiekite/01a/07-Brand/colours.json (ADR-0075).
 * Semantic colours (success, warning, danger, info) stay independent of brand accents.
 *
 * Single source of truth for @tradiemate/ui (JS consumers).
 */

export const brand01A = {
  forest: '#104B38',
  ivory: '#FFFDF2',
  gold: '#FFCB4B',
  amber: '#EFAE22',
} as const

export const colors = {
  /* Canvas & surfaces */
  base: '#FFFDF2', // Brand Pack 01A Ivory — warm, sunlight readable
  background: '#FFFDF2', // alias of base (legacy name kept)
  surface: '#F5F1E6', // Warm Sand secondary surfaces
  elevated: '#FFFFFF',
  border: '#DCE5DE',
  borderStrong: '#C2D0C6',

  /* Text (WCAG AA ≥ 4.5:1) */
  textPrimary: '#142D24',
  textMuted: '#52675E',
  textSubtle: '#52675E',

  /* Primary action — Brand Pack 01A Forest */
  cta: '#104B38',
  ctaDark: '#082E23',
  ctaLight: '#FFCB4B', // Decorative accent on dark surfaces only (never text on Ivory)
  ctaPale: '#E8F1E9',
  onCta: '#FFFFFF',

  /* Brand decorative accents (ADR-0075: never foreground text on Ivory) */
  brandForest: '#104B38',
  brandIvory: '#FFFDF2',
  brandGold: '#FFCB4B',
  brandAmber: '#EFAE22',

  /* Semantic: success */
  success: '#5B8E1F',
  successLight: '#C0DD97',
  successPale: '#EAF3DE',

  /* Semantic: warning */
  warning: '#B26F12',
  warningText: '#8A5203', // high-contrast text on warningPale
  warningPale: '#FAEEDA',
  warningLight: '#FAC775',

  /* Semantic: danger */
  danger: '#D94140',
  dangerPale: '#FCEBEB',
  dangerLight: '#F7C1C1',

  /* Semantic: info */
  info: '#2F7EC9',
  infoLight: '#B5D4F4',
  infoPale: '#E6F1FB',

  /* Neutral */
  stone: '#5A5955',
  stoneLight: '#D3D1C7',
  stonePale: '#F1EFE8',

  /* Brand exceptions (spec uses these as literals — promoted to tokens) */
  star: '#FACC15', // star rating fill
  xero: '#137B9C',
  xeroPale: '#E6F4FA',
  xeroLight: '#B8E4F2',
} as const

export const spacing = {
  sp1: 4,
  sp2: 8,
  sp3: 12,
  sp4: 16,
  sp5: 20,
  sp6: 24,
  sp8: 32,
  sp10: 40,
  sp12: 48,
  sp16: 64,
} as const

export const radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
  full: 9999,
} as const

export const shadows = {
  hairline: '0 0 0 1px rgba(0,0,0,0.06)',
  card: '0 1px 3px rgba(0,0,0,0.04), 0 4px 12px rgba(0,0,0,0.025)',
  elevated: '0 2px 6px rgba(0,0,0,0.03), 0 10px 24px -4px rgba(0,0,0,0.06)',
  float: '0 8px 30px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.04)',
} as const

export const typography = {
  fontFamily:
    "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif",
  mono: "'SF Mono', 'Fira Code', 'Roboto Mono', monospace",
  /* Product roles (marketing scale is defined by the web app itself) */
  display: { size: 28, weight: 600, letterSpacing: -0.6 },
  sectionTitle: { size: 22, weight: 600, letterSpacing: -0.4 },
  cardTitle: { size: 18, weight: 600, letterSpacing: -0.3 },
  listTitle: { size: 15, weight: 500, letterSpacing: 0 },
  body: { size: 14, weight: 400, letterSpacing: 0 },
  caption: { size: 12, weight: 400, letterSpacing: 0 },
  label: { size: 10, weight: 600, letterSpacing: 0.8 }, // uppercase section label
  button: { size: 13.5, weight: 500, letterSpacing: 0 },
  badge: { size: 11, weight: 500, letterSpacing: 0 },
} as const

export const motion = {
  fast: 120,
  base: 200,
  slow: 300,
  easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
  easeSpring: 'cubic-bezier(0.19, 1, 0.22, 1)',
  easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const

export const touch = {
  min: 44, // absolute minimum for all interactive elements
  field: 48, // field-facing primary action minimum
} as const
