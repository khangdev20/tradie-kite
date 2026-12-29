import { create, type StoreApi, type UseBoundStore } from 'zustand'
import { getLocales } from 'react-native-localize'
import { matchSupportedLocale, resolveInitialLocale, SupportedLocale } from '../i18n/locale'
import { LanguageStorage } from '../services/languageStorage'
import { i18n } from '../i18n'

type LanguageStore = {
  language: SupportedLocale
  followsSystem: boolean
  syncDeviceLanguage: () => void
  setLanguage: (language: SupportedLocale) => void
  resetLanguage: () => void
}

type LanguageChangeService = {
  language: string
  changeLanguage: (language: string) => Promise<unknown> | unknown
}

type LanguagePersistence = {
  setLanguage: (language: string) => void
  clearLanguage: () => void
  getLanguage: () => string | null
}

export function createLanguageStore(
  changeService: LanguageChangeService,
  persistence: LanguagePersistence,
  resolveDeviceLanguage: () => SupportedLocale,
): UseBoundStore<StoreApi<LanguageStore>> {
  const initialLanguage = changeService.language as SupportedLocale

  return create<LanguageStore>((set, get) => ({
    followsSystem: matchSupportedLocale(persistence.getLanguage() ?? '') === null,
    syncDeviceLanguage: () => {
      if (!get().followsSystem) return
      const language = resolveDeviceLanguage()
      if (language === get().language) return
      changeService.changeLanguage(language)
      set({ language })
    },
    language: initialLanguage,
    setLanguage: (language) => {
      persistence.setLanguage(language)
      changeService.changeLanguage(language)
      set({ language, followsSystem: false })
    },
    resetLanguage: () => {
      const deviceLanguage = resolveDeviceLanguage()
      persistence.clearLanguage()
      changeService.changeLanguage(deviceLanguage)
      set({ language: deviceLanguage, followsSystem: true })
    },
  }))
}

export const useLanguageStore = createLanguageStore(
  i18n,
  LanguageStorage,
  () => resolveInitialLocale(null, getLocales().map((locale) => locale.languageTag)),
)
