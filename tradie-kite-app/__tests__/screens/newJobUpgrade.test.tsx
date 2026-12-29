import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { NewJobScreen } from '../../src/screens/jobs/NewJobScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLimitReached: () => false }),
}))
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: jest.fn() }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ status: 'online', isConnected: true }),
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

const mockApi = api as unknown as { post: jest.Mock }
const navigation = { navigate: jest.fn(), goBack: jest.fn() }
const live: Renderer[] = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(<ThemeProvider scheme={scheme}>{node}</ThemeProvider>)
  })
  live.push(r!)
  return r!
}

const collectText = (children: any): string => {
  if (children == null) return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(collectText).join('')
  if (children.props) return collectText(children.props.children)
  return ''
}
const texts = (r: Renderer) =>
  r.root.findAll((n) => String(n.type) === 'Text').map((n) => collectText(n.props.children))
const hasText = (r: Renderer, text: string) => texts(r).some((t) => t.includes(text))
const pressable = (r: Renderer, label: string) => {
  const matches = r.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label || n.props.label === label),
  )
  if (!matches.length) throw new Error(`No pressable found for "${label}"`)
  return matches[0]
}
const press = async (r: Renderer, label: string) => {
  await act(async () => {
    await pressable(r, label).props.onPress()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  mockApi.post.mockReset()
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
})

describe('ADR-0066: NewJobScreen & SchedulePickerSheet', () => {
  it('validates missing/invalid fields inline without showing a modal Fields Required alert', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const r = await render(<NewJobScreen navigation={navigation} />)

    await press(r, 'Save job')

    expect(alertSpy).not.toHaveBeenCalled()
    expect(hasText(r, 'Enter the customer’s name.')).toBe(true)
    expect(hasText(r, 'Enter a valid phone number.')).toBe(true)
    expect(hasText(r, 'Enter what needs doing.')).toBe(true)
    expect(hasText(r, 'Enter the job address.')).toBe(true)
    expect(mockApi.post).not.toHaveBeenCalled()
    alertSpy.mockRestore()
  })

  it('supports 1-tap quick schedule presets, SchedulePickerSheet quick day/time + Done, and duration chips', async () => {
    mockApi.post.mockImplementation((url: string) =>
      Promise.resolve({ success: true, data: url === '/maps/geocode' ? { confidence: 100 } : { id: 'j-new' } }),
    )

    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(
        <NewJobScreen
          navigation={navigation}
          route={{
            params: {
              customer: { id: 'c1', name: 'Tom Reilly', phone: '0412000111', address: '14 Boundary Rd, Bardon' },
            },
          }}
        />,
        scheme,
      )

      expect(hasText(r, 'Prefilled')).toBe(true)

      // 1-tap quick preset on card updates When without opening modal
      await press(r, 'Schedule for Tomorrow 9am')
      expect(hasText(r, 'Tomorrow, 9:00 AM')).toBe(true)

      // 1-tap duration preset updates window to 2 hr (Ends 11:00 AM · 2 hr)
      await press(r, 'Duration 2 hr')
      expect(hasText(r, 'Ends 11:00 AM · 2 hr')).toBe(true)

      // Open SchedulePickerSheet, pick 1:00 PM quick time, then close with Done
      const [whenRow] = r.root.findAll(
        (n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('When, '),
      )
      await act(async () => {
        whenRow.props.onPress()
      })
      await press(r, 'Set time to 1:00 PM')
      expect(hasText(r, 'Tomorrow, 1:00 PM')).toBe(true)
      expect(hasText(r, 'Ends 3:00 PM · 2 hr')).toBe(true)
      await press(r, 'Done selecting date and time')

      // Fill Job + optional Notes and save
      const [jobField] = r.root.findAll((n) => n.props.label === 'Job' && typeof n.props.onChangeText === 'function')
      const [notesField] = r.root.findAll(
        (n) => n.props.label === 'Notes (optional)' && typeof n.props.onChangeText === 'function',
      )
      await act(async () => {
        jobField.props.onChangeText('Hot water heater install')
        notesField.props.onChangeText('Side gate unlocked')
      })

      await press(r, 'Save job')
      expect(mockApi.post).toHaveBeenCalledWith(
        '/jobs',
        expect.objectContaining({
          title: 'Hot water heater install',
          customerId: 'c1',
          customerName: 'Tom Reilly',
          estimatedDurationMin: 120,
          notes: 'Side gate unlocked',
        }),
      )
    }
  })
})
