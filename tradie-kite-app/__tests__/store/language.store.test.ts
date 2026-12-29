import { createLanguageStore } from '../../src/store/language.store'

describe('createLanguageStore', () => {
  it('only follows device changes when the system option is selected', () => {
    let device: 'zh-Hans' | 'en-AU' = 'en-AU'
    const storage = {
      getLanguage: () => 'en-AU',
      clearLanguage: jest.fn(),
      setLanguage: jest.fn(),
    }
    const service = { language: 'en-AU', changeLanguage: jest.fn() }
    const store = createLanguageStore(service, storage, () => device)
    expect(store.getState().followsSystem).toBe(false)
    device = 'zh-Hans'
    store.getState().syncDeviceLanguage()
    expect(service.changeLanguage).not.toHaveBeenCalled()
    store.getState().resetLanguage()
    expect(store.getState()).toMatchObject({ language: 'zh-Hans', followsSystem: true })
    device = 'en-AU'
    store.getState().syncDeviceLanguage()
    expect(store.getState().language).toBe('en-AU')
    expect(storage.setLanguage).not.toHaveBeenCalled()
    store.getState().setLanguage('en-AU')
    expect(store.getState().followsSystem).toBe(false)
  })

  it('sets a language, persists it, and asks i18next to change', () => {
    const changeLanguage = jest.fn()
    const storage = {
      setLanguage: jest.fn(),
      clearLanguage: jest.fn(),
      getLanguage: jest.fn(() => null),
    }
    const fakeI18n = {
      language: 'en-AU',
      changeLanguage,
    }

    const store = createLanguageStore(
      fakeI18n as any,
      storage as any,
      () => 'en-AU',
    )

    store.getState().setLanguage('zh-Hans')

    expect(store.getState().language).toBe('zh-Hans')
    expect(storage.setLanguage).toHaveBeenCalledWith('zh-Hans')
    expect(changeLanguage).toHaveBeenCalledWith('zh-Hans')
  })

  it('resets to the default language and clears persistence', () => {
    const changeLanguage = jest.fn()
    const storage = {
      setLanguage: jest.fn(),
      clearLanguage: jest.fn(),
      getLanguage: jest.fn(() => null),
    }
    const fakeI18n = {
      language: 'zh-Hans',
      changeLanguage,
    }

    const store = createLanguageStore(
      fakeI18n as any,
      storage as any,
      () => 'en-AU',
    )

    store.getState().resetLanguage()

    expect(store.getState().language).toBe('en-AU')
    expect(storage.clearLanguage).toHaveBeenCalled()
    expect(changeLanguage).toHaveBeenCalledWith('en-AU')
  })

  it('resets to the resolved device language when available', () => {
    const changeLanguage = jest.fn()
    const storage = {
      setLanguage: jest.fn(),
      clearLanguage: jest.fn(),
      getLanguage: jest.fn(() => null),
    }
    const fakeI18n = {
      language: 'en-AU',
      changeLanguage,
    }

    const store = createLanguageStore(
      fakeI18n as any,
      storage as any,
      () => 'zh-Hans',
    )

    store.getState().resetLanguage()

    expect(store.getState().language).toBe('zh-Hans')
    expect(changeLanguage).toHaveBeenCalledWith('zh-Hans')
  })
})
