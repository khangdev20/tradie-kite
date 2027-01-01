import type {
  BorderRadiusScale,
  CalendarColorTokens,
  CalendarDensity,
  CalendarThemeConfig,
  CustomEventColor,
  EventColorKey,
  EventVisualStyle,
  ResolvedThemeTokens,
} from './types';
import {
  TAILWIND_COLORS,
  extractTailwindFamily,
  getContrastingTextColor,
  isTailwindColorFamily,
  resolveColorValue,
  resolveColorWithAlpha,
  type TailwindColorFamily,
} from './core/tailwindColors';

export const DEFAULT_LIGHT_COLORS: Required<
  Omit<CalendarColorTokens, 'accent' | 'accentSoft' | 'accentText' | 'todayIndicator'>
> = {
  canvas: 'white',
  surface: 'slate-50',
  surfaceSubtle: 'slate-100',
  hover: 'slate-100',
  border: 'slate-200',
  borderSubtle: 'slate-100',
  textPrimary: 'slate-900',
  textSecondary: 'slate-600',
  textMuted: 'slate-500',
};

export const DEFAULT_DARK_COLORS: Required<
  Omit<CalendarColorTokens, 'accent' | 'accentSoft' | 'accentText' | 'todayIndicator'>
> = {
  canvas: 'slate-950',
  surface: 'slate-900',
  surfaceSubtle: 'slate-800',
  hover: 'slate-800',
  border: 'slate-800',
  borderSubtle: 'slate-900',
  textPrimary: 'slate-50',
  textSecondary: 'slate-300',
  textMuted: 'slate-400',
};

export const ACCENT_SWATCHES = [
  { name: 'Rose', token: 'rose-600', value: TAILWIND_COLORS.rose['600'] },
  { name: 'Blue', token: 'blue-600', value: TAILWIND_COLORS.blue['600'] },
  { name: 'Violet', token: 'violet-600', value: TAILWIND_COLORS.violet['600'] },
  { name: 'Emerald', token: 'emerald-600', value: TAILWIND_COLORS.emerald['600'] },
  { name: 'Amber', token: 'amber-600', value: TAILWIND_COLORS.amber['600'] },
  { name: 'Sky', token: 'sky-600', value: TAILWIND_COLORS.sky['600'] },
  { name: 'Slate', token: 'slate-800', value: TAILWIND_COLORS.slate['800'] },
];

export const DEFAULT_THEME_CONFIG: CalendarThemeConfig = {
  colorScheme: 'light',
  accentColor: 'rose-600',
  colors: {},
  eventStyle: 'tinted',
  borderRadius: 'soft',
  density: 'comfortable',
  showWeekends: true,
  weekStartsOn: 1,
  timeFormat: '24h',
  locale: 'en-US',
  snapMinutes: 15,
  timeZone: 'local',
};

const RADIUS_MAP: Record<BorderRadiusScale, { base: number; card: number }> = {
  sharp: { base: 4, card: 4 },
  soft: { base: 8, card: 7 },
  rounded: { base: 12, card: 10 },
};

const DENSITY_MAP: Record<CalendarDensity, { hourHeight: number; monthMinHeight: number }> = {
  compact: { hourHeight: 48, monthMinHeight: 102 },
  comfortable: { hourHeight: 60, monthMinHeight: 122 },
  spacious: { hourHeight: 74, monthMinHeight: 142 },
};

export function resolveThemeTokens(config: CalendarThemeConfig): ResolvedThemeTokens {
  const isDark = config.colorScheme === 'dark';
  const base = isDark ? DEFAULT_DARK_COLORS : DEFAULT_LIGHT_COLORS;
  const overrides = config.colors ?? {};
  const radius = RADIUS_MAP[config.borderRadius] ?? RADIUS_MAP.soft;
  const density = DENSITY_MAP[config.density] ?? DENSITY_MAP.comfortable;

  const accentRaw = overrides.accent?.trim() || config.accentColor?.trim() || 'rose-600';
  const accent = resolveColorValue(accentRaw, TAILWIND_COLORS.rose['600']);
  const accentSoft = overrides.accentSoft?.trim()
    ? resolveColorValue(overrides.accentSoft, resolveColorWithAlpha(accent, isDark ? 0.22 : 0.11))
    : resolveColorWithAlpha(accent, isDark ? 0.22 : 0.11);
  const accentText = overrides.accentText?.trim()
    ? resolveColorValue(overrides.accentText, getContrastingTextColor(accent))
    : getContrastingTextColor(accent);
  const todayIndicator = overrides.todayIndicator?.trim()
    ? resolveColorValue(overrides.todayIndicator, accent)
    : accent;

  return {
    isDark,
    bgCanvas: resolveColorValue(overrides.canvas, resolveColorValue(base.canvas)),
    bgSurface: resolveColorValue(overrides.surface, resolveColorValue(base.surface)),
    bgSurfaceSubtle: resolveColorValue(
      overrides.surfaceSubtle,
      resolveColorValue(base.surfaceSubtle)
    ),
    bgHover: resolveColorValue(overrides.hover, resolveColorValue(base.hover)),
    border: resolveColorValue(overrides.border, resolveColorValue(base.border)),
    borderSubtle: resolveColorValue(
      overrides.borderSubtle,
      resolveColorValue(base.borderSubtle)
    ),
    textPrimary: resolveColorValue(overrides.textPrimary, resolveColorValue(base.textPrimary)),
    textSecondary: resolveColorValue(
      overrides.textSecondary,
      resolveColorValue(base.textSecondary)
    ),
    textMuted: resolveColorValue(overrides.textMuted, resolveColorValue(base.textMuted)),
    accent,
    accentSoft,
    accentText,
    todayIndicator,
    radiusPx: radius.base,
    cardRadiusPx: radius.card,
    hourHeightPx: density.hourHeight,
    monthCellMinHeightPx: density.monthMinHeight,
  };
}

export interface EventColorPalette {
  solidBg: string;
  solidText: string;
  tintedBgLight: string;
  tintedBorderLight: string;
  tintedTextLight: string;
  tintedMutedLight: string;
  tintedBgDark: string;
  tintedBorderDark: string;
  tintedTextDark: string;
  tintedMutedDark: string;
  dot: string;
}

function buildTailwindFamilyPalette(family: TailwindColorFamily): EventColorPalette {
  const scale = TAILWIND_COLORS[family];
  const solidBg = scale['600'];
  return {
    solidBg,
    solidText: getContrastingTextColor(solidBg),
    tintedBgLight: scale['50'],
    tintedBorderLight: scale['200'],
    tintedTextLight: scale['900'],
    tintedMutedLight: scale['700'],
    tintedBgDark: resolveColorWithAlpha(scale['500'], 0.24),
    tintedBorderDark: resolveColorWithAlpha(scale['400'], 0.42),
    tintedTextDark: scale['100'],
    tintedMutedDark: scale['300'],
    dot: scale['600'],
  };
}

export const EVENT_COLOR_PALETTES: Record<TailwindColorFamily, EventColorPalette> = (
  Object.keys(TAILWIND_COLORS) as TailwindColorFamily[]
).reduce(
  (acc, family) => {
    acc[family] = buildTailwindFamilyPalette(family);
    return acc;
  },
  {} as Record<TailwindColorFamily, EventColorPalette>
);

export function isCustomEventColor(color: EventColorKey | undefined): color is CustomEventColor {
  return typeof color === 'object' && color !== null;
}

/**
 * Resolves any category, assignee, or event color (Tailwind family, Tailwind token like 'violet-500',
 * 'bg-sky-600', raw hex/oklch/var, or CustomEventColor object) into a single crisp accent CSS color.
 */
export function resolveAccentColor(
  color: EventColorKey | undefined,
  fallback = 'blue-600'
): string {
  const fallbackHex = resolveColorValue(fallback, TAILWIND_COLORS.blue['600']);
  if (!color) return fallbackHex;
  if (isCustomEventColor(color)) {
    const pick = color.marker ?? color.border ?? color.background;
    return resolveColorValue(pick, fallbackHex);
  }
  return resolveColorValue(color, fallbackHex);
}

export interface ResolvedEventCardColors {
  background: string;
  border: string;
  text: string;
  muted: string;
  marker: string;
  className?: string;
}

const EVENT_CARD_COLOR_CACHE = new Map<string, ResolvedEventCardColors>();

export function resolveEventCardColors(
  colorKey: EventColorKey | undefined,
  style: EventVisualStyle,
  isDark: boolean,
  canvasBg: string
): ResolvedEventCardColors {
  // 1. Custom object palette with optional direct Tailwind className
  if (isCustomEventColor(colorKey)) {
    const marker = resolveColorValue(
      colorKey.marker ?? colorKey.border ?? colorKey.background,
      TAILWIND_COLORS.blue['600']
    );
    const background = colorKey.background
      ? resolveColorValue(colorKey.background)
      : style === 'solid'
        ? marker
        : style === 'outlined'
          ? canvasBg
          : resolveColorWithAlpha(marker, isDark ? 0.24 : 0.12);
    const border = colorKey.border
      ? resolveColorValue(colorKey.border)
      : style === 'solid'
        ? background
        : resolveColorWithAlpha(marker, isDark ? 0.45 : 0.35);
    const text = colorKey.text
      ? resolveColorValue(colorKey.text)
      : style === 'solid'
        ? getContrastingTextColor(background)
        : isDark
          ? '#F8FAFC'
          : '#0F172A';
    const muted = colorKey.muted
      ? resolveColorValue(colorKey.muted)
      : style === 'solid'
        ? 'rgba(255,255,255,0.84)'
        : resolveColorWithAlpha(text, 0.72);

    return {
      background,
      border,
      text,
      muted,
      marker,
      className: colorKey.className,
    };
  }

  const raw = typeof colorKey === 'string' && colorKey.trim() ? colorKey.trim() : 'blue';
  const cacheKey = `${raw}::${style}::${isDark ? '1' : '0'}::${canvasBg}`;
  const cached = EVENT_CARD_COLOR_CACHE.get(cacheKey);
  if (cached) return cached;

  const computed = computeStringEventCardColors(raw, style, isDark, canvasBg);
  if (EVENT_CARD_COLOR_CACHE.size < 2048) {
    EVENT_CARD_COLOR_CACHE.set(cacheKey, computed);
  }
  return computed;
}

function computeStringEventCardColors(
  raw: string,
  style: EventVisualStyle,
  isDark: boolean,
  canvasBg: string
): ResolvedEventCardColors {
  const lower = raw.toLowerCase();

  // 2. Direct Tailwind family name ('blue', 'violet', 'fuchsia', ...) -> rich curated shades
  if (isTailwindColorFamily(lower)) {
    const palette = EVENT_COLOR_PALETTES[lower];
    return formatPaletteForStyle(palette, style, isDark, canvasBg);
  }

  // 3. Specific Tailwind shade token (e.g. 'violet-500', 'bg-sky-700') -> respect exact shade as solid/marker
  const family = extractTailwindFamily(raw);
  const resolved = resolveColorValue(raw, TAILWIND_COLORS.blue['600']);
  if (family) {
    const familyPalette = EVENT_COLOR_PALETTES[family];
    const customShadePalette: EventColorPalette = {
      ...familyPalette,
      solidBg: resolved,
      solidText: getContrastingTextColor(resolved),
      dot: resolved,
    };
    return formatPaletteForStyle(customShadePalette, style, isDark, canvasBg);
  }

  // 4. Arbitrary CSS color (#hex, rgb, hsl, oklch, var(--brand), bg-[#7C3AED])
  if (style === 'solid') {
    const fg = getContrastingTextColor(resolved);
    return {
      background: resolved,
      border: resolved,
      text: fg,
      muted: fg === '#FFFFFF' ? 'rgba(255,255,255,0.84)' : 'rgba(15,23,42,0.72)',
      marker: fg === '#FFFFFF' ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.75)',
    };
  }

  if (style === 'outlined') {
    return {
      background: canvasBg,
      border: isDark ? resolveColorWithAlpha(resolved, 0.55) : resolved,
      text: isDark ? '#F8FAFC' : '#0F172A',
      muted: isDark ? '#CBD5E1' : '#475569',
      marker: resolved,
    };
  }

  return {
    background: resolveColorWithAlpha(resolved, isDark ? 0.24 : 0.12),
    border: resolveColorWithAlpha(resolved, isDark ? 0.45 : 0.34),
    text: isDark ? '#F8FAFC' : '#0F172A',
    muted: isDark ? '#CBD5E1' : '#475569',
    marker: resolved,
  };
}

function formatPaletteForStyle(
  palette: EventColorPalette,
  style: EventVisualStyle,
  isDark: boolean,
  canvasBg: string
): ResolvedEventCardColors {
  if (style === 'solid') {
    return {
      background: palette.solidBg,
      border: palette.solidBg,
      text: palette.solidText,
      muted: palette.solidText === '#FFFFFF' ? 'rgba(255,255,255,0.84)' : 'rgba(15,23,42,0.72)',
      marker: palette.solidText === '#FFFFFF' ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.75)',
    };
  }

  if (style === 'outlined') {
    return {
      background: canvasBg,
      border: isDark ? palette.tintedBorderDark : palette.dot,
      text: isDark ? palette.tintedTextDark : palette.tintedTextLight,
      muted: isDark ? palette.tintedMutedDark : palette.tintedMutedLight,
      marker: palette.dot,
    };
  }

  return isDark
    ? {
        background: palette.tintedBgDark,
        border: palette.tintedBorderDark,
        text: palette.tintedTextDark,
        muted: palette.tintedMutedDark,
        marker: palette.dot,
      }
    : {
        background: palette.tintedBgLight,
        border: palette.tintedBorderLight,
        text: palette.tintedTextLight,
        muted: palette.tintedMutedLight,
        marker: palette.dot,
      };
}
