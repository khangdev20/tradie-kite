// ADR-0145 keeps the brand and form together, with no decorative invoice.
import React from 'react'
import { Keyboard, StatusBar, StyleSheet, useWindowDimensions } from 'react-native'
import { I18nextProvider } from 'react-i18next'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import { LoginScreen } from '../../../src/screens/auth/LoginScreen'
import { createI18nInstance } from '../../../src/i18n'

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ default: jest.fn() }))
jest.mock('../../../src/services/apiService', () => ({ ApiError: class ApiError extends Error {} }))
jest.mock('../../../src/services/authPreferences', () => ({
  AuthPreferences: { getSignInTab: () => 'mobile', setSignInTab: jest.fn() },
}))
jest.mock('../../../src/store/auth.store', () => ({
  useAuthStore: () => ({ clearError: mockClearError, isLoading: false, needsReauth: false, error: null }),
}))
const mockClearError = () => {}
const i18n = createI18nInstance()

const keyboard: Record<string, () => void> = {}
const listeners: Record<string, () => void> = {}
const navigation = {
  navigate: jest.fn(),
  addListener: jest.fn((event: string, callback: () => void) => {
    listeners[event] = callback
    return () => {}
  }),
}

let r: ReactTestRenderer.ReactTestRenderer
let barStyle: jest.SpyInstance

beforeEach(async () => {
  await i18n.changeLanguage('en-AU')
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  jest.spyOn(Keyboard, 'addListener').mockImplementation((event: any, callback: any) => {
    keyboard[event.replace('Will', 'Did')] = callback
    return { remove: () => {} } as any
  })
  barStyle = jest.spyOn(StatusBar, 'setBarStyle').mockImplementation(() => {})
  await act(async () => {
    r = ReactTestRenderer.create(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider scheme="light"><LoginScreen navigation={navigation} route={{}} /></ThemeProvider>
      </I18nextProvider>,
    )
  })
})

afterEach(async () => {
  await act(async () => r.unmount())
  jest.restoreAllMocks()
})

const headline = () =>
  r.root.findAll((n) => String(n.type) === 'Text' && n.props.accessibilityRole === 'header' && n.props.children === i18n.t('auth.tagline'))
const receipt = () => r.root.findAll((n) => String(n.type) === 'View' && n.props.testID === 'sign-in-receipt')

describe('sign-in header', () => {
  it('keeps the heading, brand and mobile action together without sample billing data', () => {
    expect(headline()).toHaveLength(1)
    expect(receipt()).toHaveLength(0)
    expect(r.root.findByProps({ accessibilityLabel: 'TradieKite' })).toBeTruthy()
    expect(r.root.findByProps({ label: 'Text me a code' })).toBeTruthy()
  })

  it('stacks both sign-in methods on a narrow screen with large text', async () => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 })
    await act(async () => { await i18n.changeLanguage('zh-Hans') })
    const modes = r.root.findByProps({ accessibilityRole: 'radiogroup', accessibilityLabel: '登录方式' })
    expect(StyleSheet.flatten(modes.props.style).flexDirection).toBe('column')
    expect(r.root.findByProps({ label: '发送验证码' })).toBeTruthy()
  })

  it('makes room for the headline when text is enlarged', async () => {
    jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 })
    await act(async () => keyboard.keyboardDidShow())
    await act(async () => keyboard.keyboardDidHide())
    expect(headline()).toHaveLength(1)
    expect(receipt()).toHaveLength(0)
  })

  it('gets out of the way while the keyboard is open', async () => {
    await act(async () => keyboard.keyboardDidShow())
    expect(headline()).toHaveLength(0)
    expect(receipt()).toHaveLength(0)
    await act(async () => keyboard.keyboardDidHide())
    expect(headline()).toHaveLength(1)
  })

  it('uses a light status bar only while this screen is in front', () => {
    expect(barStyle).toHaveBeenLastCalledWith('light-content')
    act(() => listeners.blur())
    expect(barStyle).toHaveBeenLastCalledWith('dark-content')
    act(() => listeners.focus())
    expect(barStyle).toHaveBeenLastCalledWith('light-content')
  })

  it('gives the main button the board’s arrow', () => {
    const [button] = r.root.findAll((n) => n.props.label === 'Text me a code')
    expect(button.props.trailingIcon).toBe('arrowRight')
  })
})
