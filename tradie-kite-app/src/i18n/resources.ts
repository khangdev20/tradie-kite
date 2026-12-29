import commonEnAu from './locales/en-AU/common.json'
import commonZhHans from './locales/zh-Hans/common.json'
import mainEnAu from './locales/en-AU/main.json'
import mainZhHans from './locales/zh-Hans/main.json'

export const resources = {
  'en-AU': {
    common: { ...commonEnAu, ...mainEnAu, ...(__DEV__ ? require('./locales/en-AU/aiInvoice.json') : {}) },
  },
  'zh-Hans': {
    common: { ...commonZhHans, ...mainZhHans, ...(__DEV__ ? require('./locales/zh-Hans/aiInvoice.json') : {}) },
  },
} as const
