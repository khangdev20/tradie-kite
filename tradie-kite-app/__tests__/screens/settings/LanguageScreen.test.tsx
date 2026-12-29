import React from 'react'
import ReactTestRenderer from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { SelectableRow } from '@tradiemate/ui-native'
import { LanguageStorage } from '../../../src/services/languageStorage'
import { createI18nInstance, i18n } from '../../../src/i18n'
import { LanguageScreen } from '../../../src/screens/settings/LanguageScreen'
import { useLanguageStore } from '../../../src/store/language.store'

describe('LanguageScreen', () => {
  it('moves the radio selection immediately and restores the native language on reset', async () => {
    useLanguageStore.getState().resetLanguage()
    let renderer!: ReactTestRenderer.ReactTestRenderer
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <I18nextProvider i18n={i18n}>
          <LanguageScreen navigation={{ goBack: jest.fn() }} />
        </I18nextProvider>,
      )
    })
    const options = () => renderer.root.findAllByType(SelectableRow)
    const selected = () => options().filter(row => row.props.selected).map(row => row.props.title)
    expect(options().every(row => row.props.accessibilityRole === 'radio')).toBe(true)
    expect(selected()).toEqual(['System default'])
    await ReactTestRenderer.act(async () => options()[1].props.onToggle())
    expect(selected()).toEqual(['简体中文'])
    expect(LanguageStorage.getLanguage()).toBe('zh-Hans')
    expect(createI18nInstance().language).toBe('zh-Hans')
    await ReactTestRenderer.act(async () => options()[2].props.onToggle())
    expect(selected()).toEqual(['System default'])
    expect(LanguageStorage.getLanguage()).toBeNull()
    await ReactTestRenderer.act(async () => renderer.unmount())
  })

  it('shows the language title and current option', async () => {
    useLanguageStore.getState().setLanguage('en-AU')
    const i18n = createI18nInstance()

    let renderer: ReactTestRenderer.ReactTestRenderer
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(
        <I18nextProvider i18n={i18n}>
          <LanguageScreen navigation={{ goBack: jest.fn() } as any} />
        </I18nextProvider>,
      )
    })

    const textContent = JSON.stringify(renderer!.toJSON())

    expect(textContent).toContain('Language')
    expect(textContent).toContain('English (Australia)')
    expect(textContent).toContain('Chinese (Simplified)')

    await ReactTestRenderer.act(() => {
      renderer!.unmount()
    })
  })
})
