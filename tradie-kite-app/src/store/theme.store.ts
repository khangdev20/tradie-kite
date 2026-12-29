import { create, type StoreApi, type UseBoundStore } from 'zustand'
import {
  DEFAULT_THEME_ID,
  isThemePresetId,
  type SchemePreference,
  type ThemePresetId,
} from '@tradiemate/ui-native'
import { ThemeStorage } from '../services/themeStorage'

export interface ThemeStoreState {
  themeId: ThemePresetId
  scheme: SchemePreference
  setThemeId: (themeId: ThemePresetId) => void
  setScheme: (scheme: SchemePreference) => void
  resetTheme: () => void
}

export interface ThemePersistence {
  getThemeId: () => string | null
  setThemeId: (themeId: string) => void
  getScheme: () => string | null
  setScheme: (scheme: string) => void
  clearTheme: () => void
}

function isSchemePreference(value: unknown): value is SchemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function createThemeStore(
  persistence: ThemePersistence,
): UseBoundStore<StoreApi<ThemeStoreState>> {
  const storedId = persistence.getThemeId()
  const storedScheme = persistence.getScheme()

  const initialThemeId: ThemePresetId = isThemePresetId(storedId)
    ? storedId
    : DEFAULT_THEME_ID
  const initialScheme: SchemePreference = isSchemePreference(storedScheme)
    ? storedScheme
    : 'system'

  return create<ThemeStoreState>((set) => ({
    themeId: initialThemeId,
    scheme: initialScheme,
    setThemeId: (themeId) => {
      const safeId = isThemePresetId(themeId) ? themeId : DEFAULT_THEME_ID
      persistence.setThemeId(safeId)
      set({ themeId: safeId })
    },
    setScheme: (scheme) => {
      const safeScheme: SchemePreference = isSchemePreference(scheme) ? scheme : 'system'
      persistence.setScheme(safeScheme)
      set({ scheme: safeScheme })
    },
    resetTheme: () => {
      persistence.clearTheme()
      set({ themeId: DEFAULT_THEME_ID, scheme: 'system' })
    },
  }))
}

export const useThemeStore = createThemeStore(ThemeStorage)
