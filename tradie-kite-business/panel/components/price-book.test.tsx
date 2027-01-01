import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { priceBookLines, priceBookTotal, type PriceBookItem } from '@tradiemate/contracts/panel'
import { DocumentLines, PriceBookButton } from './price-book'
import { editableLine } from './price-lines'

vi.mock('../app/panel-session', () => ({
  usePanelSession: () => ({ profileId: 'owner', orgId: 'business', role: 'owner' }),
}))

const id = '00000000-0000-4000-8000-000000000001'
const item: PriceBookItem = { itemKind: 'KIT', name: 'Install basin', gstIncluded: true, kitLines: [
  { kind: 'labour', description: 'Fitting', quantity: 1.005, unitPriceCents: 100 },
  { kind: 'material', description: 'Basin', quantity: 1, unitPriceCents: 11000 },
] }
const page = { items: [{ id, item, revision: 'a'.repeat(64) }], nextCursor: null, gstRegistered: false }
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))

function Draft({ registered }: { registered: boolean }) {
  const [lines, setLines] = useState([editableLine()])
  return <DocumentLines max={2} lines={lines} setLines={setLines} issues={{}} gstRegistered={registered} onInserted={() => {}} />
}

function mount(content: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}>{content}</QueryClientProvider>)
}

afterEach(() => vi.unstubAllGlobals())

it('rounds fractional kit quantities and copies unit prices without adding GST for an unregistered business', () => {
  expect(priceBookTotal(item)).toBe(11101)
  const copied = priceBookLines(item, false)
  expect(copied).toEqual(item.kitLines)
  copied[1].unitPriceCents = 42
  expect(item.kitLines[1].unitPriceCents).toBe(11000)
  expect(priceBookLines(item, true)[0].unitPriceCents).toBe(91)
})

it('keeps a partial line and refuses the whole kit if it would not fit', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(page)))
  mount(<Draft registered={false} />)
  fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '3.5' } })
  await click('Add from Price Book')
  const kit = await screen.findByRole('button', { name: /Install basin/ })
  expect(kit.hasAttribute('disabled')).toBe(true)
  await click('Close Price Book')
  expect((await screen.findByLabelText('Quantity') as HTMLInputElement).value).toBe('3.5')
})

it('blocks stale GST basis instead of applying it to a draft', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(page)))
  mount(<Draft registered />)
  await click('Add from Price Book')
  expect(await screen.findByText(/GST registration changed/)).toBeTruthy()
  expect(screen.queryByText('Install basin')).toBeNull()
})

it('validates the price before saving, then requires a separate archive confirmation', async () => {
  const calls = vi.fn(async (_url: string, init: RequestInit) => Response.json(init.method ? { id } : page))
  vi.stubGlobal('fetch', calls)
  mount(<PriceBookButton />)
  await click('Price Book')
  await screen.findByText('Install basin')
  await click('New item')
  fireEvent.change(screen.getByLabelText('Item name'), { target: { value: 'Inspection' } })
  const price = screen.getByLabelText('Unit price (AUD)')
  fireEvent.change(price, { target: { value: '45.005' } })
  await click('Save item')
  expect(price.getAttribute('aria-invalid')).toBe('true')
  expect(calls).toHaveBeenCalledTimes(1)
  fireEvent.change(price, { target: { value: '45.05' } })
  await click('Save item')
  await screen.findByText('Saved to Price Book.')
  const request = calls.mock.calls.find(([, init]) => init.method === 'POST')![1]
  expect(JSON.parse(String(request.body))).toEqual({ name: 'Inspection', itemKind: 'LABOUR', gstIncluded: false, unitPriceCents: 4505 })
  await click('Archive Install basin')
  const deletes = () => calls.mock.calls.filter(([, init]) => init.method === 'DELETE')
  expect(deletes()).toHaveLength(0)
  await click('Archive item')
  await waitFor(() => expect(deletes()).toHaveLength(1))
  expect(deletes()[0][0]).toBe('/v1/price-book/' + id + '?revision=' + page.items[0].revision)
})
