import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BusinessSession } from '@tradiemate/auth'
import type { DB } from '@tradiemate/business-db'
import { buildApp, type BuildAppOptions } from '../app'
import { createFetchApp } from '../fetch-app'
import { createCoreClient } from '../clients/core-client'

const orgId = '11111111-1111-4111-8111-111111111111'
const profileId = '22222222-2222-4222-8222-222222222222'
const customerId = '33333333-3333-4333-8333-333333333333'
const jobId = '44444444-4444-4444-8444-444444444444'
const origin = 'https://panel.example.test'
const headers = {
  cookie: 'fixture=1', origin, 'content-type': 'application/json',
  'x-expected-profile-id': profileId, 'idempotency-key': 'save-one',
}
const customer = { name: 'Sam', phone: '+61 400 000 000' }
const job = { title: 'Repair', address: '1 Test Rd', day: '2026-12-31', time: '09:30', timezone: 'Australia/Brisbane' }
const created = { jobId, customerId, scheduledAt: '2026-12-30T23:30:00.000Z' }
const result = (data: unknown) => Response.json({ success: true, data })
const options = (role: BusinessSession['role']): BuildAppOptions => ({
  logger: false, panelOrigin: origin, surface: 'panel',
  db: {} as DB, // These routes use Core even without a Business database or website plan.
  core: createCoreClient('https://core.example.test', 'test'),
  verifier: { verify: async () => ({
    outcome: 'verified', profileChanged: false,
    session: { orgId, profileId, role, accountId: profileId, expiresAt: '2027-01-01T00:00:00Z' },
  }) },
})

afterEach(() => { vi.unstubAllGlobals() })

describe('Panel operations (ADR-0156)', () => {
  it('keeps search and paging on the active organisation, even with a caller org hint', async () => {
    const fetchCore = vi.fn<typeof fetch>().mockResolvedValue(result({ items: [], nextCursor: null }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      const res = await app.inject({
        url: `/v1/customers?orgId=${profileId}&q=%20%2B61%20400%20&cursor=${customerId}&owing=true`, headers,
      })
      expect(res.statusCode).toBe(200)
      const url = new URL(String(fetchCore.mock.calls[0][0]))
      expect(url.pathname).toBe(`/internal/orgs/${orgId}/customers`)
      expect(Object.fromEntries(url.searchParams)).toEqual({ q: '+61 400', cursor: customerId, owing: 'true', limit: '25' })
      const changed = await app.inject({ url: '/v1/customers', headers: { ...headers, 'x-expected-profile-id': orgId } })
      expect(changed.statusCode).toBe(409)
      expect(fetchCore).toHaveBeenCalledTimes(1)
    } finally { await app.close() }
  })

  it('never returns another customer for a deep link', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(result({ id: jobId, name: 'Someone else' })))
    const app = buildApp(options('owner'))
    try {
      const response = await app.inject({ url: `/v1/customers/${customerId}`, headers })
      expect(response.statusCode).toBe(404)
      expect(response.body).not.toContain('Someone else')
    } finally { await app.close() }
  })

  it.each(['owner', 'manager'] as const)('forwards %s writes with the session actor and original intent, including on Workers', async role => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ id: customerId, private: 'unused' }))
      .mockResolvedValueOnce(result(created))
      .mockResolvedValueOnce(result(created))
    vi.stubGlobal('fetch', fetchCore)
    const app = await createFetchApp(options(role))
    for (const [path, input, output] of [
      ['customers', customer, { id: customerId }],
      ['jobs', { ...job, customerId }, created],
      ['jobs', { ...job, customerName: customer.name, customerPhone: customer.phone }, created],
    ] as const) {
      const key = crypto.randomUUID()
      const response = await app.request(`${origin}/v1/${path}`, {
        method: 'POST', headers: { ...headers, 'idempotency-key': key, 'x-actor-profile-id': jobId },
        body: JSON.stringify(input),
      })
      expect(response.status).toBe(201)
      expect(await response.json()).toEqual(output)
      expect(fetchCore).toHaveBeenLastCalledWith(`https://core.example.test/internal/orgs/${orgId}/${path}`, expect.objectContaining({
        method: 'POST', redirect: 'error',
        headers: expect.objectContaining({ 'idempotency-key': key, 'x-actor-profile-id': profileId, 'x-request-id': expect.any(String) }),
      }))
      expect(JSON.parse(String(fetchCore.mock.calls.at(-1)?.[1]?.body))).toEqual(input)
    }
  })

  it('rejects invalid dates, ambiguous references, missing keys and stale profiles before calling Core', async () => {
    const fetchCore = vi.fn()
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('manager'))
    try {
      const valid = { ...job, customerId }
      for (const payload of [
        job, { ...job, customerName: 'Sam' }, { ...valid, customerPhone: customer.phone },
        { ...valid, day: '2026-02-30' }, { ...valid, time: '24:00' }, { ...valid, orgId },
      ]) {
        const response = await app.inject({ method: 'POST', url: '/v1/jobs', headers, payload })
        expect(response.statusCode).toBe(422)
      }
      for (const [name, value, status] of [
        ['idempotency-key', '', 422], ['x-expected-profile-id', orgId, 409], ['origin', 'https://other.example', 403],
      ] as const) {
        const response = await app.inject({
          method: 'POST', url: '/v1/customers', headers: { ...headers, [name]: value }, payload: customer,
        })
        expect(response.statusCode).toBe(status)
      }
      const blocked = await createFetchApp(options('tradie'))
      expect((await blocked.request(`${origin}/v1/jobs`, { method: 'POST', headers, body: JSON.stringify(valid) })).status).toBe(403)
      expect(fetchCore).not.toHaveBeenCalled()
    } finally { await app.close() }
  })

  it('uses safe failure messages and never retries lost writes', async () => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: { code: 'SUBSCRIPTION_LIMIT_REACHED', message: 'private detail' } }, { status: 403 }))
      .mockRejectedValueOnce(new Error('private detail'))
      .mockResolvedValueOnce(result({ customerId }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      for (const status of [403, 502, 502]) {
        const response = await app.inject({ method: 'POST', url: '/v1/jobs', headers, payload: { ...job, customerId } })
        expect(response.statusCode).toBe(status)
        expect(response.body).not.toContain('private detail')
      }
      expect(fetchCore).toHaveBeenCalledTimes(3)
    } finally { await app.close() }
  })
})

describe('Panel Price Book (ADR-0173)', () => {
  it('keeps a conflicting or archived item distinct from a network failure', async () => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: { code: 'PRICE_BOOK_CHANGED' } }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ error: { code: 'PRICE_BOOK_NOT_FOUND' } }, { status: 404 }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      const payload = { revision: 'a'.repeat(64), item: { itemKind: 'LABOUR', name: 'Fit', unitPriceCents: 123, gstIncluded: false } }
      const write = () => app.inject({ method: 'PUT', url: '/v1/price-book/' + jobId, headers, payload })
      expect((await write()).statusCode).toBe(409)
      expect((await write()).statusCode).toBe(404)
    } finally { await app.close() }
  })

  it.each(['owner', 'manager'] as const)('shares prices with the active %s without a website', async role => {
    const id = jobId
    const item = { itemKind: 'MATERIAL', name: 'Valve', unitPriceCents: 5500, gstIncluded: true }
    const revision = 'a'.repeat(64)
    const page = { items: [{ id, revision, item }], nextCursor: null, gstRegistered: true }
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result(page)).mockResolvedValueOnce(result({ id }))
      .mockResolvedValueOnce(result({ id })).mockResolvedValueOnce(result({ id }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options(role))
    try {
      const url = '/v1/price-book'
      expect((await app.inject({ url, headers: { ...headers, 'x-expected-profile-id': orgId } })).statusCode).toBe(409)
      expect((await app.inject({ method: 'POST', url, headers, payload: { ...item, orgId } })).statusCode).toBe(422)
      const listed = await app.inject({ url: url + '?q=valve', headers })
      expect(listed.headers['cache-control']).toContain('no-store')
      expect(listed.json()).toEqual(page)
      expect((await app.inject({ method: 'POST', url, headers, payload: item })).statusCode).toBe(201)
      const path = url + '/' + id
      expect((await app.inject({ method: 'PUT', url: path, headers, payload: { revision, item } })).statusCode).toBe(200)
      const noBody = { cookie: headers.cookie, origin, 'idempotency-key': 'remove-one', 'x-expected-profile-id': profileId }
      expect((await app.inject({ method: 'DELETE', url: path + '?revision=' + revision, headers: noBody })).statusCode).toBe(200)
      expect(fetchCore).toHaveBeenCalledTimes(4)
      for (const [url, init] of fetchCore.mock.calls) {
        expect(String(url)).toContain('/internal/orgs/' + orgId + '/price-book')
        expect(init?.headers).toMatchObject({ 'x-actor-profile-id': profileId })
      }
      expect(fetchCore.mock.calls[3][1]).toMatchObject({ method: 'DELETE', headers: { 'idempotency-key': 'remove-one' } })
      expect(String(fetchCore.mock.calls[3][0])).toContain(id + '?revision=' + revision)
    } finally { await app.close() }
  })
})

describe('Panel quotes (ADR-0156)', () => {
  const id = '55555555-5555-4555-8555-555555555555'
  const updatedAt = '2026-12-30T10:00:00.000Z'
  const privateLink = { url: 'https://customers.example.test/quote#private', validUntil: '2027-01-12' }
  const draft = { customerId, jobId, items: [
    { description: 'Service', quantity: 1.5, unitPriceCents: 20000, kind: 'labour' },
  ] }
  const detail = {
    ...draft, id, updatedAt, customerName: 'Sam', status: 'draft', validUntil: null, totalCents: 30000, gstCents: 0,
  }

  it('keeps drafts opt-in and sends the authenticated profile on a detail read', async () => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ items: [{
        id, customerName: 'Sam', jobId, state: 'draft', totalCents: 30000, openedCount: 0, sentAt: null, lastOpenedAt: null,
      }], nextCursor: null }))
      .mockResolvedValueOnce(result({ ...detail, url: privateLink.url }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('manager'))
    try {
      const page = await app.inject({ url: '/v1/quotes?state=draft', headers })
      expect(page.json().items[0]).toMatchObject({ id, state: 'draft', jobId, sentAt: null })
      expect(new URL(String(fetchCore.mock.calls[0][0])).searchParams.get('state')).toBe('draft')
      const response = await app.inject({ url: `/v1/quotes/${id}`, headers })
      expect(response.json()).toEqual(detail)
      expect(fetchCore).toHaveBeenLastCalledWith(`https://core.example.test/internal/orgs/${orgId}/quotes/${id}`,
        expect.objectContaining({ headers: expect.objectContaining({ 'x-actor-profile-id': profileId }) }))
    } finally { await app.close() }
  })

  it('validates drafts and update versions, with separate uncached link issuance on Workers', async () => {
    const saved = { id, updatedAt }
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ ...saved, url: privateLink.url }))
      .mockResolvedValueOnce(result(saved))
      .mockResolvedValueOnce(result(privateLink))
    vi.stubGlobal('fetch', fetchCore)
    const app = await createFetchApp(options('owner'))
    const send = (method: string, path: string, payload: unknown) => app.request(`${origin}/v1/quotes${path}`, {
      method, headers: { ...headers, 'idempotency-key': method + path }, body: JSON.stringify(payload),
    })
    for (const input of [
      { ...draft, items: [] }, { ...draft, orgId }, { ...draft, items: [{ ...draft.items[0], quantity: 1.0001 }] },
    ]) expect((await send('POST', '', input)).status).toBe(422)
    expect((await send('PUT', `/${id}`, { draft })).status).toBe(422)
    expect((await send('POST', `/${id}/share`, {})).status).toBe(422)
    expect(fetchCore).not.toHaveBeenCalled()

    const createdQuote = await send('POST', '', draft)
    expect(createdQuote.status).toBe(201)
    expect(await createdQuote.json()).toEqual(saved)
    const edited = await send('PUT', `/${id}`, { updatedAt, draft })
    expect(await edited.json()).toEqual(saved)
    expect(JSON.parse(String(fetchCore.mock.calls[1][1]?.body))).toEqual({ updatedAt, draft })
    const shared = await send('POST', `/${id}/share`, { updatedAt })
    expect(await shared.json()).toEqual(privateLink)
    expect(shared.headers.get('cache-control')).toBe('private, no-store')
    expect(fetchCore).toHaveBeenLastCalledWith(`https://core.example.test/internal/orgs/${orgId}/quotes/${id}/share`,
      expect.objectContaining({ method: 'POST', cache: 'no-store', redirect: 'error', body: JSON.stringify({ updatedAt }) }))
    expect(fetchCore).toHaveBeenCalledTimes(3)
  })

  it('requires a confirmed group, reports changed revisions, and never reflects Core secrets', async () => {
    const fetchCore = vi.fn<typeof fetch>()
    for (const code of ['NUDGE_GROUP_CHANGED', 'QUOTE_CHANGED', 'LINK_ALREADY_ISSUED']) {
      fetchCore.mockResolvedValueOnce(Response.json({ error: { code, message: privateLink.url, details: privateLink } }, { status: 409 }))
    }
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('manager'))
    try {
      const send = (path: string, payload: object, method: 'POST' | 'PUT' = 'POST') =>
        app.inject({ method, url: '/v1/quotes/' + path, payload, headers })
      expect((await send('nudge', {})).statusCode).toBe(422)
      expect((await send('nudge', { nudgeRevision: 'reviewed' })).statusCode).toBe(422)
      expect((await send('nudge', { nudgeRevision: 'reviewed', quoteIds: [id, id] })).statusCode).toBe(422)
      expect((await send('nudge', { nudgeRevision: 'reviewed', recipients: [] })).statusCode).toBe(422)
      for (const [response, code] of [
        [await send('nudge', { nudgeRevision: 'reviewed', quoteIds: [id] }), 'NUDGE_GROUP_CHANGED'],
        [await send(id, { updatedAt, draft }, 'PUT'), 'QUOTE_CHANGED'],
        [await send(`${id}/share`, { updatedAt }), 'LINK_ALREADY_ISSUED'],
      ] as const) {
        expect(response.statusCode).toBe(409)
        expect(response.json().details).toEqual({ code })
        expect(response.body).not.toContain(privateLink.url)
      }
      expect(fetchCore).toHaveBeenCalledTimes(3)
    } finally { await app.close() }
  })
})

describe('Panel invoices (ADR-0156)', () => {
  const id = '66666666-6666-4666-8666-666666666666'
  const line = { description: 'Service', quantity: 1.5, unitPriceCents: 20000 }
  const preview = { customerId, jobId, expectedGstRegistered: false, items: [line] }
  const totals = { subtotalCents: 30000, totalCents: 30000, gstCents: 0 }
  const create = { ...preview, expectedTotalCents: totals.totalCents }
  const balance = { expectedOutstandingCents: 10000 }
  const row = { jobId, title: 'Service call', customerId, customerName: 'Sam', invoiceId: null }
  const job = { ...row, hasAbn: true, gstRegistered: false, acceptedQuotes: [] }
  const detail = {
    id, ...totals, number: 'INV-1', customerId, customerName: 'Sam', jobId, jobTitle: row.title, status: 'SENT',
    paidCents: 20000, outstandingCents: 10000, issuedAt: '2026-12-20T00:00:00Z', dueAt: null, sentAt: null, paidAt: null,
    items: [{ ...line, lineTotalCents: 30000 }],
  }
  const link = { url: 'https://customer.example.test/invoice#private', expiresAt: '2027-01-01T00:00:00Z' }
  const reads = ['summary', 'invoices', 'invoices/' + id, 'invoice-jobs', 'invoice-jobs/' + jobId]
  const posts = ['invoices/preview', 'invoices', ...['issue', 'link', 'remind'].map(action => 'invoices/' + id + '/' + action)]

  it('strips owner fields from the manager projection and forwards confirmed collection actions', async () => {
    const fetchCore = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('manager'))
    const item = { id, customerName: 'Sam', number: detail.number, dueAt: null, overdue: false,
      owedCents: 10000, lastRemindedAt: null, canRemind: true }
    try {
      fetchCore.mockResolvedValueOnce(result({ items: [{ ...detail, ...item }], nextCursor: null, paidThisMonthCents: 80000 }))
      const res = await app.inject({ url: '/v1/payments/receivables', headers })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ items: [item], nextCursor: null })
      for (const [action, response] of [['link', link], ['remind', { messageId: 'sent' }]] as const) {
        fetchCore.mockResolvedValueOnce(result(response))
        const reply = await app.inject({ method: 'POST', url: '/v1/payments/invoices/' + id + '/' + action,
          headers, payload: balance })
        expect(reply.statusCode).toBe(200)
        expect(reply.json()).toEqual(response)
      }
    } finally { await app.close() }
  })

  it('rechecks mixed-role reads and hides nested balances even if an owner session was cached', async () => {
    const config = options('owner')
    const fresh = options('manager').verifier
    const cached = config.verifier
    const ownerRow = { id: customerId, spentCents: 100, owedCents: 15, overdueCents: 10 }
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ items: [ownerRow], nextCursor: null }))
      .mockResolvedValueOnce(result(ownerRow))
      .mockResolvedValueOnce(result({ items: [{ jobId, invoice: detail }], nextCursor: null }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp({ ...config, verifier: {
      verify: (input, flags) => (flags.fresh ? fresh : cached).verify(input, flags),
    } })
    try {
      const hidden = { id: customerId, spentCents: null, owedCents: null, overdueCents: null }
      const get = (path: string) => app.inject({ url: '/v1/' + path, headers })
      expect((await get('customers')).json().items).toEqual([hidden])
      expect((await get('customers/' + customerId)).json()).toEqual(hidden)
      expect((await get('customers/' + customerId + '/jobs')).json().items[0].invoice)
        .toEqual({ number: detail.number, status: detail.status, totalCents: null, owedCents: null })
      expect((await get('payments/summary')).statusCode).toBe(403)
      expect(fetchCore).toHaveBeenCalledTimes(3)
    } finally { await app.close() }
  })

  it.each(['manager', 'tradie'] as const)('blocks a %s on owner-only financial reads, previews and writes', async role => {
    const fetchCore = vi.fn()
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options(role))
    try {
      for (const path of reads) {
        expect((await app.inject({ url: '/v1/payments/' + path, headers })).statusCode).toBe(403)
      }
      expect((await app.inject({ url: '/v1/reports?period=month', headers })).statusCode).toBe(403)
      for (const path of posts) {
        if (role === 'manager' && (path.endsWith('/link') || path.endsWith('/remind'))) continue
        expect((await app.inject({ method: 'POST', url: '/v1/payments/' + path, headers, payload: {} })).statusCode).toBe(403)
      }
      expect(fetchCore).not.toHaveBeenCalled()
    } finally { await app.close() }
  })

  it('checks profile, job and invoice identity and excludes private links from reads', async () => {
    const fetchCore = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ items: [row], nextCursor: null }))
      .mockResolvedValueOnce(result({ ...job, jobId: id }))
      .mockResolvedValueOnce(result(job))
      .mockResolvedValueOnce(result({ ...detail, id: jobId }))
      .mockResolvedValueOnce(result({ ...detail, ...link }))
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      for (const auth of [{ cookie: 'fixture=1' }, { ...headers, 'x-expected-profile-id': jobId }]) {
        const mismatch = await app.inject({ url: '/v1/payments/invoices', headers: auth })
        expect(mismatch.statusCode).toBe(409)
        expect(mismatch.json().code).toBe('PROFILE_CHANGED')
      }
      expect(fetchCore).not.toHaveBeenCalled()
      const get = (path: string) => app.inject({ url: '/v1/payments/' + path, headers })
      expect((await get('invoice-jobs?limit=5&q=%20Sam%20&orgId=' + id)).json().items).toEqual([row])
      const url = new URL(String(fetchCore.mock.calls[0][0]))
      expect(url.pathname).toBe('/internal/orgs/' + orgId + '/payments/invoice-jobs')
      expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'Sam', limit: '5' })
      expect((await get('invoice-jobs/' + jobId)).statusCode).toBe(404)
      expect((await get('invoice-jobs/' + jobId)).json()).toEqual(job)
      expect((await get('invoices/' + id)).statusCode).toBe(404)
      expect((await get('invoices/' + id)).json()).toEqual(detail)
      for (const [, init] of fetchCore.mock.calls) expect(init?.headers).toMatchObject({ 'x-actor-profile-id': profileId })
    } finally { await app.close() }
  })

  it('separates preview, confirmation, issue, private link and partial balance reminder on Workers', async () => {
    const fetchCore = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchCore)
    const app = await createFetchApp(options('owner'))
    const send = (path: string, body: unknown, intent = true) => app.request(origin + '/v1/payments/invoices' + path, {
      method: 'POST', body: JSON.stringify(body), headers: {
        cookie: headers.cookie, origin, 'x-expected-profile-id': profileId, 'content-type': 'application/json',
        ...(intent && { 'idempotency-key': 'save' + path }),
      },
    })
    expect((await send('', preview)).status).toBe(422)
    expect((await send('', create, false)).status).toBe(422)
    expect((await send('/preview', { ...preview, totalCents: 1 })).status).toBe(422)
    expect((await send('/' + id + '/remind', { expectedOutstandingCents: 0 })).status).toBe(422)
    expect((await send('/' + id + '/remind', { ...balance, phone: 'private' })).status).toBe(422)
    expect(fetchCore).not.toHaveBeenCalled()

    for (const [path, input, response] of [
      ['/preview', preview, totals],
      ['', create, { id }],
      ['/' + id + '/issue', { expectedOutstandingCents: totals.totalCents }, { id }],
      ['/' + id + '/link', balance, link],
      ['/' + id + '/remind', balance, { messageId: 'sent' }],
      ['/' + id + '/link', { expectedOutstandingCents: 0 }, link],
    ] as const) {
      fetchCore.mockResolvedValueOnce(result({ ...response, url: link.url }))
      const res = await send(path, input, path !== '/preview')
      expect(res.status).toBe(path ? 200 : 201)
      expect(await res.json()).toEqual(response)
      if (path.endsWith('/link')) expect(res.headers.get('cache-control')).toBe('private, no-store')
      const [url, init] = fetchCore.mock.calls.at(-1)!
      expect(url).toBe('https://core.example.test/internal/orgs/' + orgId + '/payments/invoices' + path)
      expect(init).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error' })
      expect(JSON.parse(String(init?.body))).toEqual(input)
      expect(init?.headers).toMatchObject({ 'x-actor-profile-id': profileId, 'x-request-id': expect.any(String) })
      expect(new Headers(init?.headers).get('idempotency-key')).toBe(path === '/preview' ? null : 'save' + path)
    }
  })

  it('allows only a validated existing invoice ID on conflicts and never replays a lost link', async () => {
    const fetchCore = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchCore)
    const app = buildApp(options('owner'))
    try {
      for (const [path, payload, code] of [
        ['', create, 'INVOICE_ALREADY_EXISTS'], ['', create, 'INVOICE_TOTAL_CHANGED'],
        ['/' + id + '/issue', balance, 'INVOICE_BALANCE_CHANGED'],
        ['/' + id + '/remind', balance, 'SMS_OPTED_OUT'], ['/' + id + '/link', balance, 'LINK_ALREADY_ISSUED'],
      ] as const) {
        fetchCore.mockResolvedValueOnce(Response.json({ error: {
          code, message: link.url, details: { invoiceId: id, ...link },
        } }, { status: 409 }))
        const res = await app.inject({ method: 'POST', url: '/v1/payments/invoices' + path, headers, payload })
        expect(res.statusCode).toBe(409)
        expect(res.json().details).toEqual(code === 'INVOICE_ALREADY_EXISTS' ? { code, invoiceId: id } : { code })
        expect(res.body).not.toContain(link.url)
      }
      fetchCore.mockRejectedValueOnce(new Error(link.url))
        .mockResolvedValueOnce(result({ ...link, url: 'https://example.test/invoice?token=private' }))
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await app.inject({ method: 'POST', url: '/v1/payments/invoices/' + id + '/link', headers, payload: balance })
        expect(res.statusCode).toBe(502)
        expect(res.body).not.toContain('private')
      }
      expect(fetchCore).toHaveBeenCalledTimes(7)
    } finally { await app.close() }
  })
})
