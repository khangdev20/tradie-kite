import i18next from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import { getLocales } from 'react-native-localize'
import { LanguageStorage } from '../services/languageStorage'
import { DEFAULT_LOCALE, resolveInitialLocale, SUPPORTED_LOCALES } from './locale'
import { resources } from './resources'

export function createI18nInstance() {
  const instance = i18next.createInstance()
  const savedLanguage = LanguageStorage.getLanguage()
  const deviceLocales = getLocales().map((locale) => locale.languageTag)
  const language = resolveInitialLocale(savedLanguage, deviceLocales)

  instance.use(initReactI18next)
  instance.init({
    resources,
    defaultNS: 'common',
    lng: language,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
  })

  return instance
}

export const i18n = createI18nInstance()

export function useAppTranslation() {
  const { t, i18n: instance } = useTranslation('common')
  return { t, language: instance.language, isChinese: instance.language === 'zh-Hans' }
}

export default i18n
