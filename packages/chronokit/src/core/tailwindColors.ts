/**
 * Full Tailwind CSS color palette + universal color resolver.
 * Supports:
 * - Tailwind color tokens: 'blue-600', 'violet-500', 'slate-950', 'emerald-500/20'
 * - Tailwind utility prefixes: 'bg-sky-500', 'text-rose-600', 'border-zinc-200', 'bg-[#7C3AED]'
 * - Tailwind family shorthands: 'blue', 'rose', 'violet', 'sky', 'fuchsia', ...
 * - Raw CSS colors: '#hex', 'rgb(...)', 'hsl(...)', 'oklch(...)', 'var(--brand)'
 */

export type TailwindColorFamily =
  | 'slate'
  | 'gray'
  | 'zinc'
  | 'neutral'
  | 'stone'
  | 'red'
  | 'orange'
  | 'amber'
  | 'yellow'
  | 'lime'
  | 'green'
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'sky'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'purple'
  | 'fuchsia'
  | 'pink'
  | 'rose';

export type TailwindShade =
  | '50'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | '950';

export const TAILWIND_COLORS: Record<TailwindColorFamily, Record<TailwindShade, string>> = {
  slate: {
    '50': '#F8FAFC',
    '100': '#F1F5F9',
    '200': '#E2E8F0',
    '300': '#CBD5E1',
    '400': '#94A3B8',
    '500': '#64748B',
    '600': '#475569',
    '700': '#334155',
    '800': '#1E293B',
    '900': '#0F172A',
    '950': '#020617',
  },
  gray: {
    '50': '#F9FAFB',
    '100': '#F3F4F6',
    '200': '#E5E7EB',
    '300': '#D1D5DB',
    '400': '#9CA3AF',
    '500': '#6B7280',
    '600': '#4B5563',
    '700': '#374151',
    '800': '#1F2937',
    '900': '#111827',
    '950': '#030712',
  },
  zinc: {
    '50': '#FAFAFA',
    '100': '#F4F4F5',
    '200': '#E4E4E7',
    '300': '#D4D4D8',
    '400': '#A1A1AA',
    '500': '#71717A',
    '600': '#52525B',
    '700': '#3F3F46',
    '800': '#27272A',
    '900': '#18181B',
    '950': '#09090B',
  },
  neutral: {
    '50': '#FAFAFA',
    '100': '#F5F5F5',
    '200': '#E5E5E5',
    '300': '#D4D4D4',
    '400': '#A3A3A3',
    '500': '#737373',
    '600': '#525252',
    '700': '#404040',
    '800': '#262626',
    '900': '#171717',
    '950': '#0A0A0A',
  },
  stone: {
    '50': '#FAFAF9',
    '100': '#F5F5F4',
    '200': '#E7E5E4',
    '300': '#D6D3D1',
    '400': '#A8A29E',
    '500': '#78716C',
    '600': '#57534E',
    '700': '#44403C',
    '800': '#292524',
    '900': '#1C1917',
    '950': '#0C0A09',
  },
  red: {
    '50': '#FEF2F2',
    '100': '#FEE2E2',
    '200': '#FECACA',
    '300': '#FCA5A5',
    '400': '#F87171',
    '500': '#EF4444',
    '600': '#DC2626',
    '700': '#B91C1C',
    '800': '#991B1B',
    '900': '#7F1D1D',
    '950': '#450A0A',
  },
  orange: {
    '50': '#FFF7ED',
    '100': '#FFEDD5',
    '200': '#FED7AA',
    '300': '#FDBA74',
    '400': '#FB923C',
    '500': '#F97316',
    '600': '#EA580C',
    '700': '#C2410C',
    '800': '#9A3412',
    '900': '#7C2D12',
    '950': '#431407',
  },
  amber: {
    '50': '#FFFBEB',
    '100': '#FEF3C7',
    '200': '#FDE68A',
    '300': '#FCD34D',
    '400': '#FBBF24',
    '500': '#F59E0B',
    '600': '#D97706',
    '700': '#B45309',
    '800': '#92400E',
    '900': '#78350F',
    '950': '#451A03',
  },
  yellow: {
    '50': '#FEFCE8',
    '100': '#FEF9C3',
    '200': '#FEF08A',
    '300': '#FDE047',
    '400': '#FACC15',
    '500': '#EAB308',
    '600': '#CA8A04',
    '700': '#A16207',
    '800': '#854D0E',
    '900': '#713F12',
    '950': '#422006',
  },
  lime: {
    '50': '#F7FEE7',
    '100': '#ECFCCB',
    '200': '#D9F99D',
    '300': '#BEF264',
    '400': '#A3E635',
    '500': '#84CC16',
    '600': '#65A30D',
    '700': '#4D7C0F',
    '800': '#3F6212',
    '900': '#365314',
    '950': '#1A2E05',
  },
  green: {
    '50': '#F0FDF4',
    '100': '#DCFCE7',
    '200': '#BBF7D0',
    '300': '#86EFAC',
    '400': '#4ADE80',
    '500': '#22C55E',
    '600': '#16A34A',
    '700': '#15803D',
    '800': '#166534',
    '900': '#14532D',
    '950': '#052E16',
  },
  emerald: {
    '50': '#ECFDF5',
    '100': '#D1FAE5',
    '200': '#A7F3D0',
    '300': '#6EE7B7',
    '400': '#34D399',
    '500': '#10B981',
    '600': '#059669',
    '700': '#047857',
    '800': '#065F46',
    '900': '#064E3B',
    '950': '#022C22',
  },
  teal: {
    '50': '#F0FDFA',
    '100': '#CCFBF1',
    '200': '#99F6E4',
    '300': '#5EEAD4',
    '400': '#2DD4BF',
    '500': '#14B8A6',
    '600': '#0D9488',
    '700': '#0F766E',
    '800': '#115E59',
    '900': '#134E4A',
    '950': '#042F2E',
  },
  cyan: {
    '50': '#ECFEFF',
    '100': '#CFFAFE',
    '200': '#A5F3FC',
    '300': '#67E8F9',
    '400': '#22D3EE',
    '500': '#06B6D4',
    '600': '#0891B2',
    '700': '#0E7490',
    '800': '#155E75',
    '900': '#164E63',
    '950': '#083344',
  },
  sky: {
    '50': '#F0F9FF',
    '100': '#E0F2FE',
    '200': '#BAE6FD',
    '300': '#7DD3FC',
    '400': '#38BDF8',
    '500': '#0EA5E9',
    '600': '#0284C7',
    '700': '#0369A1',
    '800': '#075985',
    '900': '#0C4A6E',
    '950': '#082F49',
  },
  blue: {
    '50': '#EFF6FF',
    '100': '#DBEAFE',
    '200': '#BFDBFE',
    '300': '#93C5FD',
    '400': '#60A5FA',
    '500': '#3B82F6',
    '600': '#2563EB',
    '700': '#1D4ED8',
    '800': '#1E40AF',
    '900': '#1E3A8A',
    '950': '#172554',
  },
  indigo: {
    '50': '#EEF2FF',
    '100': '#E0E7FF',
    '200': '#C7D2FE',
    '300': '#A5B4FC',
    '400': '#818CF8',
    '500': '#6366F1',
    '600': '#4F46E5',
    '700': '#4338CA',
    '800': '#3730A3',
    '900': '#312E81',
    '950': '#1E1B4B',
  },
  violet: {
    '50': '#F5F3FF',
    '100': '#EDE9FE',
    '200': '#DDD6FE',
    '300': '#C4B5FD',
    '400': '#A78BFA',
    '500': '#8B5CF6',
    '600': '#7C3AED',
    '700': '#6D28D9',
    '800': '#5B21B6',
    '900': '#4C1D95',
    '950': '#2E1065',
  },
  purple: {
    '50': '#FAF5FF',
    '100': '#F3E8FF',
    '200': '#E9D5FF',
    '300': '#D8B4FE',
    '400': '#C084FC',
    '500': '#A855F7',
    '600': '#9333EA',
    '700': '#7E22CE',
    '800': '#6B21A8',
    '900': '#581C87',
    '950': '#3B0764',
  },
  fuchsia: {
    '50': '#FDF4FF',
    '100': '#FAE8FF',
    '200': '#F5D0FE',
    '300': '#F0ABFC',
    '400': '#E879F9',
    '500': '#D946EF',
    '600': '#C026D3',
    '700': '#A21CAF',
    '800': '#86198F',
    '900': '#701A75',
    '950': '#4A044E',
  },
  pink: {
    '50': '#FDF2F8',
    '100': '#FCE7F3',
    '200': '#FBCFE8',
    '300': '#F9A8D4',
    '400': '#F472B6',
    '500': '#EC4899',
    '600': '#DB2777',
    '700': '#BE185D',
    '800': '#9D174D',
    '900': '#831843',
    '950': '#500724',
  },
  rose: {
    '50': '#FFF1F2',
    '100': '#FFE4E6',
    '200': '#FECDD3',
    '300': '#FDA4AF',
    '400': '#FB7185',
    '500': '#F43F5E',
    '600': '#E11D48',
    '700': '#BE123C',
    '800': '#9F1239',
    '900': '#881337',
    '950': '#4C0519',
  },
};

const HEX_SHORT_RE = /^#([0-9a-f]{3})$/i;
const HEX_FULL_RE = /^#([0-9a-f]{6})$/i;
const TW_PREFIX_RE = /^(?:bg|text|border|ring|accent|fill|stroke)-/;

export function normalizeHex(hex: string): string | null {
  const trimmed = hex.trim();
  const shortMatch = HEX_SHORT_RE.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const fullMatch = HEX_FULL_RE.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1]}`.toUpperCase();
  }
  return null;
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeHex(hex);
  if (!normalized) return `rgba(37, 99, 235, ${alpha})`;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(clampedAlpha.toFixed(3))})`;
}

export function isTailwindColorFamily(value: string): value is TailwindColorFamily {
  return Object.prototype.hasOwnProperty.call(TAILWIND_COLORS, value);
}

const COLOR_VALUE_CACHE = new Map<string, string>();
const CONTRAST_COLOR_CACHE = new Map<string, string>();

/**
 * Parses any Tailwind color token, prefixed Tailwind class ('bg-violet-600', 'text-slate-900',
 * 'bg-[#7C3AED]', 'sky-500/25'), or raw CSS color into a resolved CSS color string.
 */
export function resolveColorValue(input: string | undefined, fallback = '#2563EB'): string {
  if (!input || !input.trim()) return fallback;
  const raw = input.trim();
  const cacheKey = `${raw}::${fallback}`;
  const cached = COLOR_VALUE_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;

  const computed = computeColorValueUncached(raw, fallback);
  if (COLOR_VALUE_CACHE.size < 2048) {
    COLOR_VALUE_CACHE.set(cacheKey, computed);
  }
  return computed;
}

function computeColorValueUncached(raw: string, fallback: string): string {
  // Pass through CSS functions / variables directly
  if (/^(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color-mix|var)\(/i.test(raw)) {
    return raw;
  }

  // Raw hex
  const directHex = normalizeHex(raw);
  if (directHex) return directHex;

  // Strip optional Tailwind utility prefix ('bg-', 'text-', 'border-', etc.)
  let token = raw.replace(TW_PREFIX_RE, '');

  // Handle arbitrary bracket syntax: bg-[#7C3AED] or [var(--brand)]
  const bracketMatch = /^\[(.+?)\](?:\/(\d{1,3}))?$/.exec(token);
  if (bracketMatch) {
    const inner = bracketMatch[1].trim();
    const opacityPart = bracketMatch[2];
    const resolvedInner = resolveColorValue(inner, fallback);
    if (opacityPart) {
      return resolveColorWithAlpha(resolvedInner, Number(opacityPart) / 100);
    }
    return resolvedInner;
  }

  // Handle opacity modifier: 'blue-600/20' or 'white/80'
  let opacity: number | null = null;
  const slashIdx = token.indexOf('/');
  if (slashIdx !== -1) {
    const opacityStr = token.slice(slashIdx + 1);
    const parsedOpacity = Number(opacityStr);
    if (!Number.isNaN(parsedOpacity)) {
      opacity = parsedOpacity / 100;
    }
    token = token.slice(0, slashIdx);
  }

  const lower = token.toLowerCase();
  if (lower === 'white') {
    return opacity !== null ? hexToRgba('#FFFFFF', opacity) : '#FFFFFF';
  }
  if (lower === 'black') {
    return opacity !== null ? hexToRgba('#000000', opacity) : '#000000';
  }
  if (lower === 'transparent') {
    return 'transparent';
  }

  // Exact Tailwind family + shade: e.g. 'violet-600'
  const shadeMatch = /^([a-z]+)-(\d{2,3})$/.exec(lower);
  if (shadeMatch) {
    const [, family, shade] = shadeMatch;
    if (isTailwindColorFamily(family)) {
      const shadeHex = TAILWIND_COLORS[family][shade as TailwindShade];
      if (shadeHex) {
        return opacity !== null ? hexToRgba(shadeHex, opacity) : shadeHex;
      }
    }
  }

  // Tailwind family shorthand: e.g. 'violet' -> violet-600
  if (isTailwindColorFamily(lower)) {
    const baseHex = TAILWIND_COLORS[lower]['600'];
    return opacity !== null ? hexToRgba(baseHex, opacity) : baseHex;
  }

  // Fallback: return raw string (supports named CSS colors like 'rebeccapurple')
  return raw;
}

/**
 * Applies opacity cleanly to either a Tailwind token, hex color, or CSS variable / modern color function.
 */
export function resolveColorWithAlpha(input: string, alpha: number): string {
  const resolved = resolveColorValue(input);
  const hex = normalizeHex(resolved);
  if (hex) {
    return hexToRgba(hex, alpha);
  }
  const pct = Math.round(Math.max(0, Math.min(1, alpha)) * 100);
  return `color-mix(in srgb, ${resolved} ${pct}%, transparent)`;
}

/**
 * Picks an accessible foreground text color (#FFFFFF or #0F172A) for any resolved color.
 */
export function getContrastingTextColor(input: string): string {
  const cached = CONTRAST_COLOR_CACHE.get(input);
  if (cached !== undefined) return cached;

  const resolved = resolveColorValue(input);
  const hex = normalizeHex(resolved);
  if (!hex) return '#FFFFFF';

  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  const contrast = luminance > 0.52 ? '#0F172A' : '#FFFFFF';
  if (CONTRAST_COLOR_CACHE.size < 1024) {
    CONTRAST_COLOR_CACHE.set(input, contrast);
  }
  return contrast;
}

/**
 * Extracts a Tailwind family name if the input directly matches a family or `family-shade`.
 */
export function extractTailwindFamily(input: string | undefined): TailwindColorFamily | null {
  if (!input) return null;
  const cleaned = input.trim().replace(TW_PREFIX_RE, '').split('/')[0].toLowerCase();
  if (isTailwindColorFamily(cleaned)) return cleaned;
  const match = /^([a-z]+)-(\d{2,3})$/.exec(cleaned);
  if (match && isTailwindColorFamily(match[1])) {
    return match[1];
  }
  return null;
}

/**
 * Returns a 6-digit hex value if the input resolves to hex (for native `<input type="color">` controls).
 */
export function toInputHex(input: string | undefined, fallback = '#2563EB'): string {
  const resolved = resolveColorValue(input, fallback);
  return normalizeHex(resolved) ?? fallback;
}
