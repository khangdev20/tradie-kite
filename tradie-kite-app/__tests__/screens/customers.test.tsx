import React from 'react'
import { Share } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { I18nextProvider } from 'react-i18next'
import { createI18nInstance } from '../../src/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { EmptyState, Fab, NavHeader, Pill, SearchField, ThemeProvider } from '@tradiemate/ui-native'
import { ActivityFilters } from '../../src/components/shared/ActivityFilters'
import api from '../../src/services/apiService'
import { InviteScreen } from '../../src/screens/profile/InviteScreen'
import { CustomersScreen } from '../../src/screens/customers/CustomersScreen'

type Renderer = ReactTestRenderer.ReactTestRenderer

jest.mock('../../src/services/apiService', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}))

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}))

let mockProfileId: string | undefined
jest.mock('../../src/store/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ tradieId: 't1', profileContext: { activeProfile: { id: mockProfileId } } }),
}))

const mockApi = api as unknown as { get: jest.Mock }
const navigation: any = { navigate: jest.fn(), goBack: jest.fn() }
const route: any = { key: 'Customers', name: 'Customers' }
const live: Array<{ r: Renderer; client: QueryClient }> = []

async function render(node: React.ReactElement, scheme: 'light' | 'dark' = 'light'): Promise<Renderer> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  let r: Renderer
  await act(async () => {
    r = ReactTestRenderer.create(
      <QueryClientProvider client={client}>
        <ThemeProvider scheme={scheme}>{node}</ThemeProvider>
      </QueryClientProvider>,
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  live.push({ r: r!, client })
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

beforeEach(() => {
  jest.clearAllMocks()
  mockProfileId = undefined
})

afterEach(async () => {
  await act(async () => {
    live.forEach(({ r, client }) => {
      r.unmount()
      client.clear()
    })
  })
  live.length = 0
})

const CUSTOMERS = [
  { id: 'c1', name: 'Tom Reilly', phone: '0412000111', suburb: 'Bardon', totalJobs: 3, source: 'BOOKING' },
  { id: 'c2', name: 'Sarah Jenkins', phone: '0412000222', suburb: 'Paddington', totalJobs: 2, source: 'MANUAL' },
]

describe('CustomersScreen (ADR-0051 Slice 1)', () => {
  it('groups by name and shows source without guessing app membership in light and dark mode', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })

    for (const scheme of ['light', 'dark'] as const) {
      const r = await render(<CustomersScreen navigation={navigation} route={route} />, scheme)
      expect(hasText(r, '2 customers')).toBe(true)
      expect(hasText(r, 'Tom Reilly')).toBe(true)
      expect(hasText(r, 'Sarah Jenkins')).toBe(true)
      expect(r.root.findAllByType(Pill)).toHaveLength(0)
      expect(hasText(r, 'Other sources')).toBe(true)
      expect(texts(r)).toEqual(expect.arrayContaining(['0412000222', 'Paddington']))
      expect(texts(r)).toEqual(expect.arrayContaining(['2 jobs', 'Manual']))
      expect(r.root.findAllByProps({
        accessibilityLabel: 'Sarah Jenkins, 0412000222, Paddington, 2 jobs, Added manually',
      }).length).toBeGreaterThan(0)
      expect(texts(r).indexOf('Sarah Jenkins')).toBeLessThan(texts(r).indexOf('Tom Reilly'))
    }
  })

  it('distinguishes customers sharing a name by phone and opens the correct ID', async () => {
    mockApi.get.mockResolvedValue({ data: { customers: CUSTOMERS.map(c => ({ ...c, name: 'Alex Smith' })) } })
    const r = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(hasText(r, '0412000111')).toBe(true)
    expect(hasText(r, '0412000222')).toBe(true)
    const row = r.root.findAll(n => typeof n.props.onPress === 'function' &&
      n.props.accessibilityLabel?.startsWith('Alex Smith, 0412000222'))[0]
    await act(async () => { row.props.onPress() })
    expect(navigation.navigate).toHaveBeenCalledWith('CustomerDetail', { customerId: 'c2' })
  })

  it('opens the share sheet when Invite is pressed for a manual customer', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any)

    const r = await render(<CustomersScreen navigation={navigation} route={route} />)
    const invite = r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Invite Sarah Jenkins, 0412000222' && typeof n.props.onPress === 'function',
    )
    await act(async () => {
      await invite.props.onPress()
    })

    expect(navigation.navigate).not.toHaveBeenCalled()
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Hi Sarah') }))
    share.mockRestore()
  })

  it('shows empty and error states', async () => {
    mockApi.get.mockResolvedValueOnce({ success: true, data: { customers: [] } })
    const empty = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(hasText(empty, 'No customers yet')).toBe(true)
    expect(empty.root.findByType(EmptyState).props.actionLabel).toBeUndefined()
    expect(empty.root.findByType(NavHeader).props.actionAccessibilityLabel).toBe('Add customer')

    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    const errored = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(hasText(errored, 'Could not load customers')).toBe(true)
  })
})

// ADR-0057: board re-sync.
describe('CustomersScreen board re-sync', () => {
  it('uses the board copy and puts Add customer in the header', async () => {
    mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
    const r = await render(<CustomersScreen navigation={navigation} route={route} />)
    expect(r.root.findByType(SearchField).props.placeholder).toBe('Search name, phone or suburb')
    expect(r.root.findByType(NavHeader).props.leadingLabel).toBe('Back to Account')
    expect(r.root.findAllByType(Fab)).toHaveLength(0)
    const add = r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === 'Add customer' && typeof n.props.onPress === 'function',
    )
    await act(async () => {
      add.props.onPress()
    })
    expect(navigation.navigate).toHaveBeenCalledWith('CustomerDetail', {})
  })

  it('shows only the real total in release builds', async () => {
    const dev = (global as any).__DEV__
    ;(global as any).__DEV__ = false
    try {
      mockApi.get.mockResolvedValue({ success: true, data: { customers: CUSTOMERS } })
      const r = await render(<CustomersScreen navigation={navigation} route={route} />)
      expect(hasText(r, '2 customers')).toBe(true)
      expect(hasText(r, 'on the app ·')).toBe(false)
      expect(texts(r).some((t) => /\d+ on the app/.test(t))).toBe(false)
    } finally {
      ;(global as any).__DEV__ = dev
    }
  })
})

it('keeps ten results flat and shows alphabet headings with counts only for repeated letters at eleven', async () => {
  const customers = Array.from({ length: 10 }, (_, i) => ({
    ...CUSTOMERS[i % 2],
    id: String(i),
  }))
  mockApi.get.mockResolvedValueOnce({ data: { customers } })
  const short = await render(<CustomersScreen navigation={navigation} route={route} />)
  expect(short.root.findAllByProps({ accessibilityLabel: 'S, 5' })).toHaveLength(0)
  mockApi.get.mockResolvedValueOnce({ data: {
    customers: [{ ...CUSTOMERS[0], id: 'alone', name: 'Adrian' }, ...customers],
  } })
  const long = await render(<CustomersScreen navigation={navigation} route={route} />)
  expect(long.root.findAllByProps({ accessibilityLabel: 'A' }).length).toBeGreaterThan(0)
  expect(long.root.findAllByProps({ accessibilityLabel: 'A, 1' })).toHaveLength(0)
  expect(long.root.findAllByProps({ accessibilityLabel: 'S, 5' }).length).toBeGreaterThan(0)
})

it('shows the selected source once and keeps it in the spoken label with email fallback and spend', async () => {
  const customers = [CUSTOMERS[0], { ...CUSTOMERS[1], phone: '', email: 's@example.org', totalSpentCents: 14700 }]
  mockApi.get.mockImplementation((_url, { params: { filter } }) => Promise.resolve({
    data: { customers: filter === 'all' ? customers : customers.filter(c => (c.source === 'MANUAL') === (filter === 'not_invited')) },
  }))
  const r = await render(<CustomersScreen navigation={navigation} route={route} />)
  const apply = async (filter: string) => {
    await act(async () => r.root.findByType(ActivityFilters).props.onApply({ values: [filter] }))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  }
  await apply('not_invited')
  expect(texts(r).filter(s => s.includes('Added manually'))).toEqual(['Added manually'])
  expect(texts(r)).toContain('1 found')
  expect(texts(r)).toContain('Clear all')
  expect(texts(r)).toEqual(expect.arrayContaining(['s@example.org', 'Paddington']))
  expect(texts(r)).toEqual(expect.arrayContaining(['2 jobs', '$147.00 spent']))
  expect(r.root.findAllByProps({
    accessibilityLabel: 'Sarah Jenkins, s@example.org, Paddington, 2 jobs, $147.00 spent, Added manually',
  }).length).toBeGreaterThan(0)
  expect(texts(r)).toContain('Invite')
  await apply('on_app')
  expect(texts(r).filter(s => s.includes('Other sources'))).toEqual(['Other sources'])
  expect(texts(r)).toContain('3 jobs')
  expect(texts(r)).not.toContain('Invite')
  await act(async () => r.root.findByType(ActivityFilters).props.onClear())
  expect(texts(r)).toContain('All sources')
  expect(texts(r)).toEqual(expect.arrayContaining(['2 jobs', '$147.00 spent', 'Manual']))
})

it('translates the compact row and Invite without changing the customer identity', async () => {
  const language = createI18nInstance()
  mockApi.get.mockResolvedValue({ data: { customers: [{ ...CUSTOMERS[1], totalSpentCents: 3750 }] } })
  const r = await render(
    <I18nextProvider i18n={language}><CustomersScreen navigation={navigation} route={route} /></I18nextProvider>,
  )
  await act(async () => { await language.changeLanguage('zh-Hans') })
  expect(texts(r)).toEqual(expect.arrayContaining(['2 项工作', '已消费 $37.50', '手动']))
  expect(texts(r)).toEqual(expect.arrayContaining(['0412000222', 'Paddington']))
  expect(r.root.findAllByProps({ accessibilityLabel: '邀请 Sarah Jenkins, 0412000222' }).length).toBeGreaterThan(0)
  await act(async () => { await language.changeLanguage('en-AU') })
})

it('clears customer search and source before loading a different business profile', async () => {
  mockProfileId = 'previous'
  mockApi.get.mockResolvedValue({ data: { customers: CUSTOMERS } })
  const r = await render(<CustomersScreen navigation={navigation} route={route} />)
  await act(async () => {
    r.root.findByType(SearchField).props.onChangeText('0412000222')
    r.root.findByType(ActivityFilters).props.onApply({ values: ['not_invited'] })
  })
  mockProfileId = 'current'
  mockApi.get.mockResolvedValue({ data: { customers: [] } })
  await act(async () => {
    r.update(
      <QueryClientProvider client={live[0].client}>
        <ThemeProvider scheme="light"><CustomersScreen navigation={navigation} route={route} /></ThemeProvider>
      </QueryClientProvider>,
    )
  })
  expect(r.root.findByType(SearchField).props.value).toBe('')
  expect(r.root.findByType(ActivityFilters).props.selection.values).toEqual(['all'])
  expect(mockApi.get).toHaveBeenLastCalledWith('/customers', expect.objectContaining({
    params: { search: undefined, filter: 'all' },
  }))
})

it('labels sample invitations as previews and never shares or sends them', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction' } as any)
  try {
    const screen = await render(<InviteScreen navigation={navigation} route={{} as any} />)
    expect(hasText(screen, 'Preview only.')).toBe(true)
    expect(hasText(screen, 'Send to')).toBe(false)
    const preview = screen.root.findAll(node =>
      typeof node.props.onPress === 'function' && node.props.accessibilityLabel === 'Preview for 2 customers',
    )[0]
    await act(async () => { preview.props.onPress() })
    expect(hasText(screen, 'Invites previewed for 2 customers')).toBe(true)
    expect(share).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
  } finally {
    share.mockRestore()
  }
})
