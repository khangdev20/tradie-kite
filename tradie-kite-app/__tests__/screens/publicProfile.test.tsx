import React from 'react'
import Renderer, { act } from 'react-test-renderer'
import { Button, SwitchRow, TextField, ThemeProvider } from '@tradiemate/ui-native'
import { PublicProfileScreen } from '../../src/screens/profile/PublicProfileScreen'
import api from '../../src/services/apiService'

jest.mock('../../src/services/apiService', () => ({ __esModule: true, ApiError: class extends Error {}, default: { get: jest.fn(), patch: jest.fn() } }))

it('loads the private settings, publishes the reviewed draft, then unpublishes despite invalid draft edits', async () => {
  const privateSettings = {
    publicProfileEnabled: false,
    publicProfileSlug: null,
    businessName: 'Fixture Co',
    firstName: 'A',
    lastName: 'B',
    tradeType: 'PLUMBER',
    hourlyRateCents: 9750,
    hourlyRatePublic: false,
    calloutFeeCents: 0,
    availableNow: false,
    emergencyCallouts: false,
    serviceSuburbs: ['Paddington'],
  }
  const published = { ...privateSettings, publicProfileEnabled: true, publicProfileSlug: 'fixture-co' }
  ;(api.get as jest.Mock).mockResolvedValue({ data: privateSettings })
  ;(api.patch as jest.Mock)
    .mockResolvedValueOnce({ data: published })
    .mockResolvedValueOnce({ data: { ...published, publicProfileEnabled: false } })
  let tree!: Renderer.ReactTestRenderer
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <PublicProfileScreen navigation={{ goBack: jest.fn() } as never} route={{ key: 'p', name: 'PublicProfile' }} />
      </ThemeProvider>,
    )
  })
  const input = (label: string) => tree.root.findAllByType(TextField).find(f => f.props.label === label)!
  const button = (label: string) => tree.root.findAllByType(Button).find(b => b.props.label === label)!
  await act(async () => input('Profile link slug').props.onChangeText('fixture-co'))
  await act(async () => button('Publish profile').props.onPress())
  expect(api.patch).toHaveBeenCalledWith(
    '/tradies/profile/public',
    expect.objectContaining({
      slug: 'fixture-co',
      enabled: true,
      hourlyRateCents: 9750,
      hourlyRatePublic: false,
      serviceSuburbs: ['Paddington'],
    }),
  )
  await act(async () => input('Hourly rate (AUD)').props.onChangeText('invalid'))
  await act(async () => button('Remove from Find a Tradie').props.onPress())
  expect(api.patch).toHaveBeenLastCalledWith('/tradies/profile/public', { enabled: false })
  expect(button('Publish profile')).toBeDefined()
  await act(async () => tree.unmount())
})

it('requires timezone and valid daily ranges, and explicitly removes matching hours on opt-out', async () => {
  const profile = {
    publicProfileEnabled: true,
    publicProfileSlug: 'test',
    tradeType: 'PLUMBER',
    serviceSuburbs: ['Bardon'],
    specialtyOptions: ['Blocked drains'],
    tradeSpecialties: [],
    matchTimezone: 'Australia/Brisbane',
    matchHours: null,
  }
  ;(api.get as jest.Mock).mockResolvedValue({ data: profile })
  ;(api.patch as jest.Mock).mockClear().mockImplementation(async (_, body) => ({ data: { ...profile, ...body } }))
  let tree!: Renderer.ReactTestRenderer
  await act(async () => {
    tree = Renderer.create(
      <ThemeProvider>
        <PublicProfileScreen navigation={{ goBack: jest.fn() } as never} route={{ key: 'p', name: 'PublicProfile' }} />
      </ThemeProvider>,
    )
  })
  const toggle = (title: string, on = true) =>
    act(async () =>
      tree.root
        .findAllByType(SwitchRow)
        .find(x => x.props.title === title)!
        .props.onValueChange(on),
    )
  const hours = (range: string) =>
    act(async () =>
      tree.root
        .findAllByType(TextField)
        .find(x => x.props.label === 'Monday hours')!
        .props.onChangeText(range),
    )
  const save = () =>
    act(async () =>
      tree.root
        .findAllByType(Button)
        .find(b => b.props.label === 'Save public profile')!
        .props.onPress(),
    )
  await toggle('Blocked drains')
  await toggle('Check my personal schedule')
  await save()
  expect(api.patch).not.toHaveBeenCalled()
  await toggle('Confirm time zone · Australia/Brisbane')
  await hours('17:00-08:00')
  await save()
  expect(api.patch).not.toHaveBeenCalled()
  await hours('08:00-17:00')
  await save()
  expect(api.patch).toHaveBeenLastCalledWith(
    '/tradies/profile/public',
    expect.objectContaining({
      tradeSpecialties: ['Blocked drains'],
      matchHours: { timezone: 'Australia/Brisbane', days: { mon: '08:00-17:00' } },
    }),
  )
  await toggle('Check my personal schedule', false)
  await save()
  expect(api.patch).toHaveBeenLastCalledWith('/tradies/profile/public', expect.objectContaining({ matchHours: null }))
  await act(async () => tree.unmount())
})
