import React, { createContext, useContext, useMemo } from 'react'
import { StyleSheet, useColorScheme } from 'react-native'
import { type ColorScheme, type Palette } from './palette'
import {
  DEFAULT_THEME_ID,
  THEME_SCHEMAS,
  getThemeSchema,
  type ThemePresetId,
} from './themes'
import { radius, size, space, type } from './tokens'

export interface Theme {
  themeId: ThemePresetId
  scheme: ColorScheme
  colors: Palette
  type: typeof type
  radius: typeof radius
  space: typeof space
  size: typeof size
}

const themeCache = new Map<string, Theme>()

export function buildTheme(
  scheme: ColorScheme,
  themeId: ThemePresetId = DEFAULT_THEME_ID,
): Theme {
  const key = `${themeId}:${scheme}`
  const existing = themeCache.get(key)
  if (existing) return existing
  const schema = getThemeSchema(themeId)
  const created: Theme = {
    themeId: schema.id,
    scheme,
    colors: schema.palettes[scheme],
    type,
    radius,
    space,
    size,
  }
  themeCache.set(key, created)
  return created
}

export const lightTheme = buildTheme('light', DEFAULT_THEME_ID)
export const darkTheme = buildTheme('dark', DEFAULT_THEME_ID)

// Default is light forest so components render without a provider (tests, previews).
const ThemeContext = createContext<Theme>(lightTheme)

export type SchemePreference = ColorScheme | 'system'

interface ThemeProviderProps {
  /** 'system' follows the OS setting. Defaults to 'system'. */
  scheme?: SchemePreference
  /** Active colour theme preset. Defaults to 'forest'. */
  themeId?: ThemePresetId
  children: React.ReactNode
}

export function ThemeProvider({
  scheme = 'system',
  themeId = DEFAULT_THEME_ID,
  children,
}: ThemeProviderProps) {
  const system = useColorScheme()
  const resolved: ColorScheme =
    scheme === 'system' ? (system === 'dark' ? 'dark' : 'light') : scheme
  const safeThemeId: ThemePresetId =
    themeId in THEME_SCHEMAS ? themeId : DEFAULT_THEME_ID
  const theme = useMemo(() => buildTheme(resolved, safeThemeId), [resolved, safeThemeId])
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
}

export function useTheme(): Theme {
  return useContext(ThemeContext)
}

/**
 * Build a themed StyleSheet hook once per module:
 *   const useStyles = makeStyles((t) => ({ root: { backgroundColor: t.colors.bg } }))
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (theme: Theme) => T) {
  const cache = new Map<string, T>()
  return function useStyles(): T {
    const theme = useTheme()
    return useMemo(() => {
      const key = `${theme.themeId}:${theme.scheme}`
      const hit = cache.get(key)
      if (hit) return hit
      const created = StyleSheet.create(factory(theme))
      cache.set(key, created)
      return created
    }, [theme])
  }
}
