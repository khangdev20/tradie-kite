import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import PDFDocument from 'pdfkit'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type Stripe from 'stripe'

vi.mock('../../src/services/notification.service', () => ({ NotificationService: { notifyTradie: vi.fn() } }))

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
const setup = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!runtime || !setup)('customer invoices under a restricted Core role', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let stripe: Stripe
  beforeAll(async () => {
    if ([runtime!, setup!].some(value => new URL(value).hostname !== '127.0.0.1') ||
        new URL(runtime!).username !== 'tm_core_api_fixture' || new URL(setup!).username !== 'c1_test') throw Error('Disposable database required')
    sql = postgres(setup!, { max: 2 })
    vi.stubEnv('DATABASE_URL', runtime!)
    vi.stubEnv('WEB_APP_URL', 'https://web.example.test')
    const { assertCoreRole } = await import('../../src/config/db')
    await assertCoreRole('tm_core_runtime')
    stripe = (await import('../../src/config/stripe')).stripe
    api = await (await import('../../src/app')).buildApp()
  })
  afterEach(() => { vi.restoreAllMocks() })
  afterAll(async () => {
    await api?.close()
    await sql?.end()
    vi.unstubAllEnvs()
  })

  async function fixture() {
    const login = await api.inject({
      method: 'POST', url: '/auth/email/register', payload: {
        email: `inv-${randomUUID()}@example.test`, password: 'InvoiceFixtureOnly123!',
        first_name: 'Local', last_name: 'Plumber', trade_type: 'PLUMBER',
      },
    })
    expect(login.statusCode, login.body).toBe(201)
    const { tradie_id: owner, access_token: accessToken } = login.json().data
    const auth = { authorization: 'Bearer ' + accessToken }
    await sql`update tradies set is_onboarded=true where id=${owner}`
    const [org] = await sql`select id from organisations where owner_id=${owner}`
    const [invoice] = await sql`insert into invoices
      (org_id,tradie_id,invoice_number,sequence_number,status,subtotal_cents,gst_cents,total_cents)
      values (${org.id},${owner},'INV-001',1,'SENT',10000,1000,11000) returning id`
    const account = 'acct_' + randomUUID()
    await sql`insert into payment_provider_accounts (org_id,provider,external_account_id,status,capabilities,is_default)
      values (${org.id},'stripe',${account},'active',array['card_payments'],true)`
    const issue = (headers = auth) => api.inject({ method: 'POST', url: '/payments/invoice-link', headers, payload: { invoiceId: invoice.id } })
    const response = await issue()
    expect(response.statusCode, response.body).toBe(200)
    const { url } = response.json().data
    expect(url).toMatch(/^https:\/\/web\.example\.test\/invoice#[\w-]{43}$/)
    const headers = { 'x-customer-link': new URL(url).hash.slice(1) }
    const read = () => api.inject({ url: '/public/invoice', headers })
    const checkout = () => api.inject({ method: 'POST', url: '/public/invoice/checkout', headers })
    return { read, headers, issue, checkout, account, auth, id: invoice.id, owner, orgId: org.id }
  }

  it('starts the seven-day term on first issue, drops a cached draft PDF and leaves retries unchanged', async () => {
    const f = await fixture()
    const storage = await import('../../src/services/s3.service')
    const upload = vi.spyOn(storage, 'uploadToS3').mockResolvedValue('test')
    vi.spyOn(storage, 'getSignedS3Url').mockResolvedValue('https://fixture.invalid/invoice.pdf')
    const text = vi.spyOn(PDFDocument.prototype, 'text')
    const timeZone = 'Australia/Sydney'
    await sql`update organisations set timezone=${timeZone}, abn='51824753556' where id=${f.orgId}`
    await sql`update invoices set sequence_number=20, invoice_number='INV-020' where id=${f.id}`
    const [job] = await sql`insert into jobs (org_id, tradie_id, title, address, status)
      values (${f.orgId}, ${f.owner}, 'Job', 'Test St', 'COMPLETED') returning id`
    const created = await api.inject({ method: 'POST', url: '/invoices',
      headers: { ...f.auth, 'idempotency-key': randomUUID() },
      payload: { jobId: job.id, items: [{ description: 'Labour', quantity: 1, unitPriceCents: 10000 }] } })
    expect(created.statusCode, created.body).toBe(201)
    const draft = created.json().data
    expect(draft).toMatchObject({ status: 'DRAFT', dueAt: null })
    expect(upload.mock.calls[0][0]).toContain('-draft.pdf')
    expect(text.mock.calls.some(([line]) => String(line).startsWith('Due:'))).toBe(false)
    const url = '/invoices/' + draft.id
    await sql`update invoices set issued_at=now()-interval '10 days', due_at=now()-interval '3 days' where id=${draft.id}`
    expect((await api.inject({ url, headers: f.auth })).json().data.dueAt).toBeNull()
    const issue = async () => (await api.inject({ method: 'PATCH', url: url + '/send', headers: f.auth })).json().data
    const sent = await issue()
    expect(sent).toMatchObject({ status: 'SENT', timeZone, alreadySent: false, overdueDays: null })
    const [row] = await sql`select pdf_url, pdf_generated_at, issued_at=sent_at as issued,
      (due_at at time zone timezone)::date - (sent_at at time zone timezone)::date as days
      from invoices i join organisations o on o.id=i.org_id where i.id=${draft.id}`
    expect(row).toMatchObject({ pdf_url: null, pdf_generated_at: null, issued: true, days: 7 })
    expect(await issue()).toEqual({ ...sent, alreadySent: true })
    const link = await api.inject({ method: 'POST', url: '/payments/invoice-link', headers: f.auth, payload: { invoiceId: draft.id } })
    const read = await api.inject({ url: '/public/invoice', headers: { 'x-customer-link': new URL(link.json().data.url).hash.slice(1) } })
    expect(read.json().data).toMatchObject({ timeZone, issuedAt: sent.sentAt, dueAt: sent.dueAt })
    text.mockClear()
    expect((await api.inject({ url: url + '/pdf', headers: f.auth })).statusCode).toBe(200)
    expect(upload.mock.calls[1][0]).toContain(draft.id + '.pdf')
    const dates = new Intl.DateTimeFormat('en-AU', { timeZone })
    expect(text.mock.calls.map(([line]) => line)).toEqual(expect.arrayContaining([
      'Date: ' + dates.format(new Date(sent.sentAt)), 'Due: ' + dates.format(new Date(sent.dueAt)),
    ]))
  })

  it('uses the whole local due day and filters an outstanding balance before pagination, across invoice reads', async () => {
    const f = await fixture()
    const timeZone = 'Australia/Perth'
    await sql`update organisations set timezone=${timeZone} where id=${f.orgId}`
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${f.orgId}, ${f.owner}, 'Customer', '0400111222') returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address, status)
      values (${f.orgId}, ${f.owner}, ${customer.id}, 'Job', 'Test St', 'INVOICED') returning id`
    await sql`update invoices set customer_id=${customer.id}, job_id=${job.id}, paid_cents=4000,
      due_at=(now() at time zone ${timeZone})::date::timestamp at time zone ${timeZone} where id=${f.id}`
    const get = async (url: string) => {
      const result = await api.inject({ url, headers: f.auth })
      expect(result.statusCode, result.body).toBe(200)
      return result.json().data
    }
    const overdue = '/invoices?status=OVERDUE&limit=1'
    expect((await get(overdue)).invoices).toEqual([])
    expect((await get('/invoices?status=SENT')).invoices[0]).toMatchObject({ id: f.id, status: 'SENT', overdueDays: null })
    await sql`update invoices set due_at=due_at-interval '1 hour' where id=${f.id}`
    for (const [index, status] of ['DRAFT', 'VOID', 'PAID', 'SENT'].entries()) {
      await sql`insert into invoices (org_id, tradie_id, invoice_number, sequence_number, status, subtotal_cents,
          gst_cents, total_cents, paid_cents, due_at)
        values (${f.orgId}, ${f.owner}, ${'EX-' + index}, ${2 + index}, ${status}, 10000, 1000, 11000,
          ${status === 'PAID' || status === 'SENT' ? 11000 : 0}, now()-interval '3 days')`
    }
    const late = { id: f.id, status: 'OVERDUE', overdueDays: 1, timeZone, paidCents: 4000 }
    expect((await get(overdue)).invoices).toEqual([expect.objectContaining(late)])
    expect((await get('/invoices?status=SENT')).invoices).not.toContainEqual(expect.objectContaining({ id: f.id }))
    expect(await get('/invoices/' + f.id)).toMatchObject(late)
    expect((await get('/jobs/' + job.id)).invoice).toMatchObject(late)
    expect(await get('/customers/' + customer.id)).toMatchObject({ invoices: [late], outstandingCents: 7000 })
    expect((await f.read()).json().data).toMatchObject({ status: 'OVERDUE', timeZone })
    const retry = await api.inject({ method: 'PATCH', url: '/invoices/' + f.id + '/send', headers: f.auth })
    expect(retry.json().data).toMatchObject({ status: 'OVERDUE', alreadySent: true, overdueDays: 1, timeZone })
    await sql`update invoices set status='OVERDUE', due_at=now()+interval '1 day' where id=${f.id}`
    expect(await get('/invoices/' + f.id)).toMatchObject({ status: 'SENT', overdueDays: null })
    await sql`update invoices set status='OVERDUE', due_at=null where id=${f.id}`
    expect(await get('/invoices/' + f.id)).toMatchObject({ status: 'OVERDUE', overdueDays: null })
  })

  async function event(account: string, type: string, object: unknown) {
    const { WebhookInboxService } = await import('../../src/services/webhook-inbox.service')
    const { processStripeWebhook } = await import('../../src/services/stripe-webhook.service')
    const id = randomUUID()
    const key = await WebhookInboxService.ingest({ eventId: id, provider: 'stripe', payload: { account, type, id, data: { object } } })
    return processStripeWebhook(key)
  }

  it('does not expose credentials, a draft, a void, another organisation, another purpose or revoked links', async () => {
    const f = await fixture()
    const other = await fixture()
    expect((await f.issue(other.auth)).statusCode).toBe(404)
    const r = await f.read()
    expect(r.headers['cache-control']).toContain('no-store')
    expect(r.json().data).toMatchObject({ totalCents: 11000, canPay: true, status: 'SENT' })
    for (const privateValue of [f.owner, f.account, f.id, f.headers['x-customer-link']]) expect(r.body).not.toContain(privateValue)
    expect((await api.inject({ url: '/public/track/live', headers: f.headers })).statusCode).not.toBe(200)
    await sql`update invoices set status='VOID' where id=${f.id}`
    expect((await f.read()).statusCode).toBe(404)
    expect((await f.issue()).statusCode).toBe(409)
    await sql`update invoices set status='DRAFT' where id=${other.id}`
    expect((await other.issue()).statusCode).toBe(409)
    await sql`update invoices set status='SENT' where id=${other.id}`
    await sql`update customer_link_tokens set revoked_at=now() where invoice_id=${other.id}`
    expect((await other.read()).statusCode).toBe(404)
    expect((await other.checkout()).statusCode).toBe(404)
  })

  it('recovers an interrupted checkout, releases expiry and reconciles a paid session without a webhook', async () => {
    const f = await fixture()
    const open = { id: 'cs_' + randomUUID(), status: 'open', payment_status: 'unpaid', amount_total: 11000,
      currency: 'aud', mode: 'payment', url: 'https://checkout.stripe.com/c/pay/test', metadata: {} }
    const create = vi.spyOn(stripe.checkout.sessions, 'create').mockRejectedValueOnce(new Error('timeout'))
      .mockImplementation(async (params: any) => {
        open.metadata = params.metadata
        return open as any
      })
    const check = async () => (await api.inject({ method: 'POST', url: '/payments/reconcile',
      headers: f.auth, payload: { invoiceIds: [f.id] } })).json().data.results[0]
    expect((await f.checkout()).statusCode).toBe(502)
    expect((await f.checkout()).statusCode).toBe(200)
    expect(create.mock.calls[0][1]).toEqual(create.mock.calls[1][1])
    const retrieve = vi.spyOn(stripe.checkout.sessions, 'retrieve').mockResolvedValueOnce({ ...open, status: 'expired' } as any)
    expect((await check()).reconciled).toBe(false)
    open.id = 'cs_' + randomUUID()
    expect((await f.checkout()).statusCode).toBe(200)
    expect(create.mock.calls[2][1]).not.toEqual(create.mock.calls[0][1])
    const intent = { id: 'pi_' + randomUUID(), metadata: open.metadata, currency: 'aud', amount: 11000,
      amount_received: 11000, status: 'succeeded', transfer_data: null }
    retrieve.mockResolvedValue({ ...open, status: 'complete', payment_status: 'paid', payment_intent: intent } as any)
    expect((await check()).reconciled).toBe(true)
    expect((await f.read()).json().data.status).toBe('PAID')
    expect(await event(f.account, 'payment_intent.succeeded', intent)).toBe('processed')
    expect((await sql`select count(*)::int n from payment_ledger where invoice_id=${f.id}`)[0].n).toBe(1)
  })

  it('keeps cash blocked until the issuing business has confirmed checkout expiry with Stripe', async () => {
    const f = await fixture()
    const other = await fixture()
    const session = { id: 'cs_' + randomUUID(), status: 'open', payment_status: 'unpaid', amount_total: 11000,
      currency: 'aud', mode: 'payment', url: 'https://checkout.stripe.com/c/pay/test', metadata: {} }
    vi.spyOn(stripe.checkout.sessions, 'create').mockImplementation(async (params: any) => {
      session.metadata = params.metadata
      return session as any
    })
    vi.spyOn(stripe.checkout.sessions, 'retrieve').mockResolvedValue(session as any)
    const expire = vi.spyOn(stripe.checkout.sessions, 'expire').mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ ...session, status: 'expired' } as any)
    const request = (path: string, headers = f.auth) => api.inject({
      method: 'POST', url: '/payments/' + path, headers, payload: { invoiceId: f.id },
    })
    expect((await f.checkout()).statusCode).toBe(200)
    expect((await request('close-checkout', other.auth)).statusCode).toBe(404)
    expect(expire).not.toHaveBeenCalled()
    expect((await request('close-checkout')).statusCode).toBe(409)
    expect((await request('record-cash')).statusCode).toBe(409)
    expire.mockResolvedValue({ ...session, status: 'expired' } as any)
    expect((await request('close-checkout')).statusCode).toBe(200)
    expect(expire).toHaveBeenCalledWith(session.id, {}, { stripeAccount: f.account })
    expect((await request('record-cash')).statusCode).toBe(200)
    expect((await f.read()).json().data.status).toBe('PAID')
  })

  it('reserves one direct checkout and shows a receipt only after verified settlement, including replay', async () => {
    const f = await fixture()
    const session = { id: 'cs_' + randomUUID(), status: 'open', payment_status: 'unpaid', amount_total: 11000, currency: 'aud',
      mode: 'payment', url: 'https://checkout.stripe.com/c/pay/fixture', metadata: {} }
    const create = vi.spyOn(stripe.checkout.sessions, 'create').mockImplementation(async (arg: any, opts: any) => {
      expect(opts.stripeAccount).toBe(f.account)
      expect(opts.idempotencyKey).toContain(arg.metadata.payment_attempt_id)
      expect(arg.payment_intent_data).toEqual({ metadata: arg.metadata })
      expect(arg.line_items[0].price_data.unit_amount).toBe(11000)
      expect(JSON.stringify(arg)).not.toContain(f.headers['x-customer-link'])
      session.metadata = arg.metadata
      return session as any
    })
    vi.spyOn(stripe.checkout.sessions, 'retrieve').mockImplementation(async () => session as any)
    const results = await Promise.all([f.checkout(), f.checkout()])
    for (const r of results) expect(r.statusCode, r.body).toBe(200)
    expect(new Set(create.mock.calls.map(([, opts]: any) => opts.idempotencyKey)).size).toBe(1)
    expect((await f.read()).json().data.status).toBe('SENT')
    expect((await api.inject({ method: 'PATCH', url: '/invoices/' + f.id + '/void', headers: f.auth })).statusCode).toBe(409)
    const intent = { id: 'pi_' + randomUUID(), metadata: session.metadata, currency: 'aud', amount: 11000,
      amount_received: 11000, status: 'succeeded', transfer_data: null }
    const success = { ...session, payment_status: 'paid', status: 'complete', payment_intent: intent.id }
    vi.spyOn(stripe.paymentIntents, 'retrieve').mockResolvedValue(intent as any)
    expect(await event(f.account, 'checkout.session.completed', { ...success, payment_status: 'unpaid' })).toBe('processed')
    expect((await f.read()).json().data.status).toBe('SENT')
    expect(await event(f.account, 'checkout.session.async_payment_succeeded', success)).toBe('processed')
    expect(await event(f.account, 'payment_intent.succeeded', intent)).toBe('processed')
    expect((await f.read()).json().data).toMatchObject({ paidCents: 11000, status: 'PAID', canPay: false })
    expect((await f.checkout()).statusCode).toBe(409)
    const [counts] = await sql`select count(*)::int n from payment_ledger where invoice_id=${f.id}`
    expect(counts.n).toBe(1)
  })
})
