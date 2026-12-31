import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { RequestForm } from './RequestForm'

const validInfo = {
  orgName: 'Independent Plumbing Co',
  version: 2,
  privacyUrl: 'https://tradiekite.com.au/legal/privacy',
  termsUrl: 'https://tradiekite.com.au/legal/terms',
  photosEnabled: false,
}

function mockFetch(handler: (url: string, init?: RequestInit) => { status?: number; body?: unknown }) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const res = handler(url, init)
    const status = res.status ?? 200
    return { ok: status < 400, status, json: async () => res.body ?? {} }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('Public /request/[key] form (ADR-0173)', () => {
  it('displays APP 5 notice with new-tab legal links, preserves input on validation errors, and submits cleanly', async () => {
    const fn = mockFetch((_url, init) => {
      if (init?.method === 'POST') return { status: 201, body: { status: 'received' } }
      return { status: 200, body: validInfo }
    })

    render(<RequestForm intakeKey="valid-key-0123456789abcdef" />)
    await screen.findByRole('heading', { name: 'Send a request to Independent Plumbing Co' })

    const privacy = screen.getByRole('link', { name: /Privacy Policy/ })
    const terms = screen.getByRole('link', { name: /Terms & Conditions/ })
    expect(privacy.getAttribute('target')).toBe('_blank')
    expect(terms.getAttribute('target')).toBe('_blank')

    // Fill partial form and submit without consent or phone -> keeps typed name and focuses first invalid field.
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sam Example' } })
    fireEvent.change(screen.getByLabelText('How can we help?'), { target: { value: 'Fix leaking tap' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await screen.findByText('Enter a phone number between 5 and 20 characters.')
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Sam Example')
    expect(screen.getByText('Confirm the privacy collection notice before sending.')).toBeTruthy()

    // Complete phone & consent and submit.
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '0412 345 678' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await screen.findByRole('heading', { name: 'Request sent to Independent Plumbing Co' })
    const postCall = fn.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(postCall).toBeTruthy()
    const sent = JSON.parse(String(postCall?.[1]?.body))
    expect(sent.privacyAccepted).toBe(true)
    expect(sent.name).toBe('Sam Example')
    expect(sent.orgId).toBeUndefined()
    expect(sent.siteId).toBeUndefined()
  })

  it('shows a generic unavailable state for revoked or invalid links without leaking org details', async () => {
    mockFetch(() => ({ status: 404, body: { error: 'Request link is unavailable', code: 'NOT_FOUND' } }))
    render(<RequestForm intakeKey="revoked-key-0123456789abcdef" />)
    await screen.findByRole('heading', { name: 'Request link unavailable' })
    expect(screen.queryByRole('button', { name: 'Send request' })).toBeNull()
  })
})
