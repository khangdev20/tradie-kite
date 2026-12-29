import React from 'react'
import { UIManager } from 'react-native'
import { i18n } from '../../src/i18n'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'

jest.mock('@react-navigation/native', () => jest.requireActual('@react-navigation/native'))
jest.mock('../../src/native/TMGlassDockNativeComponent', () => ({ __esModule: true, default: 'TMGlassDock' }))

it('keeps native dock selection controlled by navigation, including re-taps and cancelled presses', () => {
  const registered = jest.spyOn(UIManager, 'hasViewManagerConfig').mockImplementation(name => name === 'TMGlassDock')
  const { renderTabBar } = require('../../src/app/navigation/AppTabBar') as typeof import('../../src/app/navigation/AppTabBar')
  registered.mockRestore()
  const routes = ['Today', 'Jobs', 'Invoices', 'Profile'].map(name => ({ key: name + '-key', name }))
  const navigation = { navigate: jest.fn(), emit: jest.fn(() => ({ defaultPrevented: false })) }
  let tree!: ReactTestRenderer.ReactTestRenderer
  act(() => {
    tree = ReactTestRenderer.create(
      <ThemeProvider scheme="dark">{renderTabBar({ state: { routes, index: 1 }, navigation } as any)}</ThemeProvider>,
    )
  })
  const dock = tree.root.find(node => typeof node.props.configuration === 'string')
  const config = JSON.parse(dock.props.configuration)
  expect(config).toMatchObject({ dark: true, activeKey: 'Jobs-key' })
  expect(config.items.map((item: { label: string }) => item.label)).toEqual(routes.map(route => route.name))
  act(() => { i18n.changeLanguage('zh-Hans') })
  const translated = JSON.parse(dock.props.configuration)
  expect(translated.activeKey).toBe('Jobs-key')
  expect(translated.items.map((item: { label: string }) => item.label)).toEqual(['今天', '工作', '发票', '我的'])
  const select = (routeKey: string) => dock.props.onTabSelect({ nativeEvent: { routeKey } })
  select('missing')
  expect(navigation.emit).not.toHaveBeenCalled()
  select('Jobs-key')
  expect(navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Jobs-key', canPreventDefault: true })
  navigation.emit.mockReturnValueOnce({ defaultPrevented: true })
  select('Invoices-key')
  expect(navigation.navigate).not.toHaveBeenCalled()
  select('Profile-key')
  expect(navigation.navigate).toHaveBeenCalledWith('Profile', undefined)
  act(() => tree.unmount())
  i18n.changeLanguage('en-AU')
})
