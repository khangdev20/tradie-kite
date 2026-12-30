import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  intentCreate: vi.fn(), intentRetrieve: vi.fn(), intentCancel: vi.fn(),
  tokenCreate: vi.fn(), subscriptionRetrieve: vi.fn(), notify: vi.fn(),
}))
vi.mock('../../src/config/stripe', async (importOriginal) => {
  const { stripe } = await importOriginal<typeof import('../../src/config/stripe')>()
  return { stripe: {
    webhooks: stripe.webhooks,
    paymentIntents: { create: mocks.intentCreate, retrieve: mocks.intentRetrieve, cancel: mocks.intentCancel },
    terminal: { connectionTokens: { create: mocks.tokenCreate } },
    subscriptions: { retrieve: mocks.subscriptionRetrieve },
  } }
})
vi.mock('../../src/services/pdf.service', () => ({ generateInvoicePdf: async () => ({ pdfUrl: 'https://example.test/invoice.pdf' }) }))
vi.mock('../../src/services/storage.service', () => ({ StorageService: { uploadSignature: async () => 'https://example.test/signature.png' } }))
vi.mock('../../src/services/mapbox.service', () => ({ MapboxService: { geocodeAddress: async () => ({ latitude: 0, longitude: 0 }) } }))
vi.mock('../../src/services/notification.service', () => ({ NotificationService: { notifyTradie: mocks.notify } }))

const fixtureUrl = process.env.C1_TEST_DATABASE_URL

describe.skipIf(!fixtureUrl)('phase 1 invoice and payment integration', () => {
  let api: FastifyInstance
  let sql: ReturnType<typeof postgres>
  let env: typeof import('../../src/config/env').env
  let stripe: typeof import('../../src/config/stripe').stripe
  let processStripeWebhook: typeof import('../../src/services/stripe-webhook.service').processStripeWebhook

  beforeAll(async () => {
    const url = new URL(fixtureUrl!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'c1_test' || process.env.DATABASE_URL !== fixtureUrl) {
      throw new Error('Use the disposable loopback database with role c1_test.')
    }
    sql = postgres(fixtureUrl!, { max: 4 })
    ;({ env } = await import('../../src/config/env'))
    ;({ stripe } = await import('../../src/config/stripe'))
    ;({ processStripeWebhook } = await import('../../src/services/stripe-webhook.service'))
    const { buildApp } = await import('../../src/app')
    api = await buildApp()
  })

  afterAll(async () => {
    await api?.close()
    await sql?.end()
  })

  async function actor() {
    const result = await api.inject({
      method: 'POST', url: '/auth/email/register', remoteAddress: '127.0.0.2',
      payload: {
        email: `phase1-${randomUUID()}@example.test`,
        password: 'LocalPhaseOneFixture!',
        first_name: 'Payment', last_name: 'Fixture', trade_type: 'OTHER',
      },
    })
    expect(result.statusCode).toBe(201)
    const { tradie_id: accountId, access_token: token } = result.json().data
    await sql`update tradies set is_onboarded = true where id = ${accountId}`
    const [profile] = await sql`select id, org_id from profiles where account_id = ${accountId}`
    // Phase 1 fixtures assume AU GST invoices; stamp registration at the org (ADR-0044).
    await sql`update organisations set gst_registered = true, abn = '51824753556' where id = ${profile.org_id}`
    return {
      id: accountId as string, orgId: profile.org_id as string, profileId: profile.id as string,
      auth: { authorization: `Bearer ${token}` },
    }
  }

  async function work(account: Awaited<ReturnType<typeof actor>>) {
    const [customer] = await sql`insert into customers (org_id, tradie_id, name, phone)
      values (${account.orgId}, ${account.id}, 'Test Contact', '0400111222') returning id`
    const [job] = await sql`insert into jobs (org_id, tradie_id, customer_id, title, address)
      values (${account.orgId}, ${account.id}, ${customer.id}, 'Test job', '1 Test St') returning id`
    return { jobId: job.id as string, customerId: customer.id as string }
  }

  function postInvoice(auth: Record<string, string>, workRefs: { jobId: string; customerId: string }, key?: string, price = 1000) {
    return api.inject({
      method: 'POST', url: '/invoices', headers: key ? { ...auth, 'idempotency-key': key } : auth,
      payload: { ...workRefs, items: [{ description: 'Work', quantity: 1, unitPriceCents: price }] },
    })
  }

  async function invoiceFixture(price?: number) {
    const account = await actor()
    const job = await work(account)
    const response = await postInvoice(account.auth, job, randomUUID(), price)
    expect(response.statusCode).toBe(201)
    return { ...account, ...job, invoiceId: response.json().data.id as string }
  }

  async function stripeFixture() {
    const fixture = await invoiceFixture()
    const stripeAccount = `acct_${randomUUID()}`
    const intentId = `pi_${randomUUID()}`
    const [provider] = await sql`insert into payment_provider_accounts
      (org_id, provider, external_account_id, status, capabilities, is_default)
      values (${fixture.orgId}, 'stripe', ${stripeAccount}, 'active', array['card_payments'], true) returning id`
    const [attempt] = await sql`insert into payment_attempts
      (org_id, invoice_id, provider_account_id, provider, external_id, amount_cents, method, status, request_id)
      values (${fixture.orgId}, ${fixture.invoiceId}, ${provider.id}, 'stripe', ${intentId},
        1100, 'card_present', 'processing', 'fixture') returning id`
    const intent = {
      id: intentId, status: 'succeeded', amount: 1100, amount_received: 1100, currency: 'aud',
      amount_capturable: 0, capture_method: 'automatic', payment_method_types: ['card_present'],
      metadata: { invoice_id: fixture.invoiceId, payment_attempt_id: attempt.id }, transfer_data: null,
    }
    return { ...fixture, stripeAccount, intent, attemptId: attempt.id as string }
  }

  async function terminalFixture() {
    const fixture = await stripeFixture()
    const { auth, invoiceId, intent } = fixture
    // Exercise Terminal as a separate device without exhausting the suite's shared per-IP limit.
    const remoteAddress = '127.0.0.3'
    const unread = { ...intent, status: 'requires_payment_method', amount_received: 0 }
    return {
      ...fixture, unread, canceled: { ...unread, status: 'canceled' },
      cancel: (headers = auth) => api.inject({ method: 'POST', url: '/payments/tap-to-pay/cancel', headers, remoteAddress,
        payload: { invoiceId, paymentIntentId: intent.id } }),
      cash: () => api.inject({ method: 'POST', url: '/payments/record-cash', headers: auth, remoteAddress, payload: { invoiceId } }),
      check: async () => (await api.inject({ method: 'POST', url: '/payments/reconcile', headers: auth, remoteAddress,
        payload: { invoiceIds: [invoiceId] } })).json().data.results[0],
    }
  }

  function deliver(event: object, path = '/webhooks/stripe', signed = true) {
    const raw = JSON.stringify(event)
    const signature = stripe.webhooks.generateTestHeaderString({ payload: raw, secret: env.STRIPE_WEBHOOK_SECRET })
    return api.inject({
      method: 'POST', url: path, payload: raw,
      headers: { 'content-type': 'application/json', 'stripe-signature': signed ? signature : 'invalid-signature' },
    })
  }

  async function postingState(invoice: string) {
    const [row] = await sql`select status, paid_cents, stripe_payment_intent_id,
      (select count(*)::int from payment_ledger where invoice_id = ${invoice}) as ledger,
      (select count(*)::int from payment_events where invoice_id = ${invoice}) as audit
      from invoices where id = ${invoice}`
    return row
  }

  async function sync(account: Awaited<ReturnType<typeof actor>>, queue: object[]) {
    const response = await api.inject({
      method: 'POST', url: '/sync', headers: account.auth, remoteAddress: '127.0.0.4',
      payload: { orgId: account.orgId, profileId: account.profileId, queue },
    })
    expect(response.statusCode).toBe(200)
    return response.json().data.results
  }

  function completionQueue(jobId: string) {
    const invoiceId = 'local-invoice-' + randomUUID()
    return [
      { action: 'UPDATE_STATUS', payload: { jobId, status: 'COMPLETED', expectedVersion: 2 } },
      { action: 'CREATE_INVOICE', payload: {
        jobId, invoiceId, items: [{ description: 'Repair', quantity: 1, unitPriceCents: 10000 }],
      } },
      { action: 'RECORD_CASH_PAYMENT', payload: { invoiceId } },
    ].map(item => ({ ...item, idempotencyKey: randomUUID() }))
  }

  it('counts offline cash in the Sydney financial year and quarter of receipt, even after a retry', async () => {
    const f = await invoiceFixture(10000)
    const { buildAppTaxReport } = await import('../../src/services/tax-report.service')
    const org = { orgId: f.orgId, ownerId: f.id, timezone: 'Australia/Sydney', name: 'Fixture', isActive: true }
    const timestamp = '2026-06-30T13:59:00.000Z'
    const received = new Date(timestamp)
    const recorded = new Date('2026-06-30T14:01:00.000Z')
    const payment = { action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: f.invoiceId, timestamp, expectedAmountCents: 11000 } }
    vi.useFakeTimers({ toFake: ['Date'], now: recorded })
    try {
      expect(await sync(f, [payment])).toMatchObject([{ status: 'SUCCESS' }])
      // Even an unrecognisable time on replay must not reopen the settled invoice.
      expect(await sync(f, [{ ...payment, payload: { ...payment.payload, timestamp: 'invalid' } }]))
        .toMatchObject([{ status: 'SUCCESS' }])
      const [invoice] = await sql`select paid_at, locked_at from invoices where id = ${f.invoiceId}`
      expect(invoice).toMatchObject({ paid_at: received, locked_at: recorded })
      expect(await postingState(f.invoiceId)).toMatchObject({ ledger: 1, audit: 1, paid_cents: 11000 })
      expect(await buildAppTaxReport(org, 'year', received)).toMatchObject({
        totals: { incomeCents: 11000, gstCollectedCents: 1000 }, bas: { salesInclGstCents: 11000 },
      })
      expect(await buildAppTaxReport(org, 'year', recorded)).toMatchObject({
        totals: { incomeCents: 0, gstCollectedCents: 0 }, bas: { salesInclGstCents: 0 },
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('holds suspect cash times per item and accepts an explicitly reviewed older receipt across DST', async () => {
    const f = await invoiceFixture()
    const timestamp = '2025-10-05T01:59:00+10:00'
    const item = {
      action: 'PAY_INVOICE', idempotencyKey: randomUUID(),
      payload: { invoiceId: f.invoiceId, paymentMethod: 'CASH', timestamp },
    }
    const confirmed = (time: unknown) => ({ ...item, payload: { ...item.payload, timestamp: time, timestampConfirmed: true } })
    const rows = await sync(f, [item, confirmed(null), confirmed('invalid'), confirmed('2026-02-30T12:00:00Z'),
      confirmed(new Date(Date.now() + 86_400_000).toISOString())])
    expect(rows).toEqual(Array(5).fill(expect.objectContaining({ status: 'FAILED', error: 'CASH_TIME_REVIEW' })))
    expect(await postingState(f.invoiceId)).toMatchObject({ ledger: 0, audit: 0 })
    expect(await sync(f, [confirmed(timestamp), item])).toMatchObject([{ status: 'SUCCESS' }, { status: 'SKIPPED' }])
    const [invoice] = await sql`select paid_at from invoices where id = ${f.invoiceId}`
    expect(invoice.paid_at).toEqual(new Date('2025-10-04T15:59:00Z'))
    expect(await postingState(f.invoiceId)).toMatchObject({ ledger: 1, audit: 1 })
  })

  it('keeps a cancelled job out of invoicing and cash sync without blocking other jobs', async () => {
    const account = await actor()
    const cancelled = await work(account)
    const other = await work(account)
    const jobId = cancelled.jobId
    await sql`update jobs set status = 'CANCELLED', version = 3 where id = ${jobId}`
    const queue = [
      ...completionQueue(jobId),
      { action: 'UPDATE_NOTES', payload: { jobId: other.jobId, baseNotes: '', notes: 'Other job' } },
    ]
    const rows = await sync(account, queue)
    expect(rows[0]).toMatchObject({ status: 'FAILED', error: 'INVALID_JOB_TRANSITION' })
    expect(rows[1]).toMatchObject({ status: 'SKIPPED', error: 'Waiting for earlier change' })
    expect(rows[2]).toMatchObject({ status: 'SKIPPED', error: 'Waiting for earlier change' })
    expect(rows[3].status).toBe('SUCCESS')
    expect((await postInvoice(account.auth, cancelled, randomUUID())).statusCode).toBe(409)
    expect((await sync(account, queue.slice(1, 2)))[0].status).toBe('FAILED')
    expect(await sql`select id from invoices where job_id = ${jobId}`).toHaveLength(0)
    expect(await sql`select id from payment_ledger where org_id = ${account.orgId}`).toHaveLength(0)
  })

  it('waits even if completion fails during the initial sync receipt lookup', async () => {
    const { redis } = await import('../../src/utils/redis')
    const account = await actor()
    const { jobId } = await work(account)
    await sql`update jobs set status = 'IN_PROGRESS', version = 2 where id = ${jobId}`
    const queue = completionQueue(jobId)
    const get = redis.get.bind(redis)
    const lookup = vi.spyOn(redis, 'get').mockImplementation(async key => {
      if (String(key).endsWith(queue[0].idempotencyKey)) throw new Error('Lookup unavailable')
      return get(key)
    })
    try {
      expect(await sync(account, queue)).toMatchObject([
        { status: 'FAILED' }, { status: 'SKIPPED' }, { status: 'SKIPPED' },
      ])
      expect(await sql`select id from invoices where job_id = ${jobId}`).toHaveLength(0)
    } finally {
      lookup.mockRestore()
    }
    expect((await sync(account, queue)).map((row: { status: string }) => row.status)).toEqual(['SUCCESS', 'SUCCESS', 'SUCCESS'])
    await sync(account, queue)
    expect(await sql`select id from payment_ledger where org_id = ${account.orgId}`).toHaveLength(1)
  })

  it('does not post manual money to an existing draft after its job is cancelled', async () => {
    const f = await invoiceFixture()
    await sql`update jobs set status = 'CANCELLED' where id = ${f.jobId}`
    const [result] = await sync(f, [{ action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: f.invoiceId } }])
    expect(result).toMatchObject({ status: 'FAILED', error: 'INVOICE_NOT_PAYABLE' })
    expect(await postingState(f.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
  })

  it('waits for a failed signature, then signs and settles once on replay', async () => {
    const { StorageService } = await import('../../src/services/storage.service')
    const { AppError } = await import('../../src/utils/errors')
    const f = await invoiceFixture()
    const other = await work(f)
    const otherId = (await postInvoice(f.auth, other, randomUUID())).json().data.id
    const queue = [
      { action: 'SAVE_SIGNATURE', payload: { invoiceId: f.invoiceId, signatureData: 'a'.repeat(220) } },
      { action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: f.invoiceId } },
      { action: 'RECORD_CASH_PAYMENT', payload: { invoiceId: otherId } },
    ].map(item => ({ ...item, idempotencyKey: randomUUID() }))
    const upload = vi.spyOn(StorageService, 'uploadSignature')
      .mockRejectedValueOnce(new AppError('Unavailable', 503, 'STORAGE_UNAVAILABLE'))
    try {
      const first = await sync(f, queue)
      expect(first[0]).toMatchObject({ status: 'FAILED', error: 'STORAGE_UNAVAILABLE' })
      expect(first[1]).toMatchObject({ status: 'SKIPPED', error: 'Waiting for earlier change' })
      expect(first[2].status).toBe('SUCCESS')
      expect(await postingState(f.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
      expect(await postingState(otherId)).toMatchObject({ status: 'PAID', ledger: 1 })
      expect(await sync(f, queue.slice(0, 2))).toMatchObject([{ status: 'SUCCESS' }, { status: 'SUCCESS' }])
      await sync(f, queue)
      expect(upload).toHaveBeenCalledTimes(2)
      expect(await postingState(f.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1 })
      expect(await sql`select id from invoices where id = ${f.invoiceId} and signed_at is not null`).toHaveLength(1)
    } finally {
      upload.mockRestore()
    }
  })

  it('defaults to active profiles and rejects cross-org invoice relationships at API and DB boundaries', async () => {
    expect(env.AUTH_REQUIRE_PROFILE).toBe('1')
    const owner = await actor()
    const foreign = await work(await actor())
    const own = await work(owner)
    const foreignJob = await postInvoice(owner.auth, { ...own, jobId: foreign.jobId }, randomUUID())
    const foreignCustomer = await postInvoice(owner.auth, { ...own, customerId: foreign.customerId }, randomUUID())
    expect(foreignJob.statusCode).toBe(404)
    expect(foreignJob.json().error.code).toBe('JOB_NOT_FOUND')
    expect(foreignCustomer.statusCode).toBe(404)
    expect(foreignCustomer.json().error.code).toBe('CUSTOMER_NOT_FOUND')

    await expect(sql`update jobs set customer_id = ${foreign.customerId} where id = ${own.jobId}`)
      .rejects.toMatchObject({ constraint_name: 'jobs_org_customer_fk' })
    await expect(sql`insert into invoices (org_id, tradie_id, job_id, customer_id, invoice_number, sequence_number,
      subtotal_cents, gst_cents, total_cents) values
      (${owner.orgId}, ${owner.id}, ${foreign.jobId}, ${own.customerId}, 'TEST', 99, 100, 10, 110)`)
      .rejects.toMatchObject({ constraint_name: 'invoices_org_job_fk' })
  })

  it('requires an invoice key, replays the 201 under simultaneous retries, and rejects a changed request', async () => {
    const owner = await actor()
    const own = await work(owner)
    const key = randomUUID()
    expect((await postInvoice(owner.auth, own)).statusCode).toBe(422)
    const [first, second] = await Promise.all([postInvoice(owner.auth, own, key), postInvoice(owner.auth, own, key)])
    expect(first.statusCode).toBe(201)
    expect(second.statusCode).toBe(201)
    expect(first.json()).toEqual(second.json())
    expect((await postInvoice(owner.auth, own, key, 1500)).statusCode).toBe(409)
    const [stored] = await sql`select count(*)::int as count from invoices where job_id = ${own.jobId}`
    expect(stored.count).toBe(1)
  })

  it('validates the issuer and job customer, then locks the actual GST at issue', async () => {
    const owner = await actor()
    const own = await work(owner)
    const other = await work(owner)
    const issue = (expectedGstRegistered: boolean) => api.inject({
      method: 'POST', url: '/invoices', headers: { ...owner.auth, 'idempotency-key': randomUUID() },
      payload: { ...own, expectedGstRegistered, items: [{ description: 'Work', quantity: 1, unitPriceCents: 9500 }] },
    })
    const settings = () => api.inject({ method: 'GET', url: '/invoices/settings', headers: owner.auth })
    await sql`update organisations set gst_registered = false, abn = null where id = ${owner.orgId}`
    expect((await settings()).json().data).toEqual({ hasAbn: false, gstRegistered: false })
    expect((await issue(false)).json().error.code).toBe('INVOICE_ABN_REQUIRED')
    await sql`update organisations set abn = '51824753556', name = 'Original issuer' where id = ${owner.orgId}`
    expect((await settings()).json().data).toEqual({ hasAbn: true, gstRegistered: false })
    expect((await issue(true)).json().error.code).toBe('INVOICE_GST_CHANGED')
    const wrong = await postInvoice(owner.auth, { ...own, customerId: other.customerId }, randomUUID())
    expect(wrong.json().error.code).toBe('INVOICE_CUSTOMER_MISMATCH')
    const draft = await issue(false)
    expect(draft.statusCode, draft.body).toBe(201)
    await sql`update organisations set gst_registered = true, name = 'Changed issuer' where id = ${owner.orgId}`
    const read = await api.inject({ method: 'GET', url: `/invoices/${draft.json().data.id}`, headers: owner.auth })
    expect(read.json().data).toMatchObject({ gstCents: 0, totalCents: 9500, gstRegisteredAtIssue: false,
      abnAtIssue: '51824753556', issuerNameAtIssue: 'Original issuer', invoiceNumber: 'INV-0001' })
  })

  it('preserves the void invoice, accepts one replacement and links its payment to the job and customer', async () => {
    const fixture = await invoiceFixture()
    const { auth, invoiceId, jobId, customerId } = fixture
    await sql`update jobs set status = 'COMPLETED' where id = ${jobId}`
    const patch = (id: string, action: string) => api.inject({ method: 'PATCH', url: `/invoices/${id}/${action}`, headers: auth })
    const get = async (url: string) => (await api.inject({ method: 'GET', url, headers: auth })).json().data
    const job = () => get(`/jobs/${jobId}`)
    const customer = () => get(`/customers/${customerId}`)
    expect(await job()).toMatchObject({ status: 'COMPLETED', invoice: { id: invoiceId, status: 'DRAFT' } })
    expect((await patch(invoiceId, 'send')).json().data).toMatchObject({ status: 'SENT' })
    expect(await job()).toMatchObject({ status: 'INVOICED', invoice: { id: invoiceId, status: 'SENT' } })
    expect(await customer()).toMatchObject({ totalSpentCents: 0, outstandingCents: 1100 })
    expect((await patch(invoiceId, 'void')).statusCode).toBe(200)
    expect(await job()).toMatchObject({ status: 'COMPLETED', invoice: null })
    expect(await customer()).toMatchObject({ totalSpentCents: 0, outstandingCents: 0 })
    const attempts = await Promise.all([1, 2].map(() => postInvoice(auth, { jobId, customerId }, randomUUID())))
    expect(attempts.map(r => r.statusCode).sort()).toEqual([201, 409])
    const replacement = attempts.find(r => r.statusCode === 201)!.json().data
    expect(replacement.invoiceNumber).toBe('INV-0002')
    expect((await api.inject({ method: 'POST', url: '/payments/record-cash', headers: auth,
      payload: { invoiceId: replacement.id } })).statusCode).toBe(200)
    expect((await patch(replacement.id, 'void')).statusCode).toBe(409)
    expect((await patch(invoiceId, 'void')).json().data.alreadyVoid).toBe(true)
    expect(await job()).toMatchObject({ status: 'INVOICED', invoice: { id: replacement.id, status: 'PAID' } })
    expect(await customer()).toMatchObject({ totalSpentCents: 1100, outstandingCents: 0 })
    expect((await get('/customers')).customers[0]).toMatchObject({ totalSpentCents: 1100, outstandingCents: 0 })
    expect(await sql`select status from invoices where job_id = ${jobId} order by sequence_number`)
      .toEqual([{ status: 'VOID' }, { status: 'PAID' }])
  })

  it('prevents a void during card processing and serialises a racing manual settlement', async () => {
    const pending = await stripeFixture()
    const cancel = (fixture: Awaited<ReturnType<typeof invoiceFixture>>) => api.inject({
      method: 'PATCH', url: `/invoices/${fixture.invoiceId}/void`, headers: fixture.auth,
    })
    expect((await cancel(pending)).json().error.code).toBe('PAYMENT_IN_PROGRESS')
    const fixture = await invoiceFixture()
    const [voided, paid] = await Promise.all([cancel(fixture), api.inject({
      method: 'POST', url: '/payments/record-cash', headers: fixture.auth, payload: { invoiceId: fixture.invoiceId },
    })])
    expect([voided.statusCode, paid.statusCode].sort()).toEqual([200, 409])
    expect(await postingState(fixture.invoiceId)).toMatchObject(voided.statusCode === 200
      ? { status: 'VOID', ledger: 0, paid_cents: 0 } : { status: 'PAID', ledger: 1, paid_cents: 1100 })
  })

  it('computes customer totals from every invoice even when history only includes the newest 50', async () => {
    const owner = await actor()
    const { customerId } = await work(owner)
    await sql`insert into invoices (org_id, tradie_id, customer_id, invoice_number, sequence_number,
      subtotal_cents, gst_cents, total_cents, paid_cents, status, created_at)
      select ${owner.orgId}, ${owner.id}, ${customerId}, 'TEST-' || n, n, 1000, 100, 1100,
        case when n = 1 then 100 else 0 end, 'SENT', now() + n * interval '1 minute' from generate_series(1, 51) n`
    const headers = owner.auth
    const url = `/customers/${customerId}`
    const detail = await api.inject({ method: 'GET', url, headers })
    const totals = { outstandingCents: 56000, totalSpentCents: 100 }
    expect(detail.json().data.invoices).toHaveLength(50)
    expect(detail.json().data).toMatchObject(totals)
    const list = await api.inject({ method: 'GET', url: '/customers', headers })
    expect(list.json().data.customers[0]).toMatchObject(totals)
    const edited = await api.inject({ method: 'PATCH', url, headers, payload: { name: 'Test edited' } })
    expect(edited.json().data).toMatchObject(totals)
  })

  it('shows the same partial balance across mobile reads and records only the confirmed remainder once', async () => {
    const f = await invoiceFixture(10000)
    const { invoiceId, auth: headers } = f
    const remoteAddress = '127.0.0.5'
    await sql`update jobs set status = 'INVOICED' where id = ${f.jobId}`
    await sql`update invoices set status = 'SENT', paid_cents = 3000 where id = ${invoiceId}`
    const read = async (url: string) => {
      const result = await api.inject({ method: 'GET', url, headers, remoteAddress })
      expect(result.statusCode).toBe(200)
      return result.json().data
    }
    const original = { id: invoiceId, totalCents: 11000, gstCents: 1000, paidCents: 3000 }
    expect((await read('/invoices')).invoices).toMatchObject([original])
    expect(await read('/invoices/' + invoiceId)).toMatchObject(original)
    expect((await read('/jobs/' + f.jobId)).invoice).toMatchObject(original)
    expect(await read('/customers/' + f.customerId)).toMatchObject({ invoices: [original], outstandingCents: 8000 })
    expect((await read('/tradies/dashboard')).outstanding_cents).toBe(8000)
    expect((await read('/earnings/stats')).pendingPayout).toBe(8000)

    const cash = (expectedAmountCents?: number) => api.inject({
      method: 'POST', url: '/payments/record-cash', headers, remoteAddress, payload: { invoiceId, expectedAmountCents },
    })
    expect((await cash()).statusCode).toBe(409)
    expect((await cash(8000.5)).statusCode).toBe(422)
    expect((await cash(11000)).json().error.code).toBe('INVOICE_BALANCE_CHANGED')
    expect(await postingState(invoiceId)).toMatchObject({ status: 'SENT', ledger: 0, paid_cents: 3000 })
    expect((await cash(8000)).statusCode).toBe(200)
    expect((await cash(8000)).statusCode).toBe(200)
    expect(await sql`select amount_cents from payment_ledger where invoice_id = ${invoiceId}`).toEqual([{ amount_cents: 8000 }])
    expect(await read('/invoices/' + invoiceId)).toMatchObject({ ...original, paidCents: 11000, status: 'PAID' })
    expect((await read('/tradies/dashboard')).outstanding_cents).toBe(0)
  })

  it('keeps a changed balance out of bank transfer and cash sync until it is reviewed', async () => {
    const f = await invoiceFixture(10000)
    const { invoiceId } = f
    await sql`update invoices set status = 'OVERDUE', paid_cents = 3000 where id = ${invoiceId}`
    const stale = { invoiceId, expectedAmountCents: 11000 }
    const bank = await api.inject({
      method: 'PATCH', url: '/invoices/' + invoiceId + '/paid', headers: f.auth, remoteAddress: '127.0.0.5',
      payload: { paymentMethod: 'BANK_TRANSFER', expectedAmountCents: stale.expectedAmountCents },
    })
    expect(bank.statusCode).toBe(409)
    expect(bank.json().error.code).toBe('INVOICE_BALANCE_CHANGED')
    const queue = [{ action: 'RECORD_CASH_PAYMENT', idempotencyKey: randomUUID(), payload: stale }]
    for (let retry = 0; retry < 2; retry++) {
      expect(await sync(f, queue)).toMatchObject([{ status: 'FAILED', error: 'INVOICE_BALANCE_CHANGED' }])
    }
    expect(await postingState(invoiceId)).toMatchObject({ status: 'OVERDUE', ledger: 0, paid_cents: 3000 })
    const reviewed = [{ action: 'RECORD_CASH_PAYMENT', idempotencyKey: randomUUID(), payload: { invoiceId, expectedAmountCents: 8000 } }]
    expect(await sync(f, reviewed)).toMatchObject([{ status: 'SUCCESS' }])
    await sync(f, reviewed)
    expect(await sql`select amount_cents from payment_ledger where invoice_id = ${invoiceId}`).toEqual([{ amount_cents: 8000 }])
  })

  it('rejects card and missing methods on the manual routes and posts cash exactly once', async () => {
    const fixture = await invoiceFixture()
    for (const method of [undefined, 'CARD', 'STRIPE', 'STRIPE_TAP_TO_PAY', 'STRIPE_CARD']) {
      const payload = { invoiceId: fixture.invoiceId, paymentMethod: method }
      const online = await api.inject({ method: 'PATCH', url: `/invoices/${fixture.invoiceId}/paid`, headers: fixture.auth, payload })
      expect(online.statusCode).toBe(422)
      const offline = await api.inject({
        method: 'POST', url: '/sync', headers: fixture.auth,
        payload: { orgId: fixture.orgId, profileId: fixture.profileId, queue: [{ action: 'PAY_INVOICE', payload }] },
      })
      expect(offline.statusCode).toBe(422)
    }
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
    const requests = await Promise.all([1, 2].map(() => api.inject({
      method: 'POST', url: '/payments/record-cash', headers: fixture.auth, payload: { invoiceId: fixture.invoiceId },
    })))
    expect(requests.map(response => response.statusCode)).toEqual([200, 200])
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1, paid_cents: 1100 })
  })

  it('posts manual bank transfer with its own ledger kind', async () => {
    const fixture = await invoiceFixture()
    const response = await api.inject({
      method: 'PATCH', url: `/invoices/${fixture.invoiceId}/paid`, headers: fixture.auth, payload: { paymentMethod: 'BANK_TRANSFER' },
    })
    expect(response.statusCode).toBe(200)
    const [entry] = await sql`select kind, provider, recorded_by_profile_id from payment_ledger where invoice_id = ${fixture.invoiceId}`
    expect(entry).toMatchObject({ kind: 'bank_transfer', provider: 'manual', recorded_by_profile_id: fixture.profileId })
  })

  it('saves offline invoice and signature under the queued profile without marking the invoice paid', async () => {
    const account = await actor()
    const own = await work(account)
    const payload = {
      orgId: account.orgId,
      profileId: account.profileId,
      queue: [
        { action: 'CREATE_INVOICE', idempotencyKey: randomUUID(),
          payload: { ...own, invoiceId: own.jobId, items: [{ description: 'Work', quantity: 1, unitPriceCents: 1000 }] } },
        { action: 'SAVE_SIGNATURE', idempotencyKey: randomUUID(),
          payload: { invoiceId: own.jobId, signatureData: 'a'.repeat(220) } },
      ],
    }
    const rejected = await api.inject({
      method: 'POST', url: '/sync', headers: account.auth, payload: { ...payload, profileId: randomUUID() },
    })
    expect(rejected.statusCode).toBe(409)
    const accepted = await api.inject({ method: 'POST', url: '/sync', headers: account.auth, payload })
    expect(accepted.statusCode).toBe(200)
    expect(accepted.json().data.results.map((item: { status: string }) => item.status)).toEqual(['SUCCESS', 'SUCCESS'])
    expect(await postingState(own.jobId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
    const [invoice] = await sql`select signed_at, signature_url from invoices where id = ${own.jobId}`
    expect(invoice.signed_at).toBeTruthy()
    expect(invoice.signature_url).toBe('https://example.test/signature.png')
  })

  it('keeps enquiry customer matches isolated when two organisations share an owner', async () => {
    const primary = await actor()
    const own = await work(primary)
    const [other] = await sql`insert into organisations (owner_id, name, kind)
      values (${primary.id}, 'Other Organisation', 'business') returning id`
    const { JobFromEnquiryService } = await import('../../src/services/job-from-enquiry.service')
    const result = await JobFromEnquiryService.create({
      orgId: other.id, ownerId: primary.id, name: 'Other Organisation', timezone: 'Australia/Brisbane', isActive: true,
    }, {
      enquiryId: randomUUID(), customerPhone: '0400111222', customerName: 'Different customer', message: 'Repair the pipe',
    })
    expect(result.customerId).not.toBe(own.customerId)
    const [customer] = await sql`select org_id from customers where id = ${result.customerId}`
    expect(customer.org_id).toBe(other.id)
  })

  it('recovers a reserved intent after a lost Stripe response and scopes Terminal tokens to the org', async () => {
    const org = await invoiceFixture()
    const stripeAccount = `acct_${randomUUID()}`
    await sql`insert into payment_provider_accounts (org_id, provider, external_account_id, status, capabilities, is_default)
      values (${org.orgId}, 'stripe', ${stripeAccount}, 'active', array['card_payments'], true)`
    await sql`insert into tradie_subscriptions (tradie_id, plan_code, status, current_period_end)
      values (${org.id}, 'SOLO', 'ACTIVE', now() + interval '1 month')`
    await sql`insert into entitlement_overrides (tradie_id, entitlements, reason)
      values (${org.id}, '{"tapToPayEnabled": true}'::jsonb, 'fixture')`
    mocks.tokenCreate.mockResolvedValueOnce({ secret: 'pst_test_fixture' })
    const terminal = await api.inject({ method: 'POST', url: '/payments/connection-token', headers: org.auth })
    expect(terminal.statusCode).toBe(200)
    expect(mocks.tokenCreate).toHaveBeenCalledWith({}, { stripeAccount })

    const pendingIntent = (metadata: Record<string, string>) => ({
      id: `pi_${org.invoiceId}`, status: 'requires_payment_method', amount: 1100, currency: 'aud',
      amount_capturable: 0, amount_received: 0, capture_method: 'automatic', payment_method_types: ['card_present'],
      metadata, transfer_data: null, client_secret: 'test_fixture_secret',
    })
    mocks.intentCreate.mockRejectedValueOnce(new Error('Lost Stripe response'))
      .mockImplementationOnce((params: { metadata: Record<string, string> }) => pendingIntent(params.metadata))
    const start = (expectedAmountCents?: number) => api.inject({ method: 'POST', url: '/payments/tap-to-pay', headers: org.auth,
      payload: { invoiceId: org.invoiceId, expectedAmountCents } })
    expect((await start(1000)).json().error.code).toBe('INVOICE_BALANCE_CHANGED')
    expect(mocks.intentCreate).not.toHaveBeenCalled()
    expect(await sql`select id from payment_attempts where invoice_id = ${org.invoiceId}`).toHaveLength(0)
    expect((await start()).statusCode).toBe(500)
    const check = await api.inject({ method: 'POST', url: '/payments/reconcile', headers: org.auth,
      payload: { invoiceIds: [org.invoiceId] } })
    expect(check.json().data.results[0]).toMatchObject({ tapToPay: 'resumable', reconciled: false })
    expect(mocks.intentCreate).toHaveBeenCalledTimes(1)
    const retry = await start()
    expect(retry.statusCode).toBe(200)
    const [first, second] = mocks.intentCreate.mock.calls.slice(-2)
    expect(second).toEqual(first)
    expect(second[1]).toMatchObject({ stripeAccount, idempotencyKey: expect.stringMatching(/^invoice-payment:/) })
    const rows = await sql`select id, external_id from payment_attempts where invoice_id = ${org.invoiceId}`
    expect(rows).toHaveLength(1)
    mocks.intentRetrieve.mockResolvedValueOnce(pendingIntent({ invoice_id: org.invoiceId, payment_attempt_id: rows[0].id }))
    expect((await start()).json()).toEqual(retry.json())
    expect(mocks.intentRetrieve).toHaveBeenCalledWith(rows[0].external_id, {}, { stripeAccount })
    mocks.intentRetrieve.mockResolvedValueOnce({ ...pendingIntent(first[0].metadata), status: 'requires_capture' })
    expect((await start()).statusCode).toBe(409)
  })

  it('unlocks cash only after Stripe cancels on the originating account, including duplicate requests', async () => {
    const f = await terminalFixture()
    await sql`update payment_provider_accounts set is_default = false where org_id = ${f.orgId}`
    expect((await f.cash()).statusCode).toBe(409)
    mocks.intentRetrieve.mockResolvedValueOnce(f.unread)
    expect(await f.check()).toMatchObject({ tapToPay: 'resumable', reconciled: false })
    expect(mocks.intentCancel).not.toHaveBeenCalled()
    mocks.intentRetrieve.mockResolvedValueOnce(f.unread)
    mocks.intentCancel.mockResolvedValueOnce(f.canceled)
    expect((await f.cancel()).json().data.state).toBe('canceled')
    expect(mocks.intentCancel).toHaveBeenCalledWith(f.intent.id, { cancellation_reason: 'abandoned' },
      { stripeAccount: f.stripeAccount, idempotencyKey: `tap-cancel:${f.attemptId}` })
    expect((await f.cancel()).json().data.state).toBe('canceled')
    expect(mocks.intentCancel).toHaveBeenCalledTimes(1)
    expect(await postingState(f.invoiceId)).toMatchObject({ ledger: 0, paid_cents: 0 })
    expect((await f.cash()).statusCode).toBe(200)
    expect(await postingState(f.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1 })
  })

  it('never cancels a different organisation, a Checkout, an authorization, or a mismatched intent', async () => {
    const f = await terminalFixture()
    const calls = mocks.intentCancel.mock.calls.length
    const retrieves = mocks.intentRetrieve.mock.calls.length
    expect((await f.cancel((await actor()).auth)).statusCode).toBe(422)
    await sql`update payment_attempts set method = 'card', checkout_session_id = ${'cs_' + randomUUID()} where id = ${f.attemptId}`
    expect((await f.cancel()).statusCode).toBe(422)
    expect(mocks.intentRetrieve).toHaveBeenCalledTimes(retrieves)
    await sql`update payment_attempts set method = 'card_present', checkout_session_id = null where id = ${f.attemptId}`
    for (const overrides of [{ status: 'processing' }, { status: 'requires_capture' }, { status: 'requires_confirmation' },
      { amount_capturable: 1100 }, { amount_received: 1100 }]) {
      mocks.intentRetrieve.mockResolvedValueOnce({ ...f.unread, ...overrides })
      expect((await f.cancel()).json().data.state).toBe('pending')
    }
    for (const overrides of [{ amount: 100 }, { id: 'pi_other' }, { currency: 'usd' }, { payment_method_types: ['card'] },
      { metadata: { ...f.unread.metadata, payment_attempt_id: randomUUID() } }]) {
      mocks.intentRetrieve.mockResolvedValueOnce({ ...f.unread, ...overrides })
      expect((await f.cancel()).statusCode).toBe(422)
    }
    expect(mocks.intentCancel).toHaveBeenCalledTimes(calls)
    expect((await f.cash()).statusCode).toBe(409)
  })

  it('settles once if confirmation wins the race with cancellation', async () => {
    const f = await terminalFixture()
    mocks.intentRetrieve.mockResolvedValueOnce(f.unread).mockResolvedValueOnce(f.intent)
    mocks.intentCancel.mockRejectedValueOnce(new Error('Already confirmed'))
    expect((await f.cancel()).json().data.state).toBe('paid')
    expect((await f.cancel()).json().data.state).toBe('paid')
    expect((await f.cash()).statusCode).toBe(409)
    expect(await postingState(f.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1 })
  })

  it('keeps a mismatched cancellation response locked and reuses the same idempotency key', async () => {
    const f = await terminalFixture()
    mocks.intentRetrieve.mockResolvedValueOnce(f.unread).mockResolvedValueOnce(f.unread)
    mocks.intentCancel.mockResolvedValueOnce({ ...f.canceled, id: 'pi_unrelated' }).mockRejectedValueOnce(new Error('Timeout'))
    expect((await f.cancel()).statusCode).toBe(422)
    expect((await f.cash()).statusCode).toBe(409)
    mocks.intentRetrieve.mockResolvedValueOnce(f.canceled)
    expect((await f.cancel()).json().data.state).toBe('canceled')
    const [first, second] = mocks.intentCancel.mock.calls.slice(-2)
    expect(second).toEqual(first)
    expect(await postingState(f.invoiceId)).toMatchObject({ ledger: 0, paid_cents: 0 })
  })

  it('keeps cash locked on network loss, recovers a missed cancellation and protects a new reservation', async () => {
    const f = await terminalFixture()
    mocks.intentRetrieve.mockResolvedValueOnce(f.unread).mockRejectedValueOnce(new Error('Offline'))
    mocks.intentCancel.mockRejectedValueOnce(new Error('Lost cancellation response'))
    expect((await f.cancel()).statusCode).toBeGreaterThanOrEqual(500)
    expect((await f.cash()).statusCode).toBe(409)
    mocks.intentRetrieve.mockResolvedValueOnce(f.canceled)
    expect(await f.check()).toMatchObject({ tapToPay: 'canceled', reconciled: true })
    await sql`insert into payment_attempts (org_id, invoice_id, provider_account_id, provider, amount_cents, method, request_id)
      select org_id, invoice_id, provider_account_id, provider, amount_cents, method, 'new-attempt'
      from payment_attempts where id = ${f.attemptId}`
    expect((await f.cancel()).json().data.state).toBe('pending')
    expect((await f.check()).tapToPay).not.toBe('canceled')
    await sql`update payment_attempts set created_at = now() - interval '24 hours'
       where invoice_id = ${f.invoiceId} and status = 'created'`
    expect((await f.check()).tapToPay).not.toBe('resumable')
    expect((await f.check()).tapToPay).not.toBe('canceled')
    expect((await f.cash()).statusCode).toBe(409)
  })

  it('recognises a verified cancellation webhook that arrived before the phone checked status', async () => {
    const f = await terminalFixture()
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.canceled', account: f.stripeAccount, data: { object: f.canceled } }
    expect((await deliver(event)).statusCode).toBe(200)
    await vi.waitFor(async () => {
      const [row] = await sql`select status from payment_attempts where id = ${f.attemptId}`
      expect(row.status).toBe('canceled')
    })
    expect(await f.check()).toMatchObject({ tapToPay: 'canceled' })
    expect((await f.cash()).statusCode).toBe(200)
  })

  it('deduplicates billing effects when both signed routes receive the same Stripe event', async () => {
    const org = await actor()
    await sql`insert into organisations (name, owner_id, kind) values ('Billing fixture', ${org.id}, 'business')`
    const subscription = {
      id: `sub_${randomUUID()}`, customer: `cus_${randomUUID()}`, items: { data: [] }, status: 'active',
      metadata: { tradieId: org.id, planCode: 'FREE' }, trial_end: null, cancel_at_period_end: false,
    }
    mocks.subscriptionRetrieve.mockResolvedValueOnce(subscription)
    const event = { id: `evt_${randomUUID()}`, type: 'customer.subscription.updated', data: { object: subscription } }
    const responses = await Promise.all([deliver(event), deliver(event, '/webhooks/stripe-billing')])
    expect(responses.map(response => response.statusCode)).toEqual([200, 200])
    await vi.waitFor(async () => {
      const rows = await sql`select status from raw_webhooks where event_id = ${event.id}`
      expect(rows).toEqual([{ status: 'processed' }])
    })
    expect(mocks.subscriptionRetrieve).toHaveBeenCalledWith(subscription.id)
    const subscriptions = await sql`select status from tradie_subscriptions where stripe_subscription_id = ${subscription.id}`
    expect(subscriptions).toEqual([{ status: 'ACTIVE' }])
    const events = await sql`select outbox.type from outbox join organisations on organisations.id = outbox.org_id
      where organisations.owner_id = ${org.id} and outbox.type = 'entitlements.changed'`
    expect(events).toEqual([{ type: 'entitlements.changed' }, { type: 'entitlements.changed' }])
  })

  it('writes a signed webhook and client confirmation once under concurrency', async () => {
    const fixture = await stripeFixture()
    mocks.intentRetrieve.mockResolvedValueOnce(fixture.intent)
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: fixture.stripeAccount, data: { object: fixture.intent } }
    const [first, second, confirmed] = await Promise.all([
      deliver(event), deliver(event, '/webhooks/stripe-billing'),
      api.inject({ method: 'POST', url: '/payments/confirm', headers: fixture.auth,
        payload: { invoiceId: fixture.invoiceId, paymentIntentId: fixture.intent.id } }),
    ])
    expect([first.statusCode, second.statusCode, confirmed.statusCode]).toEqual([200, 200, 200])
    await vi.waitFor(async () => {
      const rows = await sql`select status from raw_webhooks where provider = 'stripe' and event_id = ${event.id}`
      expect(rows).toEqual([{ status: 'processed' }])
    })
    expect(await postingState(fixture.invoiceId)).toMatchObject({
      status: 'PAID', paid_cents: 1100, stripe_payment_intent_id: fixture.intent.id, ledger: 1, audit: 1,
    })
    const [attempt] = await sql`select status from payment_attempts where id = ${fixture.attemptId}`
    expect(attempt.status).toBe('succeeded')
    expect(mocks.intentRetrieve).toHaveBeenCalledWith(fixture.intent.id, {}, { stripeAccount: fixture.stripeAccount })
  })

  it('rolls back invoice, attempt and ledger if the final audit write fails, then replays the inbox', async () => {
    const fixture = await stripeFixture()
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: fixture.stripeAccount, data: { object: fixture.intent } }
    // The constraint applies only to this randomly generated fixture invoice.
    await sql.unsafe(`alter table payment_events add constraint phase_1_force_audit_failure check (invoice_id <> '${fixture.invoiceId}'::uuid) not valid`)
    let inboxId = ''
    try {
      expect((await deliver(event)).statusCode).toBe(200)
      await vi.waitFor(async () => {
        const [row] = await sql`select id, status, attempts_count from raw_webhooks where event_id = ${event.id}`
        expect(row).toMatchObject({ status: 'pending', attempts_count: 1 })
        inboxId = row.id
      })
      expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', paid_cents: 0, ledger: 0, audit: 0 })
      const [attempt] = await sql`select status from payment_attempts where id = ${fixture.attemptId}`
      expect(attempt.status).toBe('processing')
    } finally {
      await sql`alter table payment_events drop constraint phase_1_force_audit_failure`
    }
    expect(await processStripeWebhook(inboxId)).toBe('processed')
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'PAID', ledger: 1, audit: 1 })
  })

  it('rejects amount, currency, metadata and account mismatches before writing any settlement', async () => {
    const fixture = await stripeFixture()
    const cases = [
      { amount_received: 1000 },
      { currency: 'usd' },
      { metadata: {} },
      { transfer_data: { destination: 'acct_other' } },
    ]
    for (const overrides of cases) {
      mocks.intentRetrieve.mockResolvedValueOnce({ ...fixture.intent, ...overrides })
      const response = await api.inject({
        method: 'POST', url: '/payments/confirm', headers: fixture.auth,
        payload: { invoiceId: fixture.invoiceId, paymentIntentId: fixture.intent.id },
      })
      expect(response.statusCode).toBe(422)
      expect(response.json().error.code).toBe('PAYMENT_MISMATCH')
    }
    const wrongAccount = await actor()
    const otherStripe = `acct_${randomUUID()}`
    await sql`insert into payment_provider_accounts (org_id, provider, external_account_id, status, is_default)
      values (${wrongAccount.orgId}, 'stripe', ${otherStripe}, 'active', true)`
    const event = { id: `evt_${randomUUID()}`, type: 'payment_intent.succeeded', account: otherStripe, data: { object: fixture.intent } }
    expect((await deliver(event, '/webhooks/stripe', false)).statusCode).toBe(400)
    expect(await sql`select id from raw_webhooks where event_id = ${event.id}`).toHaveLength(0)
    expect((await deliver(event)).statusCode).toBe(200)
    await vi.waitFor(async () => {
      const [row] = await sql`select status from raw_webhooks where event_id = ${event.id}`
      expect(row?.status).toBe('failed')
    })
    expect(await postingState(fixture.invoiceId)).toMatchObject({ status: 'DRAFT', ledger: 0, audit: 0 })
  })
})
