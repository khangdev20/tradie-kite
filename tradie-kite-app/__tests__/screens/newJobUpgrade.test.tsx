import React from 'react'
import { Alert } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { ThemeProvider } from '@tradiemate/ui-native'
import api from '../../src/services/apiService'
import { applyDayKeepingTime, applyTimeKeepingDay } from '../../src/utils/when'
import { NewJobScreen, initialJobTime } from '../../src/screens/jobs/NewJobScreen'
import { QuickJobScreen } from '../../src/screens/jobs/QuickJobScreen'
import { TokenStorage } from '../../src/services/tokenStorage'
import { useAuthStore } from '../../src/store/auth.store'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
}))
let mockAtLimit = false
jest.mock('../../src/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ isLimitReached: () => mockAtLimit }),
}))
const mockQueue = jest.fn()
let mockOnline = true
jest.mock('../../src/hooks/useOfflineQueue', () => ({
  useOfflineQueue: () => ({ queue: [], addToQueue: mockQueue }),
}))
jest.mock('../../src/hooks/useNetworkState', () => ({
  useNetworkState: () => ({ isConnected: mockOnline }),
}))
jest.mock('../../src/services/analytics', () => ({ trackEvent: jest.fn() }))

const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock }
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

function selectProfile(id: string) {
  const activeProfile = { id, orgId: 'org', orgName: 'Fixture', role: 'owner' as const }
  const profileContext = { account: { id: 'a', firstName: 'A', lastName: 'B' }, activeProfile, profiles: [activeProfile] }
  TokenStorage.setProfileContext(profileContext)
  useAuthStore.setState({ tradieId: 'a', profileContext, profileContextCurrent: true })
}

beforeEach(() => {
  TokenStorage.activateSession({ tradieId: 'a', token: 'token-a' })
  selectProfile('p')
  jest.clearAllMocks()
  mockApi.post.mockReset()
  mockApi.get.mockReset()
  mockOnline = true
})

afterEach(async () => {
  await act(async () => {
    live.forEach((r) => r.unmount())
  })
  live.length = 0
  await TokenStorage.clearSession()
  useAuthStore.setState({ tradieId: null, profileContext: null, profileContextCurrent: false })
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
        expect.objectContaining({ headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }) }),
      )
    }
  })
})

describe('ADR-0157 · Retry a job after an uncertain save', () => {
  const job = () => render(<NewJobScreen navigation={navigation} />)
  const quick = () => render(<QuickJobScreen navigation={navigation} />)
  const fill = async (r: Renderer, fields: Record<string, string>) => {
    await act(async () => {
      for (const [label, value] of Object.entries(fields)) {
        r.root.findAll(n => n.props.label === label && n.props.onChangeText)[0].props.onChangeText(value)
      }
    })
  }
  const review = async (r: Renderer) => {
    await press(r, 'Review previous save')
    const calls = (Alert.alert as jest.Mock).mock.calls
    const [title, summary, buttons] = calls[calls.length - 1]
    expect(title).toBe('Save not confirmed')
    expect(summary).toContain('12 Site St')
    return (label: string) => act(async () => {
      await buttons.find((button: { text: string }) => button.text === label).onPress()
    })
  }
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  })
  afterEach(() => {
    mockAtLimit = false
    jest.restoreAllMocks()
  })

  it.each(['unverified', 'account mismatch', 'org mismatch', 'missing profile', 'missing owner'])(
    'does not submit under %s', async scenario => {
      if (scenario === 'unverified') useAuthStore.setState({ profileContextCurrent: false })
      if (scenario === 'account mismatch') useAuthStore.setState({ tradieId: 'other' })
      if (scenario === 'missing profile') useAuthStore.setState({ profileContext: null })
      if (scenario === 'missing owner') await TokenStorage.clearSession()
      if (scenario === 'org mismatch') {
        const profileContext = useAuthStore.getState().profileContext!
        useAuthStore.setState({ profileContext: {
          ...profileContext, activeProfile: { ...profileContext.activeProfile, orgId: 'other' },
        } })
      }
      const r = await quick()
      await fill(r, { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '12 Site St' })
      await press(r, 'Add Quick Job')
      expect(mockApi.post).not.toHaveBeenCalled()
      expect(Alert.alert).toHaveBeenCalledWith('Creation Failed', 'Reopen this form with the original profile.')
    })

  it('retries the 30th Free job with its original key and time after reopening, before checking contacts or quota', async () => {
    const r = await job()
    await fill(r, { Job: 'Roof', Customer: 'Sam', Phone: '0412345678', Address: '12 Site St' })
    await press(r, 'Schedule for Tomorrow 9am')
    mockApi.get.mockResolvedValueOnce({ success: true, data: { customers: [] } })
    mockApi.post.mockResolvedValueOnce({ success: true, data: { confidence: 100 } })
      .mockRejectedValueOnce(new Error('Lost reply'))
      .mockResolvedValueOnce({ success: true, data: { id: 'job' } })
    await press(r, 'Save job')
    const original = mockApi.post.mock.calls[1]
    expect(original).toEqual(['/jobs', expect.objectContaining({ title: 'Roof' }), {
      headers: { 'Idempotency-Key': expect.any(String), 'X-Expected-Profile-Id': 'p' },
    }])
    await act(async () => r.unmount())
    mockAtLimit = true
    const choose = await review(await job())
    expect(mockApi.post).toHaveBeenCalledTimes(2)
    await choose('Retry save')
    expect(mockApi.get).toHaveBeenCalledTimes(1)
    expect(mockApi.post.mock.calls[2]).toEqual(original)
    expect(pressable(await job(), 'Save job')).toBeDefined()
  })

  it.each(['Review previous save', 'Retry save', 'Start new'])(
    'refreshes a stale Quick Job at %s when the original POST succeeds after Back', async action => {
      const first = await quick()
      await fill(first, { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '12 Site St' })
      let finish!: () => void
      mockApi.post.mockReturnValueOnce(new Promise(resolve => {
        finish = () => resolve({ success: true, data: { id: 'job' } })
      }))
      await act(async () => { pressable(first, 'Add Quick Job').props.onPress() })
      await act(async () => first.unmount())
      const reopened = await quick()
      const choose = action === 'Review previous save' ? undefined : await review(reopened)
      await act(async () => finish())
      if (choose) await choose(action)
      else await press(reopened, action)
      expect(Alert.alert).toHaveBeenLastCalledWith('Save status changed', expect.stringContaining('Check your list'))
      expect(pressable(reopened, 'Add Quick Job')).toBeDefined()
      expect(mockApi.post).toHaveBeenCalledTimes(1)
      expect(mockQueue).not.toHaveBeenCalled()
    })

  it('keeps a replacement save when a stale review tries to clear the old key', async () => {
    mockApi.post.mockRejectedValue(new Error('Lost reply'))
    const first = await quick()
    await fill(first, { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '12 Site St' })
    await press(first, 'Add Quick Job')
    const older = await review(first)
    const second = await quick()
    await (await review(second))('Start new')
    await fill(second, { 'Customer Name': 'Jo', 'Customer Phone': '0412345679', 'Street Address': '12 Site St' })
    await press(second, 'Add Quick Job')
    await older('Start new')
    expect(Alert.alert).toHaveBeenLastCalledWith('Save status changed', expect.any(String))
    await review(first)
    expect(Alert.alert).toHaveBeenLastCalledWith('Save not confirmed', expect.stringContaining('Jo'), expect.any(Array))
    expect(mockApi.post).toHaveBeenCalledTimes(2)
  })

  it('starts a fresh intent only when asked, and forgets an unconfirmed save when signed out', async () => {
    const r = await quick()
    await fill(r, { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '12 Site St' })
    mockApi.post.mockRejectedValue(new Error('Lost response'))
    await press(r, 'Add Quick Job')
    await (await review(r))('Start new')
    expect(mockApi.post).toHaveBeenCalledTimes(1)
    await press(r, 'Add Quick Job')
    const [first, second] = mockApi.post.mock.calls
    expect(second[1]).toEqual(first[1])
    expect(second[2].headers['Idempotency-Key']).not.toBe(first[2].headers['Idempotency-Key'])
    await TokenStorage.clearSession()
    TokenStorage.activateSession({ tradieId: 'a', token: 'token-2' })
    selectProfile('p')
    expect(pressable(await quick(), 'Add Quick Job')).toBeDefined()
  })

  it('hands the same Quick Job to the queue only when the original profile retries', async () => {
    const r = await quick()
    await fill(r, { 'Customer Name': 'Sam', 'Customer Phone': '0412345678', 'Street Address': '12 Site St' })
    mockApi.post.mockRejectedValueOnce(new Error('Lost reply'))
    await press(r, 'Add Quick Job')
    const [, payload, { headers }] = mockApi.post.mock.calls[0]
    mockOnline = false
    const stale = await review(await quick())
    selectProfile('other')
    expect(pressable(await quick(), 'Add Quick Job')).toBeDefined()
    await stale('Retry save')
    expect(mockQueue).not.toHaveBeenCalled()
    selectProfile('p')
    mockQueue.mockReturnValueOnce(false).mockReturnValueOnce(true)
    await (await review(await quick()))('Retry save')
    await (await review(await quick()))('Retry save')
    expect(mockQueue).toHaveBeenCalledTimes(2)
    expect(mockQueue).toHaveBeenLastCalledWith('CREATE_JOB', payload, headers['Idempotency-Key'])
    expect(pressable(await quick(), 'Add Quick Job')).toBeDefined()
    expect(mockApi.post).toHaveBeenCalledTimes(1)
  })
})

describe('ADR-0149 · Job customer and calendar date', () => {
  const a = { id: 'a', name: 'Sam', phone: '0400000001', address: '11 A St' }
  const b = { id: 'b', name: 'Sam', phone: '0400000002', suburb: 'Milton' }
  const enter = async (r: Renderer, label: string, value: string) => {
    const input = r.root.findAll(n => n.props.label === label && n.props.onChangeText)[0]
    await act(async () => input.props.onChangeText(value))
  }
  const seeded = () => render(<NewJobScreen navigation={navigation} route={{ params: {
    customer: a, selectedDay: '2030-01-10',
  } }} />)
  const chooseAlert = async (label: string) => {
    const calls = (Alert.alert as jest.Mock).mock.calls
    const options = calls[calls.length - 1][2]
    await act(async () => { await options.find((button: { text: string }) => button.text === label).onPress() })
  }

  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockApi.get.mockResolvedValue({ success: true, data: { customers: [a, b] } })
    mockApi.post.mockResolvedValue({ success: true, data: { confidence: 100 } })
  })
  afterEach(() => jest.restoreAllMocks())

  it('preserves linked contact and selected day on cancellation, address changes and validation errors', async () => {
    const r = await seeded()
    expect(r.root.findAll(n => n.props.label === 'Phone' && n.props.onChangeText)).toHaveLength(0)
    await enter(r, 'Address', '23 Site Rd')
    await press(r, 'Change customer')
    await press(r, 'Cancel')
    await press(r, 'Save job')
    expect(hasText(r, '10 Jan 2030')).toBe(true)
    expect(mockApi.post).not.toHaveBeenCalled()
    await enter(r, 'Job', 'Fix tap')
    await press(r, 'Save job')
    const payload = mockApi.post.mock.calls.find(([url]) => url === '/jobs')[1]
    expect(payload).toMatchObject({ customerId: 'a', customerPhone: a.phone, address: '23 Site Rd' })
    expect(new Date(payload.scheduledAt)).toEqual(new Date(2030, 0, 10, 9))
  })

  it('disambiguates two customers by phone and queues only the confirmed contact if the network drops', async () => {
    const r = await seeded()
    await press(r, 'Change customer')
    const search = r.root.findAll(n => n.props.accessibilityLabel === 'Search by name or phone' && n.props.onChangeText)[0]
    await act(async () => search.props.onChangeText('0002'))
    expect(hasText(r, '0400000001')).toBe(true) // The existing contact remains on the underlying form.
    await press(r, 'Sam, 0400000002 · Milton')
    await chooseAlert('Use customer')
    mockOnline = false
    mockQueue.mockReturnValue(true)
    await enter(r, 'Job', 'Repair')
    await press(r, 'Save job')
    expect(mockQueue).toHaveBeenCalledWith('CREATE_JOB', expect.objectContaining({
      customerId: 'b', customerPhone: b.phone, customerName: 'Sam', address: '11 A St',
    }))
    expect(mockApi.post).not.toHaveBeenCalled()
  })

  it('clears the old id, checks duplicate phones and lets the user edit before creating', async () => {
    const r = await seeded()
    await press(r, 'Change customer')
    await press(r, 'Enter a new customer')
    await chooseAlert('Enter a new customer')
    await enter(r, 'Job', 'New boiler')
    await enter(r, 'Customer', 'Taylor')
    await enter(r, 'Phone', '+61 400 000 002')
    await press(r, 'Save job')
    expect(hasText(r, 'Phone number already in use')).toBe(true)
    expect(mockApi.post).not.toHaveBeenCalled()
    await press(r, 'Edit number')
    await enter(r, 'Phone', '0400000003')
    await press(r, 'Save job')
    const payload = mockApi.post.mock.calls.find(([url]) => url === '/jobs')[1]
    expect(payload).not.toHaveProperty('customerId')
    expect(payload.customerPhone).toBe('0400000003')
  })

  it('asks before queueing a manual contact when no online check is possible', async () => {
    mockOnline = false
    mockQueue.mockReturnValue(true)
    const r = await render(<NewJobScreen navigation={navigation} />)
    await enter(r, 'Job', 'Fix tap')
    await enter(r, 'Customer', 'Taylor')
    await enter(r, 'Address', '23 Site Rd')
    await enter(r, 'Phone', '0400000003')
    await press(r, 'Save job')
    expect(mockQueue).not.toHaveBeenCalled()
    await chooseAlert('Save Anyway')
    expect(mockQueue).toHaveBeenCalledTimes(1)
    expect(mockApi.get).not.toHaveBeenCalled()
  })

  it('omits an unusable linked phone while preserving the ID for the job', async () => {
    const r = await render(<NewJobScreen navigation={navigation} route={{ params: {
      customer: { ...a, phone: 'N/A' },
    } }} />)
    await enter(r, 'Job', 'Repair')
    await press(r, 'Save job')
    const payload = mockApi.post.mock.calls.find(([url]) => url === '/jobs')[1]
    expect(payload.customerId).toBe('a')
    expect(payload).not.toHaveProperty('customerPhone')
  })

  it('finds an existing number with literal API search despite punctuation in the input', async () => {
    mockApi.get.mockImplementation((_url, options) => Promise.resolve({ success: true, data: {
      customers: [{ ...a, phone: '0412345678' }, { ...b, phone: '0499999678' }]
        .filter(c => c.phone.includes(options.params.search)),
    } }))
    const r = await render(<NewJobScreen navigation={navigation} />)
    for (const [label, value] of Object.entries({
      Customer: 'Sam', Phone: '0412-345-678', Address: '23 Site Rd', Job: 'Fix tap',
    })) await enter(r, label, value)
    await press(r, 'Save job')
    expect(hasText(r, 'Phone number already in use')).toBe(true)
    expect(hasText(r, '0412345678')).toBe(true)
    expect(hasText(r, '0499999678')).toBe(false)
    expect(mockApi.post).not.toHaveBeenCalled()
  })

  it.each([
    ['Australia/Sydney', null],
    ['Australia/Brisbane', '2027-10-02T16:30:00.000Z'],
  ] as const)('handles local 02:30 on the October clock change in %s', (zone, expected) => {
    // Date uses the Node worker's timezone, not Jest's per-test copy of process.env.
    const env = process.getBuiltinModule('process').env
    const original = env.TZ
    try {
      env.TZ = zone
      const before = new Date(2027, 9, 2, 2, 30)
      const day = new Date(2027, 9, 3, 10)
      expect(applyDayKeepingTime(before, day).toJSON()).toBe(expected)
      expect(applyTimeKeepingDay(day, 2, 30).toJSON()).toBe(expected)
      expect(applyTimeKeepingDay(day, 3, 30)).toEqual(new Date(2027, 9, 3, 3, 30))
    } finally {
      if (original === undefined) delete env.TZ
      else env.TZ = original
    }
  })

  it('keeps the local day across midnight and year boundaries while direct entry retains next half hour', () => {
    const now = new Date(2029, 11, 31, 23, 45)
    expect(initialJobTime('2029-12-31', now).getDate()).toBe(31)
    expect(initialJobTime('2030-02-01', now)).toEqual(new Date(2030, 1, 1, 9))
    expect(initialJobTime(undefined, now)).toEqual(new Date(2030, 0, 1))
  })
})

describe('ADR-0149 · Quick schedule choices', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(2030, 0, 10, 8, 1), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate'],
    })
  })
  afterEach(() => { jest.useRealTimers() })

  it('shows the actual rounded time, requiring a fresh choice when a stale slot is tapped', async () => {
    const r = await render(<NewJobScreen navigation={navigation} />)
    await press(r, 'Schedule for 9:30 AM')
    expect(hasText(r, 'Today, 9:30 AM')).toBe(true)
    jest.setSystemTime(new Date(2030, 0, 10, 8, 34))
    await press(r, 'Schedule for 9:30 AM')
    expect(hasText(r, 'The available times have changed')).toBe(true)
    expect(hasText(r, 'Today, 9:30 AM')).toBe(true)
    await press(r, 'Schedule for 10:00 AM')
    expect(hasText(r, 'Today, 10:00 AM')).toBe(true)
  })

  it('labels next-day times at midnight and respects an explicit calendar day', async () => {
    jest.setSystemTime(new Date(2030, 0, 10, 23, 45))
    const r = await render(<NewJobScreen navigation={navigation} />)
    await press(r, 'Schedule for Tomorrow, 1:00 AM')
    expect(hasText(r, '11 Jan 2030 · 1:00 AM')).toBe(true)
    const other = await render(<NewJobScreen navigation={navigation} route={{ params: { selectedDay: '2030-01-20' } }} />)
    await press(other, 'Schedule for 1:00 PM')
    expect(hasText(other, '20 Jan 2030 · 1:00 PM')).toBe(true)
  })
})
