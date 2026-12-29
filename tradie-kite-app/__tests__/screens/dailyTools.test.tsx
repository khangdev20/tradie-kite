import React from 'react'
import { Linking } from 'react-native'
import Renderer, { act } from 'react-test-renderer'
import { AppText, TextField, ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { DeadlinesScreen } from '../../src/screens/jobs/DeadlinesScreen'
import { KnockoffScreen } from '../../src/screens/jobs/KnockoffScreen'
import { SuppliesScreen } from '../../src/screens/supplies/SuppliesScreen'

let mockRole = 'owner'
const mockLocate = jest.fn()
jest.mock('../../src/hooks/useActiveRole', () => ({ useActiveRole: () => mockRole }))
jest.mock('../../src/services/apiService', () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }))
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: { getCurrentPosition: (...args: unknown[]) => mockLocate(...args) },
}))

const navigate = jest.fn()
const navigation: any = { goBack: jest.fn(), getParent: () => ({ navigate }) }
const get = api.get as jest.Mock
let view: Renderer.ReactTestRenderer
const render = async (element: React.ReactElement) => {
  await act(async () => {
    view = Renderer.create(<ThemeProvider scheme="light">{element}</ThemeProvider>)
  })
}
const action = (name: string) =>
  view.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === name)[0]
const press = async (name: string) => {
  await act(async () => {
    action(name).props.onPress()
  })
}
const text = () =>
  view.root
    .findAllByType(AppText)
    .map((n) => n.props.children)
    .join(' ')
const fill = async (label: string, value: string) => {
  await act(async () => {
    view.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value)
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockRole = 'owner'
  mockLocate.mockImplementation((success) => success({ coords: { latitude: -27, longitude: 153 } }))
})
afterEach(async () => {
  await act(async () => view.unmount())
  jest.restoreAllMocks()
})

it('previews the switches, reply and days locally', async () => {
  await render(<KnockoffScreen navigation={navigation} route={{} as any} />)
  expect(text()).toContain('Preview only')
  await press('Knock-off mode, quiet from 4:30 PM, preview only')
  expect(action('Knock-off mode, quiet from 4:30 PM, preview only').props.accessibilityState.checked).toBe(false)
  await press('Sunday')
  expect(action('Sunday').props.accessibilityState.checked).toBe(true)
  expect(text()).toContain('Reply preview')
  await press('Auto-reply to customers')
  expect(text()).not.toContain('Reply preview')
  expect(api.post).not.toHaveBeenCalled()
})

it.each(['manager', 'tradie'])('hides the tax report for %s', async (role) => {
  mockRole = role
  await render(<DeadlinesScreen navigation={navigation} route={{} as any} />)
  expect(action('Tax report')).toBeUndefined()
})

it('separates the real tax report from sample dates, cancels and saves one local deadline', async () => {
  await render(<DeadlinesScreen navigation={navigation} route={{} as any} />)
  expect(text()).toContain('Sample data')
  expect(text()).toContain('Sample dates and local entries only')
  expect(text()).toContain('Ute registration')
  expect(text().indexOf('Ute registration')).toBeLessThan(text().indexOf('12 Dec'))
  await press('Tax report')
  expect(navigate).toHaveBeenCalledWith('Profile', { screen: 'TaxReport', initial: false })
  await press('Add a deadline')
  await fill('Deadline name', 'Discard this')
  await press('Cancel')
  await press('Add a deadline')
  expect(view.root.findAllByType(TextField)[0].props.value).toBe('')
  expect(action('Save deadline').props.accessibilityState.disabled).toBe(true)
  await fill('Deadline name', 'Renew registration')
  await fill('Deadline due date', 'Wednesday 23 September 2027')
  const save = action('Save deadline').props.onPress
  await act(async () => {
    save()
    save()
  })
  expect(text()).toContain('Added locally')
  expect(text().match(/Renew registration/g)).toHaveLength(1)
  expect(text()).toContain('Wednesday 23 September 2027')
  expect(api.post).not.toHaveBeenCalled()
})

it.each([
  [1, 'Location permission'],
  [2, 'Could not find your location'],
  [3, 'Location timed out'],
] as const)('distinguishes location error %s from empty results', async (code, message) => {
  mockLocate.mockImplementationOnce((_success, fail) => fail({ code }))
  await render(<SuppliesScreen navigation={navigation} />)
  expect(text()).toContain(message)
  expect(text()).not.toContain('No Suppliers Found')
  expect(get).not.toHaveBeenCalled()
})

const store = {
  id: 's1',
  name: 'Supply shop',
  address: '4 Short St',
  distanceMeters: 400,
  latitude: -27,
  longitude: 153,
  isTradeFocused: true,
}
it('opens the correct map and does not classify unknown hours as open', async () => {
  get.mockResolvedValueOnce({ data: { suppliers: [store] } })
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  await render(<SuppliesScreen navigation={navigation} />)
  expect(text()).toContain('Hours unavailable')
  await press('Supply shop, 400m, 4 Short St, Hours unavailable, Trade')
  expect(open).toHaveBeenCalledWith('https://maps.google.com/maps?q=-27,153')
  await press('Open now')
  expect(text()).toContain('No matching suppliers')
  await press('Show all')
  expect(text()).toContain('Supply shop')
})

it('keeps directions and hours with the correct store after filtering', async () => {
  get.mockResolvedValueOnce({ data: { suppliers: [
    { ...store, openNow: false },
    { ...store, id: 's2', name: 'Tools', openNow: true, longitude: 152 },
  ] } })
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  await render(<SuppliesScreen navigation={navigation} />)
  expect(action('Supply shop, 400m, 4 Short St, Closed, Trade')).toBeDefined()
  await press('Open now')
  expect(text()).not.toContain('Supply shop')
  await press('Tools, 400m, 4 Short St, Open, Trade')
  expect(open).toHaveBeenCalledWith('https://maps.google.com/maps?q=-27,152')
})

it('only shows the empty state on a valid empty search', async () => {
  get.mockResolvedValueOnce({ data: { suppliers: [] } })
  await render(<SuppliesScreen navigation={navigation} />)
  expect(text()).toContain('No Suppliers Found')
})

it.each(['mock', 'fallback'])(
  'marks %s stores as examples and prevents directions to synthetic coordinates',
  async (source) => {
    get.mockResolvedValueOnce({ data: { source, suppliers: [{ ...store, openNow: true }] } })
    await render(<SuppliesScreen navigation={navigation} />)
    expect(text()).toContain('Sample locations')
    expect(view.root.findAll((n) => n.props.accessibilityHint === 'Opens this supplier in Maps')).toHaveLength(0)
    await press('Open now')
    expect(text()).not.toContain('Supply shop')
  },
)
