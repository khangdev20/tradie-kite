import english from '../../src/i18n/locales/en-AU/main.json'
import chinese from '../../src/i18n/locales/zh-Hans/main.json'

function placeholders(copy: Record<string, Record<string, string>>) {
  return Object.entries(copy).flatMap(([section, messages]) =>
    Object.entries(messages).map(([key, value]) => {
      expect(value.trim()).not.toBe('')
      return [`${section}.${key}`, (value.match(/{{\w+}}/g) ?? []).sort()]
    }),
  ).sort()
}

it('provides the same main screen messages and interpolation values in both languages', () => {
  expect(placeholders(chinese)).toEqual(placeholders(english))
})
