import { randomUUID } from 'node:crypto'
import { withTenant } from '@tradiemate/contracts/tenant-db'
import { and, eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { customerLinkTokens } from '../../src/db/schema/customer-links'
import { invoiceItems } from '../../src/db/schema/invoices'
import { profiles } from '../../src/db/schema/profiles'
import { quoteEvents, quotes } from '../../src/db/schema/quotes'
import { organisations } from '../../src/db/schema/teams'
import { tradies } from '../../src/db/schema/tradies'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
describe.skipIf(!runtime)('Quote decisions under Core RLS', () => {
  let app: FastifyInstance
  beforeAll(async () => {
    const url = new URL(runtime!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'tm_core_api_fixture') throw Error('Disposable fixture required')
    vi.stubEnv('DATABASE_URL', runtime!)
    const { assertCoreRole } = await import('../../src/config/db')
    const { MapboxService } = await import('../../src/services/mapbox.service')
    vi.spyOn(MapboxService, 'geocodeAddress').mockResolvedValue(null)
    const storage = await import('../../src/services/s3.service')
    vi.spyOn(storage, 'uploadToS3').mockResolvedValue('https://fixture.invalid/invoice.pdf')
    await assertCoreRole('tm_core_runtime')
    const { buildApp } = await import('../../src/app')
    app = await buildApp()
  })
  afterAll(async () => {
    await app?.close()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  async function account() {
    const register = await app.inject({ method: 'POST', url: '/auth/email/register', payload: {
      email: `${randomUUID()}@example.test`, password: 'FixturePassword123!',
      first_name: 'Quotes', last_name: 'Test', trade_type: 'PLUMBER',
    } })
    expect(register.statusCode).toBe(201)
    const { db } = await import('../../src/config/db')
    const { tradie_id: tradieId, access_token: accessToken } = register.json().data
    await db.update(tradies).set({ isOnboarded: true }).where(eq(tradies.id, tradieId))
    const headers = { authorization: `Bearer ${accessToken}` }
    const customer = await app.inject({ method: 'POST', url: '/customers', headers, payload: {
      name: 'Test Customer', phone: '0400000000', address: '1 Test St',
    } })
    expect(customer.statusCode, customer.body).toBe(201)
    const { id: customerId, orgId } = customer.json().data
    return { headers, customerId, orgId }
  }

  const items = [
    { kind: 'labour', description: 'Tap repair', quantity: 1.5, unitPriceCents: 5000 },
    { kind: 'material', description: 'New washer', quantity: 2, unitPriceCents: 1250 },
  ]
  const base = '/invoices/quotes'
  type Account = Awaited<ReturnType<typeof account>>
  function create(user: Account, key = randomUUID(), jobId?: string) {
    return app.inject({ method: 'POST', url: base, headers: { ...user.headers, 'idempotency-key': key },
      payload: { customerId: user.customerId, items, jobId } })
  }

  async function link(user: Account, id: string, updatedAt: string) {
    const res = await app.inject({ method: 'POST', url: `${base}/${id}/share`, headers: user.headers, payload: { updatedAt } })
    expect(res.statusCode, res.body).toBe(200)
    const url = new URL(res.json().data.url)
    expect(url.pathname).toBe('/quote')
    expect(url.search).toBe('')
    return { 'x-customer-link': url.hash.slice(1) }
  }

  function decide(headers: Record<string, string>, decision = 'accepted') {
    return app.inject({ method: 'POST', url: '/public/quote/decision', headers, payload: { decision } })
  }

  it('locks the reviewed deposit, reuses direct Checkout and settles only the balance after webhook retries', async () => {
    const { db } = await import('../../src/config/db')
    const { stripe } = await import('../../src/config/stripe')
    const { paymentProviderAccounts, paymentLedger } = await import('../../src/db/schema/org-payments')
    const { PaymentService } = await import('../../src/services/payment.service')
    const owner = await account()
    const { orgId, customerId, headers } = owner
    const stripeAccount = 'acct_' + randomUUID()
    const save = (terms: object) => app.inject({ method: 'POST', url: base, remoteAddress: '127.0.0.104',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: { customerId, items: [
        { ...items[0], optionGroup: 'good' }, { ...items[0], quantity: 2, optionGroup: 'best' },
        { ...items[1], isOptional: true },
      ], ...terms } })
    expect((await save({ depositCents: 500 })).statusCode).toBe(409)
    await withTenant(orgId, async () => {
      await db.update(organisations).set({ abn: '10000000000', gstRegistered: true }).where(eq(organisations.id, orgId))
      await db.insert(paymentProviderAccounts).values({
        orgId, provider: 'stripe', externalAccountId: stripeAccount, status: 'active',
        capabilities: ['card_payments'], isDefault: true,
      })
    })
    expect((await save({ depositCents: 8251 })).statusCode).toBe(422)
    expect((await save({ depositCents: 500, depositPercentBps: 2000 })).statusCode).toBe(422)
    expect((await save({ depositCents: 500 })).json().data.depositCents).toBe(500)
    const saved = await save({ depositPercentBps: 2500 })
    expect(saved.statusCode, saved.body).toBe(201)
    const { id, updatedAt, depositCents } = saved.json().data
    expect(depositCents).toBe(2063)
    const access = await link(owner, id, updatedAt)
    const approve = (expectedDepositCents?: number) => app.inject({
      method: 'POST', url: '/public/quote/decision', headers: access, remoteAddress: '127.0.0.104',
      payload: { decision: 'accepted', expectedDepositCents, selection: {
        optionGroup: 'best', optionalIndexes: [2], expectedTotalCents: 13750,
      } },
    })
    const checkout = () => app.inject({ method: 'POST', url: '/public/quote/checkout', headers: access, remoteAddress: '127.0.0.104' })
    expect((await approve()).statusCode).toBe(409)
    expect((await approve(2063)).statusCode).toBe(409)
    expect((await checkout()).statusCode).toBe(404)
    const accepted = await approve(3438)
    expect(accepted.statusCode, accepted.body).toBe(200)
    expect(accepted.json().data).toMatchObject({ status: 'accepted', depositCents: 3438, depositPaid: false })
    expect((await approve(3438)).statusCode).toBe(200)
    const session = {
      id: 'cs_' + randomUUID(), url: 'https://checkout.stripe.com/test', currency: 'aud',
      amount_total: 3438, mode: 'payment', status: 'open', payment_status: 'unpaid',
      metadata: {} as Record<string, string>,
    }
    const create = vi.spyOn(stripe.checkout.sessions, 'create').mockImplementation(async (body, options) => {
      expect(options?.stripeAccount).toBe(stripeAccount)
      expect(body?.line_items?.[0].price_data?.unit_amount).toBe(3438)
      expect(body?.payment_intent_data).toEqual({ metadata: body?.metadata })
      session.metadata = body?.metadata as Record<string, string>
      return session as never
    })
    const retrieve = vi.spyOn(stripe.checkout.sessions, 'retrieve').mockResolvedValue(session as never)
    try {
      const first = await checkout()
      expect(first.statusCode, first.body).toBe(200)
      expect((await checkout()).json().data).toEqual({ url: session.url })
      expect(create).toHaveBeenCalledTimes(1)
      expect(retrieve).toHaveBeenCalledTimes(1)
      const scope = { orgId, invoiceId: session.metadata.invoice_id, requestId: randomUUID() }
      const intent = { id: 'pi_' + randomUUID(), status: 'succeeded', currency: 'aud',
        metadata: session.metadata, amount_received: 3438 }
      const settle = (account = stripeAccount) => withTenant(orgId, () => db.transaction(tx =>
        PaymentService.verifyAndSettleStripePayment({ ...scope, source: 'webhook',
          evidence: { intent: intent as never, stripeAccount: account } }, tx)))
      await expect(settle('acct_other')).rejects.toMatchObject({ code: 'PAYMENT_MISMATCH' })
      const pair = await Promise.all([settle(), settle()])
      expect(pair.map(row => row.alreadyPaid).sort()).toEqual([false, true])
      expect(pair[0].invoice).toMatchObject({ paidCents: 3438, totalCents: 13750, status: 'DRAFT', paidAt: null })
      expect((await checkout()).statusCode).toBe(409)
      expect((await approve(3438)).json().data.depositPaid).toBe(true)
      const final = await withTenant(orgId, () => PaymentService.markInvoicePaid({
        ...scope, method: 'CASH', source: 'client', expectedAmountCents: 10312,
      }))
      expect(final.invoice).toMatchObject({ status: 'PAID', paidCents: 13750 })
      expect((await settle()).alreadyPaid).toBe(true)
      const ledger = await withTenant(orgId, async () => db.select().from(paymentLedger)
        .where(eq(paymentLedger.invoiceId, scope.invoiceId)))
      expect(ledger.map(r => r.amountCents).sort((a, b) => a - b)).toEqual([3438, 10312])
      expect(ledger.reduce((sum, r) => sum + r.gstCents, 0)).toBe(1250)
    } finally {
      create.mockRestore()
      retrieve.mockRestore()
    }
  })

  it('allows required work with optional extras and rejects a package that was never offered', async () => {
    const owner = await account()
    const save = await app.inject({ method: 'POST', url: base,
      headers: { ...owner.headers, 'idempotency-key': randomUUID() },
      payload: { customerId: owner.customerId, items: [items[0], { ...items[1], isOptional: true }] } })
    expect(save.statusCode, save.body).toBe(201)
    const { id, updatedAt, totalCents } = save.json().data
    const headers = await link(owner, id, updatedAt)
    const accept = (optionGroup?: string) => app.inject({
      method: 'POST', url: '/public/quote/decision', headers, remoteAddress: '127.0.0.92',
      payload: { decision: 'accepted', selection: { optionGroup, optionalIndexes: [], expectedTotalCents: totalCents } },
    })
    expect((await accept('good')).statusCode).toBe(422)
    const accepted = await accept()
    expect(accepted.statusCode, accepted.body).toBe(200)
    expect(accepted.json().data).toMatchObject({ status: 'accepted', totalCents, items: [items[0]] })
    expect(accepted.json().data.items).toHaveLength(1)
  })

  it('freezes the offered GST basis and accepts exactly one package across competing private links', async () => {
    const owner = await account()
    const { db } = await import('../../src/config/db')
    const registration = (gstRegistered: boolean) => withTenant(owner.orgId, () => db.update(organisations)
      .set({ gstRegistered }).where(eq(organisations.id, owner.orgId)).execute())
    await registration(true)
    const offer = [
      { ...items[0], optionGroup: 'good' },
      { ...items[0], optionGroup: 'better', description: 'Replace tap', unitPriceCents: 8000 },
      { ...items[1], optionGroup: 'better' },
      { ...items[1], optionGroup: 'best', description: 'Premium tap', unitPriceCents: 10000 },
      { ...items[1], isOptional: true, description: 'Extra seal' },
    ]
    const save = await app.inject({ method: 'POST', url: base,
      headers: { ...owner.headers, 'idempotency-key': randomUUID() }, payload: { customerId: owner.customerId, items: offer } })
    expect(save.statusCode, save.body).toBe(201)
    const { id, updatedAt } = save.json().data
    expect(save.json().data.totalCents).toBe(8250)
    const path = base + '/' + id
    const flatten = await app.inject({ method: 'PATCH', url: path, headers: owner.headers,
      payload: { draft: { customerId: owner.customerId, items }, updatedAt } })
    expect(flatten.statusCode).toBe(409)
    const first = await link(owner, id, updatedAt)
    const detail = () => app.inject({ url: path, headers: owner.headers })
    const second = await link(owner, id, (await detail()).json().data.updatedAt)
    await registration(false)
    const read = () => app.inject({ url: '/public/quote', headers: first, remoteAddress: '127.0.0.91' })
    const initial = await read()
    expect(initial.json().data).toMatchObject({ status: 'sent', gstRegistered: true, items: offer })
    expect(initial.body).not.toMatch(/"id"|orgId|customerId|jobId|isSelected|0400000000/)
    const approve = (headers: Record<string, string>, selection?: object) => app.inject({
      method: 'POST', url: '/public/quote/decision', headers, remoteAddress: '127.0.0.91',
      payload: { decision: 'accepted', selection },
    })
    const better = { optionGroup: 'better', optionalIndexes: [4], expectedTotalCents: 18700 }
    const best = { optionGroup: 'best', optionalIndexes: [], expectedTotalCents: 22000 }
    for (const invalid of [undefined, { ...better, optionGroup: 'unknown' }, { ...better, optionalIndexes: [4, 4] },
      { ...better, optionalIndexes: [0] }, { ...better, optionalIndexes: [8] }, { ...better, gstCents: 1 }]) {
      expect((await approve(first, invalid)).statusCode).toBe(422)
    }
    expect((await approve(first, { ...better, expectedTotalCents: 1 })).statusCode).toBe(409)
    expect((await read()).json().data.status).toBe('sent')
    const results = await Promise.all([approve(first, better), approve(second, best)])
    expect(results.map(r => r.statusCode).sort(), results.map(r => r.statusCode)).toEqual([200, 409])
    const won = results[0].statusCode === 200 ? better : best
    const chosen = won === better ? [offer[1], offer[2], offer[4]] : [offer[3]]
    expect((await approve(first, won)).statusCode).toBe(200)
    expect((await read()).json().data).toMatchObject({ status: 'accepted', totalCents: won.expectedTotalCents, items: chosen })
    const accepted = (await detail()).json().data
    expect(accepted.gstRegistered).toBe(true)
    expect(accepted.items).toMatchObject(chosen)
    const jobs = (await app.inject({ url: '/jobs', headers: owner.headers })).json().data.jobs
    expect(jobs).toMatchObject([{ id: accepted.jobId, title: chosen[0].description }])
    const settings = await app.inject({ url: '/invoices/settings?jobId=' + accepted.jobId, headers: owner.headers })
    expect(settings.json().data.acceptedQuotes[0].items.map((line: { description: string }) => line.description))
      .toEqual(chosen.map(line => line.description))
  })

  it('edits drafts, isolates tenants and accepts exactly once across shared links and retries', async () => {
    const owner = await account()
    const other = await account()
    const { db } = await import('../../src/config/db')
    await withTenant(owner.orgId, () => db.update(organisations).set({ gstRegistered: true })
      .where(eq(organisations.id, owner.orgId)).execute())
    const key = randomUUID()
    const draft = await create(owner, key)
    expect(draft.statusCode, draft.body).toBe(201)
    const { id, updatedAt } = draft.json().data
    expect(draft.json().data).toMatchObject({ status: 'draft', totalCents: 11000, gstCents: 1000 })
    expect((await create(owner, key)).json().data.id).toBe(id)
    expect((await create({ ...owner, customerId: other.customerId })).statusCode).toBe(404)
    const url = `${base}/${id}`
    expect((await app.inject({ url, headers: other.headers })).statusCode).toBe(404)
    expect((await app.inject({ url: base, headers: other.headers })).json().data.quotes).toEqual([])
    const patch = () => app.inject({ method: 'PATCH', url, headers: owner.headers, payload: {
      draft: { customerId: owner.customerId, items: items.slice(0, 1) }, updatedAt,
    } })
    const edit = await patch()
    expect(edit.statusCode, edit.body).toBe(200)
    expect(edit.json().data.totalCents).toBe(8250)
    expect((await patch()).statusCode).toBe(409)
    const first = await link(owner, id, edit.json().data.updatedAt)
    const current = await app.inject({ url, headers: owner.headers })
    const second = await link(owner, id, current.json().data.updatedAt)
    expect((await patch()).statusCode).toBe(409)
    const read = await app.inject({ url: '/public/quote', headers: first })
    expect(read.statusCode, read.body).toBe(200)
    expect(read.headers['cache-control']).toContain('no-store')
    expect(read.json().data).toMatchObject({ status: 'sent', totalCents: 8250 })
    expect(read.body).not.toMatch(/orgId|customerId|jobId|0400000000|1 Test St|Test Customer/)
    expect((await app.inject({ url: '/public/track/live', headers: first })).statusCode).toBe(404)
    expect((await app.inject({ url: '/jobs', headers: owner.headers })).json().data.jobs).toHaveLength(0)
    const accepted = await Promise.all([decide(first), decide(second)])
    for (const result of accepted) {
      expect(result.statusCode, result.body).toBe(200)
      expect(result.json().data.status).toBe('accepted')
    }
    expect((await decide(first, 'declined')).statusCode).toBe(409)
    const jobs = await app.inject({ url: '/jobs', headers: owner.headers })
    expect(jobs.json().data.jobs).toHaveLength(1)
    const job = jobs.json().data.jobs[0]
    expect(job).toMatchObject({ title: 'Tap repair', status: 'UPCOMING', source: 'WEBSITE', scheduledAt: null })
    const schedule = await app.inject({ method: 'PATCH', url: `/jobs/${job.id}/schedule`, headers: owner.headers,
      payload: { address: '1 Test St, Bardon', scheduledAt: new Date(Date.now() + 3600000).toISOString(),
        estimatedDurationMin: 60, expectedVersion: job.version } })
    expect(schedule.statusCode, schedule.body).toBe(200)
    const list = await app.inject({ url: base, headers: owner.headers })
    expect(list.json().data.quotes[0]).toMatchObject({ id, status: 'accepted', jobId: job.id })
    const events = await withTenant(owner.orgId, () => db.select().from(quoteEvents)
      .where(and(eq(quoteEvents.quoteId, id), eq(quoteEvents.kind, 'accepted'))).execute())
    expect(events).toHaveLength(1)
    const linked = await create(owner, randomUUID(), job.id)
    expect(linked.statusCode, linked.body).toBe(201)
    const linkedQuote = linked.json().data
    const settings = (user: Account) => app.inject({ url: '/invoices/settings?jobId=' + job.id, headers: user.headers })
    expect((await settings(other)).json().data.acceptedQuotes).toEqual([])
    expect((await settings(owner)).json().data.acceptedQuotes).toMatchObject([{ id, totalCents: 8250 }])
    expect((await decide(await link(owner, linkedQuote.id, linkedQuote.updatedAt))).statusCode).toBe(200)
    const choices = await settings(owner)
    expect(choices.headers['cache-control']).toContain('no-store')
    expect(choices.json().data.acceptedQuotes).toMatchObject([
      { id: linkedQuote.id, items, totalCents: 11000 }, { id, items: items.slice(0, 1), totalCents: 8250 },
    ])
    expect(choices.body).not.toMatch(/linkToken|customerId|orgId/)
    expect((await app.inject({ url: '/jobs', headers: owner.headers })).json().data.jobs).toHaveLength(1)
  })

  it('takes a web-approved quote through scheduling, work, issue and a cash receipt', async () => {
    const user = await account()
    const { headers, orgId } = user
    const { db } = await import('../../src/config/db')
    await withTenant(orgId, () => db.update(organisations).set({ abn: '10000000000', gstRegistered: false })
      .where(eq(organisations.id, orgId)).execute())
    const quote = (await create(user)).json().data
    const customer = await link(user, quote.id, quote.updatedAt)
    expect((await decide(customer)).statusCode).toBe(200)
    const accepted = (await app.inject({ url: `${base}/${quote.id}`, headers })).json().data
    const jobUrl = `/jobs/${accepted.jobId}`
    const profile = (await app.inject({ url: '/auth/me', headers })).json().data.activeProfile
    const status = async (value: string) => app.inject({ method: 'PATCH', url: jobUrl + '/status',
      headers: { ...headers, 'x-expected-profile-id': profile.id, 'idempotency-key': randomUUID() },
      payload: { status: value, expectedVersion: (await app.inject({ url: jobUrl, headers })).json().data.version } })
    expect((await status('IN_PROGRESS')).statusCode).toBe(409)
    const job = (await app.inject({ url: jobUrl, headers })).json().data
    const booked = await app.inject({ method: 'PATCH', url: jobUrl + '/schedule', headers,
      payload: { address: '1 Test St, Bardon', scheduledAt: new Date().toISOString(),
        estimatedDurationMin: 60, expectedVersion: job.version } })
    expect(booked.statusCode, booked.body).toBe(200)
    expect((await status('IN_PROGRESS')).statusCode).toBe(200)
    expect((await status('COMPLETED')).statusCode).toBe(200)
    const settings = await app.inject({ url: '/invoices/settings?jobId=' + job.id, headers })
    const [source] = settings.json().data.acceptedQuotes
    expect(source).toMatchObject({ id: quote.id, totalCents: 10000, items })
    const issue = (quoteId: string, lines: unknown[], key = randomUUID()) =>
      app.inject({ method: 'POST', url: '/invoices', headers: { ...headers, 'idempotency-key': key },
        payload: { jobId: job.id, quoteId, items: lines, expectedGstRegistered: false } })
    expect((await issue(randomUUID(), items)).statusCode).toBe(409)
    expect((await issue(quote.id, [{ ...items[0], unitPriceCents: 1 }, items[1]])).statusCode).toBe(409)
    expect((await issue(quote.id, items.slice(0, 1))).statusCode).toBe(409)
    expect((await issue(quote.id, [...items, { ...items[0], quantity: 0.0001 }])).statusCode).toBe(422)
    const key = randomUUID()
    const invoice = await issue(source.id, source.items, key)
    expect(invoice.statusCode, invoice.body).toBe(201)
    expect(invoice.json().data).toMatchObject({ totalCents: 10000, gstCents: 0, customerId: user.customerId })
    const invoiceId = invoice.json().data.id
    expect((await issue(source.id, source.items, key)).json().data.id).toBe(invoiceId)
    const [bill] = await withTenant(orgId, () => db.select({ id: quotes.invoiceId }).from(quotes)
      .where(eq(quotes.id, quote.id)).execute())
    expect(bill.id).toBe(invoiceId)
    expect((await app.inject({ method: 'PATCH', url: `/invoices/${invoiceId}/send`, headers })).statusCode).toBe(200)
    const share = await app.inject({ method: 'POST', url: '/payments/invoice-link', headers, payload: { invoiceId } })
    expect(share.statusCode, share.body).toBe(200)
    const receipt = () => app.inject({ url: '/public/invoice',
      headers: { 'x-customer-link': new URL(share.json().data.url).hash.slice(1) } })
    expect((await receipt()).json().data).toMatchObject({ status: 'SENT', paidCents: 0 })
    const cash = await app.inject({ method: 'POST', url: '/payments/record-cash', headers, payload: { invoiceId } })
    expect(cash.statusCode, cash.body).toBe(200)
    expect((await receipt()).json().data).toMatchObject({ status: 'PAID', paidCents: accepted.totalCents, canPay: false })
  })

  it('syncs an accepted quote and fractional extras with GST once, preserving the original agreement', async () => {
    const user = await account()
    const { orgId, headers } = user
    const { db } = await import('../../src/config/db')
    const [profile] = await withTenant(orgId, async () => {
      await db.update(organisations).set({ abn: '10000000000', gstRegistered: true }).where(eq(organisations.id, orgId))
      return db.select({ id: profiles.id }).from(profiles).where(eq(profiles.orgId, orgId)).execute()
    })
    const draft = (await create(user)).json().data
    await decide(await link(user, draft.id, draft.updatedAt))
    const read = async () => (await app.inject({ url: base + '/' + draft.id, headers })).json().data
    const approved = await read()
    const extra = { description: 'Extra pipe', quantity: 1.005, unitPriceCents: 100 }
    const payload = { orgId, profileId: profile.id, queue: [{
      action: 'CREATE_INVOICE', idempotencyKey: randomUUID(),
      payload: { jobId: approved.jobId, quoteId: draft.id, invoiceId: 'local-invoice-test',
        items: [...items, extra], expectedGstRegistered: true },
    }] }
    const sync = async () => (await app.inject({ method: 'POST', url: '/sync', headers, payload })).json().data.results[0]
    const result = await sync()
    expect(result).toMatchObject({ status: 'SUCCESS', serverId: expect.any(String) })
    expect(await sync()).toEqual(result)
    const detail = await app.inject({ url: '/invoices/' + result.serverId, headers })
    expect(detail.json().data).toMatchObject({ subtotalCents: 10101, gstCents: 1010, totalCents: 11111 })
    const lines = await withTenant(orgId, () => db.select().from(invoiceItems)
      .where(eq(invoiceItems.invoiceId, result.serverId)).orderBy(invoiceItems.sortOrder).execute())
    expect(lines).toMatchObject([
      { kind: 'labour', lineTotalCents: 7500 }, { kind: 'material', lineTotalCents: 2500 },
      { description: extra.description, lineTotalCents: 101 },
    ])
    expect(await read()).toMatchObject({ items, totalCents: 11000, gstCents: 1000 })
  })

  it('rejects revoked/expired links and records a decline without creating work', async () => {
    const owner = await account()
    const { db } = await import('../../src/config/db')
    const draft = await create(owner)
    expect(draft.statusCode, draft.body).toBe(201)
    const { id, updatedAt } = draft.json().data
    const first = await link(owner, id, updatedAt)
    await withTenant(owner.orgId, () => db.transaction(async tx => {
      const revoked = await tx.update(customerLinkTokens).set({ revokedAt: new Date() })
        .where(eq(customerLinkTokens.quoteId, id)).returning({ id: customerLinkTokens.quoteId })
      expect(revoked).toHaveLength(1)
    }))
    const revoked = await decide(first)
    expect(revoked.statusCode, revoked.body).toBe(404)
    const current = await app.inject({ url: `${base}/${id}`, headers: owner.headers })
    const fresh = await link(owner, id, current.json().data.updatedAt)
    expect((await decide(fresh, 'declined')).json().data.status).toBe('declined')
    expect((await decide(fresh)).statusCode).toBe(409)
    expect((await app.inject({ url: '/jobs', headers: owner.headers })).json().data.jobs).toHaveLength(0)
    const old = (await create(owner)).json().data
    const expired = await link(owner, old.id, old.updatedAt)
    await withTenant(owner.orgId, () => db.update(quotes).set({ validUntil: '2000-01-01' })
      .where(eq(quotes.id, old.id)).execute())
    expect((await decide(expired)).statusCode).toBe(404)
    expect((await app.inject({ url: '/public/quote', headers: expired })).statusCode).toBe(404)
  })
})
