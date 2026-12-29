import { MMKV } from 'react-native-mmkv'

const preferencesStorage = new MMKV({
  id: 'app-preferences',
})

const THEME_ID_KEY = 'theme_id'
const THEME_SCHEME_KEY = 'theme_scheme'

export const ThemeStorage = {
  getThemeId: (): string | null => {
    return preferencesStorage.getString(THEME_ID_KEY) ?? null
  },

  setThemeId: (themeId: string): void => {
    preferencesStorage.set(THEME_ID_KEY, themeId)
  },

  getScheme: (): string | null => {
    return preferencesStorage.getString(THEME_SCHEME_KEY) ?? null
  },

  setScheme: (scheme: string): void => {
    preferencesStorage.set(THEME_SCHEME_KEY, scheme)
  },

  clearTheme: (): void => {
    preferencesStorage.delete(THEME_ID_KEY)
    preferencesStorage.delete(THEME_SCHEME_KEY)
  },
}
