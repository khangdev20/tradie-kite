import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import {
  createSiteResponseSchema,
  publishSiteResponseSchema,
  saveDraftResponseSchema,
  siteDetailSchema,
  siteSlugSchema,
  siteVersionsResponseSchema,
} from '@tradiemate/contracts/panel'
import { Editor } from './Editor'

vi.mock('../panel-session', () => ({
  usePanelSession: () => session,
}))

vi.mock('./SampleCanvas', () => ({
  SampleCanvas: () => <div data-testid="sample-canvas">sample</div>,
}))

const SITE_ID = '11111111-1111-4111-8111-111111111111'
const draft = {
  schemaVersion: 2,
  slug: 'daves-plumbing',
  templateId: 'clean',
  layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
  themeOverrides: { brandColor: '#1f6feb', buttonShape: 'rounded' },
  content: { hero: { headline: 'Blocked drains fixed today', subline: 'Same-day', showCallButton: true } },
}

const siteSummary = {
  id: SITE_ID,
  slug: 'daves-plumbing',
  templateId: 'clean',
  status: 'draft',
  publishedVersionId: null,
  draftRevision: 2,
  updatedAt: '2026-12-05T00:00:00.000Z',
}

const siteDetail = {
  ...siteSummary,
  draft,
  domainSummary: { primaryHostname: null, status: null },
}

const me = {
  accountId: '00000000-0000-4000-8000-000000000001',
  profileId: '00000000-0000-4000-8000-000000000002',
  orgId: '00000000-0000-4000-8000-000000000003',
  role: 'owner',
  expiresAt: '2026-12-05T12:00:00.000Z',
  orgName: 'Dave Plumbing',
  plan: { website: true, flags: { website: true } },
  profiles: [],
}

let session = me

const templates = {
  templates: [
    { id: 'clean', name: 'Clean', trades: [], tier: 'free', previewImages: [], owned: true, description: null, priceCents: 0, currency: 'AUD', current: true },
    { id: 'premium', name: 'Premium', trades: [], tier: 'paid', previewImages: [], owned: false, description: null, priceCents: 9900, currency: 'AUD', current: false },
  ],
}

type ApiReply = { status?: number; body: unknown }

function mockApi(handler: (url: string, init?: RequestInit) => ApiReply | Promise<ApiReply>) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const result = await handler(String(url), init)
    const status = result.status ?? 200
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body,
    }
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderEditor() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <Editor />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  session = me
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Editor MVP (ADR-0043)', () => {
  it('shows loading then the form and hero preview from the draft', async () => {
    mockApi((url) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    expect(screen.getByRole('status', { name: /Loading your website editor/i })).toBeTruthy()
    await waitFor(() => expect(screen.getByLabelText(/Hero headline/i)).toBeTruthy())
    expect((screen.getByLabelText(/Hero headline/i) as HTMLInputElement).value).toBe('Blocked drains fixed today')
    expect(screen.getByRole('heading', { level: 1, name: 'Edit your site' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Blocked drains fixed today' })).toBeTruthy()
    const preview = screen.getByRole('region', { name: 'Hero preview' })
    expect(within(preview).getByText('Draft preview')).toBeTruthy()
    expect(within(preview).queryByText('Sample data')).toBeNull()
  })

  it('shows plan missing without a retry loop', async () => {
    mockApi((url) => {
      if (url.includes('/v1/me')) return { body: { ...me, plan: { website: false, flags: {} } } }
      if (url.endsWith('/v1/sites')) return { body: { sites: [] } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByText(/website plan/i)).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('explains a missing plan to a manager without offering billing actions', async () => {
    session = { ...me, role: 'manager', plan: { website: false, flags: { website: false } } }
    mockApi(url => ({ body: url === '/v1/me' ? session : { sites: [] } }))
    renderEditor()
    expect(await screen.findByText(/Ask the business owner/)).toBeTruthy()
    expect(screen.getByRole('link').getAttribute('href')).toBe('/dashboard')
    expect(screen.queryByRole('link', { name: 'View plans' })).toBeNull()
  })

  it.each(['/v1/me', '/v1/sites', `/v1/sites/${SITE_ID}`])('retries only the failed editor request %s', async path => {
    let failed = false
    const fn = mockApi(url => {
      if (!failed && url === path) {
        failed = true
        return { status: 503, body: { error: 'Unavailable' } }
      }
      if (url === '/v1/me') return { body: me }
      if (url === '/v1/sites') return { body: { sites: [siteSummary] } }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url === '/v1/templates') return { body: templates }
      return { body: siteDetail }
    })
    renderEditor()
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    await screen.findByLabelText('Hero headline')
    for (const read of ['/v1/me', '/v1/sites', `/v1/sites/${SITE_ID}`]) {
      expect(fn.mock.calls.filter(([url]) => url === read)).toHaveLength(read === path ? 2 : 1)
    }
  })

  it('retains typed text during history recovery and warns on in-app navigation', async () => {
    let attempts = 0
    const fn = mockApi(url => {
      if (url === '/v1/me') return { body: me }
      if (url === '/v1/sites') return { body: { sites: [siteSummary] } }
      if (url === '/v1/templates') return { body: templates }
      if (url.includes('/versions')) return attempts++ ? { body: { items: [], nextCursor: null } } : { status: 503, body: {} }
      return { body: siteDetail }
    })
    renderEditor()
    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.queryByText(/Not published/i)).toBeNull()
    const input = screen.getByLabelText<HTMLInputElement>('Hero headline')
    fireEvent.change(input, { target: { value: 'Local unsaved draft' } })
    fireEvent.click(retry)
    await screen.findByText('Not published yet')
    expect(input.value).toBe('Local unsaved draft')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(screen.getByRole('link', { name: 'Back to sites' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    confirm.mockRestore()
    expect(input.value).toBe('Local unsaved draft')
    expect(fn.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)
  })

  it('does not silently choose a paid template or write until the address is confirmed', async () => {
    const fn = mockApi((url, init) => {
      if (url === '/v1/me') return { body: me }
      if (url === '/v1/templates') return { body: { templates: [templates.templates[1]] } }
      if (init?.method === 'POST') return { status: 409, body: { error: 'Address already in use' } }
      return { body: { sites: [] } }
    })
    renderEditor()
    const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Template' })
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Create website' })
    expect(select.value).toBe('')
    expect(submit.disabled).toBe(true)
    fireEvent.change(select, { target: { value: 'premium' } })
    fireEvent.click(submit)
    const slug = screen.getByLabelText<HTMLInputElement>('Website address')
    expect(document.activeElement).toBe(slug)
    expect(fn.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    fireEvent.change(slug, { target: { value: 'chosen-site' } })
    fireEvent.click(submit)
    await screen.findByText('Address already in use')
    expect(slug.value).toBe('chosen-site')
    const writes = fn.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(writes).toHaveLength(1)
    expect(JSON.parse(String(writes[0]?.[1]?.body))).toEqual({ slug: 'chosen-site', templateId: 'premium' })
  })

  it('shows set-up form when there is no site', async () => {
    mockApi((url) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [] } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByText('Set up your website')).toBeTruthy())
    expect(screen.getByLabelText(/Website address/i)).toBeTruthy()
  })

  it('autosaves after typing stops and only shows Saved after the API confirms', async () => {
    let confirmSave!: (reply: ApiReply) => void
    const save = new Promise<ApiReply>(resolve => { confirmSave = resolve })
    const fn = mockApi((url, init) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes('/draft') && init?.method === 'PUT') {
        return save
      }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) {
        return { body: siteDetail }
      }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByLabelText(/Hero headline/i)).toBeTruthy())
    fireEvent.change(screen.getByLabelText(/Hero headline/i), { target: { value: 'New headline' } })
    expect(screen.getByText('Unsaved changes')).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(2100) })
    await waitFor(() => {
      expect(fn.mock.calls.some(([u, init]) => String(u).includes('/draft') && (init as RequestInit)?.method === 'PUT')).toBe(true)
    })
    expect(screen.getByText('Saving…')).toBeTruthy()
    expect(screen.queryByText('Saved')).toBeNull()
    await act(async () => { confirmSave({ body: { ok: true, draftRevision: 3 } }) })
    await screen.findByText('Saved')
    const draftCall = fn.mock.calls.find(([u, init]) => String(u).includes('/draft') && (init as RequestInit)?.method === 'PUT')
    expect(new Headers((draftCall![1] as RequestInit).headers).get('If-Match')).toBe('2')
  })

  it('cancels the autosave timer after a manual save and never labels later edits as saved', async () => {
    let finish!: (reply: ApiReply) => void
    const first = new Promise<ApiReply>(resolve => { finish = resolve })
    const revisions: string[] = []
    mockApi((url, init) => {
      if (url === '/v1/me') return { body: me }
      if (url === '/v1/sites') return { body: { sites: [siteSummary] } }
      if (url === '/v1/templates') return { body: templates }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/draft')) {
        revisions.push(new Headers(init?.headers).get('If-Match')!)
        return revisions.length === 1 ? first : { body: { ok: true, draftRevision: 4 } }
      }
      return { body: siteDetail }
    })
    renderEditor()
    const input = await screen.findByLabelText('Hero headline')
    fireEvent.change(input, { target: { value: 'First draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saving…')
    fireEvent.change(input, { target: { value: 'Second draft' } })
    await act(async () => { finish({ body: { ok: true, draftRevision: 3 } }) })
    expect(screen.getByText('Unsaved changes')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Publish' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saved')
    await act(async () => { await vi.advanceTimersByTimeAsync(2100) })
    expect(revisions).toEqual(['2', '3'])
  })

  it('uses the layout returned by a template switch without a second write', async () => {
    let switched = false
    const fn = mockApi((url, init) => {
      if (url === '/v1/me') return { body: me }
      if (url === '/v1/sites') return { body: { sites: [siteSummary] } }
      if (url === '/v1/templates') return { body: templates }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (init?.method === 'PUT') {
        switched = true
        return { body: { ok: true, templateId: 'premium', draftRevision: 3 } }
      }
      return { body: switched
        ? { ...siteDetail, draftRevision: 3, draft: { ...draft, templateId: 'premium', layout: [{ ...draft.layout[0], variant: 'premium' }] } }
        : siteDetail }
    })
    renderEditor()
    await screen.findByRole('option', { name: /Premium/ })
    fireEvent.change(screen.getByRole('combobox', { name: 'Template' }), { target: { value: 'premium' } })
    expect(await screen.findByText(/template needs a purchase/)).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Publish' }).disabled).toBe(true)
    expect(screen.getByRole('region', { name: 'Hero preview' }).querySelector('.tm-hero--premium')).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(2100) })
    expect(fn.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([url]) => url)).toEqual([`/v1/sites/${SITE_ID}/template`])
  })

  it('keeps typed text on 409 and only offers Load the latest draft', async () => {
    mockApi((url, init) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes('/draft') && init?.method === 'PUT') {
        return { status: 409, body: { error: 'Draft was changed', code: 'CONFLICT', details: { draftRevision: 5 } } }
      }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByLabelText(/Hero headline/i)).toBeTruthy())
    fireEvent.change(screen.getByLabelText(/Hero headline/i), { target: { value: 'Local only text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/changed somewhere else/i))
    expect((screen.getByLabelText(/Hero headline/i) as HTMLInputElement).value).toBe('Local only text')
    expect(screen.getByRole('button', { name: /Load the latest draft/i })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /overwrite/i })).toBeNull()
  })

  it('publish confirm names the address and sends If-Match plus Idempotency-Key', async () => {
    const fn = mockApi((url) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes('/publish')) return { status: 202, body: { versionId: '33333333-3333-4333-8333-333333333333', number: 1, status: 'queued' } }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog.textContent).toContain('daves-plumbing')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/publish'))
      expect(call).toBeTruthy()
      const headers = new Headers((call![1] as RequestInit).headers)
      expect(headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
      expect(headers.get('If-Match')).toBe('2')
    })
  })

  it('restore confirm uses a named button and Idempotency-Key', async () => {
    const versionId = '33333333-3333-4333-8333-333333333333'
    const fn = mockApi((url) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes('/rollback')) return { status: 202, body: { versionId: '44444444-4444-4444-8444-444444444444', number: 2, status: 'queued' } }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) {
        return {
          body: {
            items: [{ id: versionId, number: 3, status: 'succeeded', createdAt: '2026-12-01T00:00:00.000Z', builtAt: '2026-12-01T00:01:00.000Z', buildError: null }],
            nextCursor: null,
          },
        }
      }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Restore version 3' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Restore version 3' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog.textContent).toMatch(/Restore version 3/)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore version 3' }))
    await waitFor(() => {
      const call = fn.mock.calls.find(([u]) => String(u).includes('/rollback'))
      expect(new Headers((call![1] as RequestInit).headers).get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/)
    })
  })

  it('shows build failure without raw errors', async () => {
    mockApi((url) => {
      if (url.includes('/v1/me')) return { body: me }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) {
        return {
          body: {
            items: [{ id: '33333333-3333-4333-8333-333333333333', number: 1, status: 'failed', createdAt: '2026-12-01T00:00:00.000Z', builtAt: null, buildError: 'stack trace secret' }],
            nextCursor: null,
          },
        }
      }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not be built/i))
    expect(screen.queryByText(/stack trace/i)).toBeNull()
    expect(screen.queryByText(/previous version is still live/i)).toBeNull()
  })

  it('allows a manager session to open the editor form', async () => {
    session = { ...me, role: 'manager' }
    mockApi((url) => {
      if (url.includes('/v1/me')) return { body: session }
      if (url.endsWith('/v1/sites')) return { body: { sites: [siteSummary] } }
      if (url.includes(`/v1/sites/${SITE_ID}`) && !url.includes('/versions')) return { body: siteDetail }
      if (url.includes('/versions')) return { body: { items: [], nextCursor: null } }
      if (url.includes('/v1/templates')) return { body: templates }
      return { body: {} }
    })
    renderEditor()
    await waitFor(() => expect(screen.getByLabelText(/Hero headline/i)).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })
})

describe('brand contrast helper', () => {
  it('flags low-contrast brand colours', async () => {
    const { brandFailsButtonContrast } = await import('../../lib/contrast')
    expect(brandFailsButtonContrast('#ffffff')).toBe(true)
    expect(brandFailsButtonContrast('#1f6feb')).toBe(false)
  })
})

describe('editor contract parse', () => {
  it('accepts save, publish, versions and create shapes used by the editor', () => {
    expect(saveDraftResponseSchema.parse({ ok: true, draftRevision: 3 })).toEqual({ ok: true, draftRevision: 3 })
    expect(publishSiteResponseSchema.parse({
      versionId: '33333333-3333-4333-8333-333333333333', number: 1, status: 'queued',
    }).status).toBe('queued')
    expect(siteVersionsResponseSchema.parse({ items: [], nextCursor: null }).nextCursor).toBeNull()
    expect(createSiteResponseSchema.parse({
      id: SITE_ID, slug: 'daves-plumbing', templateId: 'clean', status: 'draft', draftRevision: 0,
    }).slug).toBe('daves-plumbing')
    expect(siteDetailSchema.parse(siteDetail).draftRevision).toBe(2)
    expect(siteSlugSchema.safeParse('ab').success).toBe(false)
    expect(siteSlugSchema.safeParse('daves-plumbing').success).toBe(true)
  })
})
