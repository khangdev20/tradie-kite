import { randomInt, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const sendOtpSms = vi.hoisted(() => vi.fn())
const billing = vi.hoisted(() => ({
  price: vi.fn(), customer: vi.fn(), portal: vi.fn(), checkout: vi.fn(), sessions: vi.fn(),
  subscriptions: vi.fn(), subscription: vi.fn(),
}))
vi.mock('../../src/config/stripe', async importOriginal => {
  const { stripe } = await importOriginal<typeof import('../../src/config/stripe')>()
  return { stripe: {
    webhooks: stripe.webhooks,
    prices: { retrieve: billing.price }, customers: { create: billing.customer },
    billingPortal: { sessions: { create: billing.portal } },
    checkout: { sessions: { create: billing.checkout, list: billing.sessions } },
    subscriptions: { list: billing.subscriptions, retrieve: billing.subscription },
  } }
})
const sendTrackingSms = vi.hoisted(() => vi.fn(async () => ({ sid: 'fixture' })))
vi.mock('twilio', () => ({ default: () => ({ messages: { create: sendTrackingSms } }) }))
vi.mock('../../src/services/pdf.service', () => ({
  generateInvoicePdf: async () => ({ storagePath: 'invoices/fixture.pdf' }),
}))
vi.mock('../../src/services/sms.service', () => ({ sendOtpSms }))
vi.mock('../../src/utils/redis', () => ({ redis: { status: 'ready', eval: async () => 0, del: async () => 0 } }))
vi.mock('../../src/services/s3.service', () => ({
  getPresignedUploadUrl: async () => 'https://fixture.invalid/upload', headObjectSize: async () => 128,
  headPrivateObject: async () => ({ size: 128 }),
}))
vi.mock('bullmq', async importOriginal => ({
  ...await importOriginal<typeof import('bullmq')>(),
  Queue: class { add() { return Promise.resolve() } },
}))

const webOrigin = 'https://www.example.test'
const fixture = process.env.C1_TEST_DATABASE_URL
const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL

describe.skipIf(!fixture || !runtime)('ADR-0118 verification and Free jobs with a restricted runtime', () => {
  let app: FastifyInstance
  let owner: ReturnType<typeof postgres>
  let review: typeof import('../../src/services/onboarding-review.service').reviewSubmission
  let lookup: typeof import('../../src/services/abn.service').ABNService

  beforeAll(async () => {
    for (const [connection, user] of [[fixture!, 'c1_test'], [runtime!, 'tm_core_api_fixture']]) {
      const url = new URL(connection)
      if (url.hostname !== '127.0.0.1' || url.username !== user) throw new Error('Use disposable loopback fixtures.')
    }
    owner = postgres(fixture!)
    vi.resetModules()
    vi.stubEnv('DATABASE_URL', runtime!)
    vi.stubEnv('WEB_APP_URL', webOrigin)
    const { buildApp } = await import('../../src/app')
    const { MapboxService } = await import('../../src/services/mapbox.service')
    vi.spyOn(MapboxService, 'geocodeAddress').mockResolvedValue(null)
    const { firestore } = await import('../../src/config/firebase')
    vi.spyOn(firestore, 'collection').mockReturnValue({
      doc: () => ({ set: async () => {}, get: async () => ({ exists: false }), delete: async () => {} }),
    } as unknown as ReturnType<typeof firestore.collection>)
    lookup = (await import('../../src/services/abn.service')).ABNService
    vi.spyOn(lookup, 'lookup').mockImplementation(async abn => ({
      abn, active: true, gstRegistered: true, entityType: 'PRV', entityName: 'Test business',
    }))
    await (await import('../../src/config/db')).assertCoreRole('tm_core_runtime')
    review = (await import('../../src/services/onboarding-review.service')).reviewSubmission
    app = await buildApp()
  })
  afterAll(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await app?.close()
    await owner?.end()
  })

  let applicant = 0
  async function submitProfile({ manual = false, checkOldConsent = false } = {}) {
    // Each simulated applicant has its own loopback address for per-IP limits.
    const remoteAddress = `127.0.0.${++applicant}`
    const email = randomUUID() + '@example.test'
    const phone = '+614' + randomInt(10000000, 99999999)
    let abn = ''
    do { abn = String(randomInt(10000000000, 99999999999)) } while (!lookup.validateLuhn(abn))
    const credentials = { email, password: 'LocalActivationFixture!' }
    const name = { first_name: 'Taylor', last_name: 'Fixture', trade_type: 'PLUMBER' }
    const register = await app.inject({ method: 'POST', url: '/auth/email/register', remoteAddress, payload: { ...credentials, ...name } })
    expect(register.statusCode).toBe(201)
    const { tradie_id: tradieId, access_token: token } = register.json().data
    const headers = { authorization: 'Bearer ' + token }
    const profile = (privacyVersion = '2026-12-31') => app.inject({ method: 'POST', url: '/onboarding/profile', headers, remoteAddress, payload: {
      ...name, email, phone, abn, business_name: 'Test business', has_public_liability: true,
      legal_consent: { terms_version: '2026-12-31', privacy_version: privacyVersion, disclaimer_version: '2026-12-31' },
    } })
    const unverified = await profile()
    expect(unverified.statusCode, unverified.body).toBe(403)
    const sent = await app.inject({ method: 'POST', url: '/auth/otp/send', headers, remoteAddress, payload: { phone } })
    expect(sent.statusCode, sent.body).toBe(200)
    const [, otp] = sendOtpSms.mock.lastCall!
    const verified = await app.inject({ method: 'POST', url: '/auth/otp/verify', headers, remoteAddress, payload: { phone, otp } })
    expect(verified.statusCode).toBe(200)
    expect(verified.json().data.tradie_id).toBe(tradieId)
    headers.authorization = 'Bearer ' + verified.json().data.access_token
    if (checkOldConsent) {
      const stale = await profile('2026-11-29')
      expect(stale.statusCode).toBe(400)
      expect(stale.json()).toMatchObject({ code: 'PRIVACY_VERSION_MISMATCH', error: expect.stringContaining('Update the app') })
      expect(await owner`select privacy_accepted_at from tradies where id = ${tradieId}`)
        .toEqual([{ privacy_accepted_at: null }])
    }
    if (manual) vi.mocked(lookup.lookup).mockResolvedValueOnce(null)
    const submitted = await profile()
    expect(submitted.statusCode, submitted.body).toBe(200)
    const status = async () => (await app.inject({ url: '/onboarding/status', headers, remoteAddress })).json().data
    const upload = async (documentType: string, previousStatus = 'MISSING') => {
      const signed = await app.inject({ method: 'POST', url: '/documents/presign', headers, remoteAddress,
        payload: { documentType, mimeType: 'application/pdf', fileSize: 128 } })
      expect(signed.statusCode, signed.body).toBe(201)
      const { documentId } = signed.json().data
      expect((await status()).blockers).toContain('DOC_' + documentType + '_' + previousStatus)
      const complete = await app.inject({ method: 'POST', url: '/documents/' + documentId + '/complete', headers, remoteAddress, payload: {} })
      expect(complete.statusCode, complete.body).toBe(200)
      await owner`update trade_documents set created_at = now() - interval '6 minutes' where id = ${documentId}`
      return documentId
    }
    return { credentials, tradieId, headers, status, abn, upload }
  }

  it('shows the rejection to the applicant until a replacement is completed, then activates only once', async () => {
    const { headers, status, tradieId, upload } = await submitProfile({ checkOldConsent: true })
    const licence = await upload('TRADE_LICENCE')
    const insurance = await upload('PUBLIC_LIABILITY_INSURANCE')
    const approve = (documentId: string) => review({ tradieId, reference: 'QA-APPROVE',
      decision: { kind: 'approve', documentId, expiresAt: new Date(Date.now() + 86400_000).toISOString() } })
    await approve(insurance)
    const reason = 'Please upload both sides of the licence.'
    await review({ tradieId, reference: 'PRIVATE-CASE', decision: { kind: 'reject', documentId: licence, reason } })
    const rejected = await status()
    expect(rejected.documents).toContainEqual({ doc_type: 'TRADE_LICENCE', status: 'REJECTED', rejection_reason: reason })
    expect(JSON.stringify(rejected)).not.toContain('PRIVATE-CASE')
    expect((await app.inject({ url: '/jobs', headers })).statusCode).toBe(403)
    const replacement = await upload('TRADE_LICENCE', 'REJECTED')
    const pending = await status()
    expect(pending.can_access_app).toBe(false)
    expect(JSON.stringify(pending)).not.toContain(reason)
    await expect(approve(licence)).rejects.toThrow(/latest completed/)
    const results = await Promise.allSettled([approve(replacement), approve(replacement)])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(await status()).toMatchObject({ can_access_app: true, blockers: [] })
    expect((await app.inject({ url: '/jobs', headers })).statusCode).toBe(200)
    expect(await owner`select count(*)::int as n from onboarding_events where tradie_id = ${tradieId} and step = 'APPROVED_FOR_BETA'`)
      .toEqual([{ n: 1 }])
  })

  it('requires verified documents, activates once, starts without GPS and atomically reserves the last slot', async () => {
    const { headers, status, tradieId, upload, abn } = await submitProfile()
    expect((await app.inject({ url: '/jobs', headers })).statusCode).toBe(403)
    expect(await owner`select abn, gst_registered from organisations where owner_id = ${tradieId} and kind = 'personal'`)
      .toEqual([{ abn, gst_registered: true }])
    const licence = await upload('TRADE_LICENCE')
    const insurance = await upload('PUBLIC_LIABILITY_INSURANCE')
    expect((await status()).can_access_app).toBe(false)
    const approve = (documentId: string) => review({ tradieId, reference: 'QA-1',
      decision: { kind: 'approve', documentId, expiresAt: new Date(Date.now() + 86400_000).toISOString() } })
    expect((await approve(licence)).canAccess).toBe(false)
    await expect(approve(licence)).rejects.toThrow(/already/)
    expect((await approve(insurance)).canAccess).toBe(true)
    expect(await status()).toMatchObject({ can_access_app: true, blockers: [] })
    expect(await owner`select count(*)::int as n from onboarding_events where tradie_id = ${tradieId} and step = 'APPROVED_FOR_BETA'`)
      .toEqual([{ n: 1 }])
    const create = () => app.inject({ method: 'POST', url: '/jobs', headers, payload: { title: 'Fixture', address: '1 Test Street' } })
    // T3 used to hit an undocumented invoice limit on the sixth Free job.
    for (let index = 0; index < 6; index++) {
      const job = await create()
      expect(job.statusCode, job.body).toBe(201)
      const jobId = job.json().data.id
      const url = '/jobs/' + jobId
      if (!index) {
        expect((await app.inject({ url, headers })).json().data.canTrack).toBe(false)
        expect((await app.inject({ method: 'POST', url: url + '/start-commute', headers })).statusCode).toBe(403)
      }
      const [actor] = await owner`select id from profiles where account_id = ${tradieId}`
      for (const next of ['IN_PROGRESS', 'COMPLETED']) {
        const step = await app.inject({ method: 'PATCH', url: url + '/status',
          headers: { ...headers, 'x-expected-profile-id': actor.id, 'idempotency-key': randomUUID() },
          payload: { status: next, expectedVersion: next === 'IN_PROGRESS' ? 1 : 2 } })
        expect(step.statusCode, step.body).toBe(200)
      }
      const invoice = await app.inject({ method: 'POST', url: '/invoices',
        headers: { ...headers, 'idempotency-key': randomUUID() },
        payload: { jobId, items: [{ description: 'Work', quantity: 1, unitPriceCents: 1000 }] } })
      expect(invoice.statusCode, invoice.body).toBe(201)
    }
    await owner`update usage_counters set count = 29 where tradie_id = ${tradieId} and key = 'jobsCreated'`
    const results = await Promise.all([create(), create()])
    expect(results.map(r => r.statusCode).sort()).toEqual([201, 403])
    expect((await app.inject({ url: '/billing/subscription', headers })).json().data).toMatchObject({
      planCode: 'FREE', status: 'ACTIVE', usage: { jobsCreated: 30, invoicesCreated: 6 },
      entitlements: { maxJobsPerMonth: 30, maxInvoicesPerMonth: null, customerTrackingEnabled: false },
    })
    expect((await app.inject({ method: 'POST', url: '/billing/checkout-session', headers,
      payload: { planCode: 'TEAM', successUrl: 'tradiemate://billing/success', cancelUrl: 'tradiemate://billing/cancel' } })).statusCode).toBe(404)
    await owner`insert into tradie_subscriptions (tradie_id, plan_code, status, current_period_end)
      values (${tradieId}, 'SOLO', 'ACTIVE', now() - interval '1 minute')`
    expect((await app.inject({ url: '/billing/subscription', headers })).json().data.planCode).toBe('FREE')
  })

  it('T8–T10 Solo booking, tracking, cash BAS and single-use customer and tradie replies', async () => {
    const { headers, tradieId, upload } = await submitProfile()
    for (const type of ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE']) {
      await review({ tradieId, reference: 'QA-9', decision: {
        kind: 'approve', documentId: await upload(type), expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      } })
    }
    await owner`insert into tradie_subscriptions (tradie_id, plan_code, status, current_period_end)
      values (${tradieId}, 'SOLO', 'ACTIVE', now() + interval '30 days')`
    expect((await app.inject({ url: '/billing/subscription', headers })).json().data).toMatchObject({
      planCode: 'SOLO', status: 'ACTIVE',
      entitlements: { maxJobsPerMonth: null, customerTrackingEnabled: true, reviewRequestsEnabled: true },
    })

    const slug = 'test-' + randomUUID()
    const suburb = 'Bardon'
    const publish = await app.inject({ method: 'PATCH', url: '/tradies/profile/public', headers,
      payload: { slug, enabled: true, serviceSuburbs: [suburb] } })
    expect(publish.statusCode, publish.body).toBe(200)
    const booking = await app.inject({ method: 'POST', url: '/public/profiles/' + slug + '/requests',
      headers: { 'idempotency-key': randomUUID() }, payload: { profileId: tradieId,
        name: 'Test customer', phone: '0412 345 678', description: 'Kitchen tap leak', suburb, consent: true } })
    expect(booking.statusCode, booking.body).toBe(200)
    const inbox = await app.inject({ url: '/notifications', headers })
    const jobId = inbox.json().data.notifications.find(
      (row: { id: string }) => row.id === booking.json().data.reference,
    ).data.jobId
    const url = '/jobs/' + jobId
    const accept = await app.inject({ method: 'PATCH', url: url + '/request-decision', headers,
      payload: { decision: 'ACCEPTED' } })
    expect(accept.statusCode, accept.body).toBe(200)
    const job = (await app.inject({ url, headers })).json().data
    expect(job).toMatchObject({ canTrack: true, status: 'UPCOMING', scheduledAt: null })
    const [actor] = await owner`select id from profiles where account_id = ${tradieId}`
    const command = () => ({ ...headers, 'x-expected-profile-id': actor.id, 'idempotency-key': randomUUID() })
    const tripHeaders = command()
    const start = (expectedVersion = job.version) => app.inject({ method: 'POST', url: url + '/start-commute',
      headers: tripHeaders, payload: { expectedVersion } })
    expect((await start()).statusCode).toBe(409)
    const schedule = await app.inject({ method: 'PATCH', url: url + '/schedule', headers,
      payload: { address: '1 Example Street, Bardon', scheduledAt: new Date().toISOString(),
        estimatedDurationMin: 60, expectedVersion: job.version } })
    expect(schedule.statusCode, schedule.body).toBe(200)

    const trip = await start(schedule.json().data.version)
    expect(trip.statusCode, trip.body).toBe(201)
    const { trackingUrl, smsSent } = trip.json().data
    const beforeRetry = sendTrackingSms.mock.calls.length
    const inspect = (key: string) => app.inject({ url, headers: { ...headers, 'x-expected-profile-id': actor.id,
      'x-trip-command-key': key } })
    expect((await inspect(randomUUID())).json().tripReceipt).toBeNull()
    expect((await inspect(tripHeaders['idempotency-key'])).json().tripReceipt).toEqual({
      appliedVersion: trip.json().data.version, active: true, smsSent: true,
    })
    const retry = await start(schedule.json().data.version)
    expect(retry.statusCode, retry.body).toBe(200)
    expect(retry.json()).toMatchObject({ replay: true, data: { active: true, smsSent: true, version: trip.json().data.version } })
    expect(retry.json().data.trackingUrl).toBeUndefined()
    expect(sendTrackingSms.mock.calls).toHaveLength(beforeRetry)
    expect(smsSent).toBe(true)
    expect(sendTrackingSms).toHaveBeenCalledWith(expect.objectContaining({
      to: '+61412345678', body: expect.stringContaining(trackingUrl),
    }))
    await owner`update tracking_sessions set current_lat = -27.47, current_lng = 153.01, last_ping_at = now()
      where job_id = ${jobId}`
    const track = async () => {
      const response = await app.inject({ url: '/public/track/live',
        headers: { 'x-customer-link': new URL(trackingUrl).hash.slice(1) } })
      expect(response.statusCode).toBe(200)
      return response.json().data
    }
    expect(await track()).toMatchObject({ isActive: true, latitude: -27.47, longitude: 153.01 })
    expect((await app.inject({ method: 'POST', url: url + '/end-commute', headers })).statusCode).toBe(200)
    expect(await track()).toMatchObject({ isActive: false, latitude: null, longitude: null })
    for (const status of ['IN_PROGRESS', 'COMPLETED']) {
      const step = await app.inject({ method: 'PATCH', url: url + '/status', headers: command(),
        payload: { status, expectedVersion: trip.json().data.version + (status === 'IN_PROGRESS' ? 0 : 1) } })
      expect(step.statusCode, step.body).toBe(200)
    }

    const invoice = await app.inject({ method: 'POST', url: '/invoices',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: { jobId, items: [{ description: 'Work', quantity: 1, unitPriceCents: 10000 }] } })
    expect(invoice.statusCode, invoice.body).toBe(201)
    expect(invoice.json().data).toMatchObject({ totalCents: 11000, gstCents: 1000 })
    const invoiceId = invoice.json().data.id
    const sent = await app.inject({ method: 'PATCH', url: '/invoices/' + invoiceId + '/send', headers })
    expect(sent.json().data.status).toBe('SENT')
    const payment = await app.inject({ method: 'POST', url: '/payments/record-cash', headers, payload: { invoiceId } })
    expect(payment.statusCode, payment.body).toBe(200)
    const [period] = await owner`select local_day::text as today,
      date_trunc('quarter', local_day)::date::text as bas_start,
      (date_trunc('year', local_day - interval '6 months') + interval '6 months')::date::text as fy_start
      from (select (now() at time zone timezone)::date as local_day from organisations
        where owner_id = ${tradieId} and kind = 'personal') dates`
    const expense = await app.inject({ method: 'POST', url: '/earnings/expenses',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: { supplier: 'Reece Plumbing', amountCents: 1100, spentOn: period.today, gstClaimable: true } })
    expect(expense.statusCode, expense.body).toBe(201)
    const report = await app.inject({ url: '/earnings/tax-report?period=year', headers })
    expect(report.statusCode, report.body).toBe(200)
    expect(report.json().data).toMatchObject({ from: period.fy_start, bas: {
      from: period.bas_start, salesInclGstCents: 11000, gstCollectedCents: 1000,
      gstOnExpensesCents: 100, basGstToPayCents: 900,
    } })

    const invite = await app.inject({ method: 'POST', url: url + '/customer-link', headers, payload: { purpose: 'review' } })
    expect(invite.statusCode, invite.body).toBe(200)
    const key = new URL(invite.json().data.url).hash.split('/')[1]
    const submit = () => app.inject({ method: 'POST', url: '/reviews', headers: { 'x-customer-link': key },
      payload: { jobId, rating: 5, reviewText: 'Very good work.' } })
    const feedback = await submit()
    expect(feedback.statusCode, feedback.body).toBe(201)
    expect((await submit()).statusCode).toBe(401)
    const reviewId = feedback.json().data.id
    const reply = (responseText: string) => app.inject({ method: 'PATCH', url: '/reviews/' + reviewId + '/reply',
      headers, payload: { responseText } })
    const messages = ['Thanks for your kind review!', 'Thanks for booking with us!']
    const replies = await Promise.all(messages.map(reply))
    expect(replies.map(r => r.statusCode).sort()).toEqual([200, 409])
    const winner = messages[replies.findIndex(r => r.statusCode === 200)]
    expect((await reply('Replacement')).statusCode).toBe(409)
    expect(await owner`select reply_body from reviews where id = ${reviewId}`).toEqual([{ reply_body: winner }])
  })

  it('requires manual ABN verification and repairs an eligible older account on next sign-in', async () => {
    const { status, tradieId, abn, credentials, upload } = await submitProfile({ manual: true })
    const licence = await upload('TRADE_LICENCE')
    await upload('PUBLIC_LIABILITY_INSURANCE')
    expect((await status()).blockers).toContain('ABN_MANUAL_REVIEW')
    await expect(review({ tradieId, reference: 'QA-2', decision: { kind: 'abn', abn: '00000000000', gstRegistered: true } }))
      .rejects.toThrow(/matching ABN/)
    await review({ tradieId, reference: 'QA-2', decision: { kind: 'abn', abn, gstRegistered: false } })
    const denied = await review({ tradieId, reference: 'QA-3', decision: { kind: 'reject', documentId: licence, reason: 'Unreadable' } })
    expect(denied.blockers).toContain('DOC_TRADE_LICENCE_REJECTED')
    // Simulate existing reviewed documents from before activation was tied to the final review.
    await owner`update trade_documents set status = 'VERIFIED', verified_at = now(), expires_at = now() + interval '1 month'
      where tradie_id = ${tradieId}`
    const login = await app.inject({ method: 'POST', url: '/auth/email/login', payload: credentials })
    expect(login.statusCode).toBe(200)
    const headers = { authorization: 'Bearer ' + login.json().data.access_token }
    const checked = await app.inject({ url: '/onboarding/status', headers })
    expect(checked.json().data).toMatchObject({ can_access_app: true, blockers: [] })
  })

  it('follows a reviewed applicant through Solo checkout, renewal, cancellation and resubscription', async () => {
    const { headers, tradieId, upload, credentials } = await submitProfile()
    const webAddress = '127.0.0.155'
    const login = await app.inject({
      method: 'POST', remoteAddress: webAddress, url: '/api/auth/sign-in/email', headers: { origin: webOrigin }, payload: credentials,
    })
    expect(login.statusCode).toBe(200)
    const tokens = login.headers['set-cookie']
    const cookie = (Array.isArray(tokens) ? tokens : [tokens]).filter(Boolean).map(value => value!.split(';')[0]).join('; ')
    const webHeaders = { cookie, origin: webOrigin }
    const webPlan = () => app.inject({ url: '/api/v1/billing/subscription', headers: webHeaders, remoteAddress: webAddress })
    expect((await webPlan()).json().code).toBe('ONBOARDING_INCOMPLETE')
    for (const doc of ['TRADE_LICENCE', 'PUBLIC_LIABILITY_INSURANCE']) {
      await review({ tradieId, reference: 'QA-SOLO', decision: {
        kind: 'approve', documentId: await upload(doc), expiresAt: new Date(Date.now() + 86400_000).toISOString(),
      } })
    }
    const providerCustomer = 'cus_' + randomUUID()
    const price = {
      id: 'price_' + randomUUID().replaceAll('-', ''), active: true, currency: 'aud', unit_amount: 1900,
      recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' }, billing_scheme: 'per_unit',
    }
    const subscription = {
      id: 'sub_' + randomUUID(), customer: providerCustomer, metadata: { tradieId, planCode: 'SOLO', priceId: price.id },
      status: 'active', cancel_at_period_end: false,
      items: { data: [{ price, quantity: 1, current_period_start: Math.floor(Date.now() / 1000),
        current_period_end: Math.floor(Date.now() / 1000) + 86400 }] },
    }
    const { stripe } = await import('../../src/config/stripe')
    const { env } = await import('../../src/config/env')
    async function deliver(object: typeof subscription, type = 'customer.subscription.updated', expected = 'processed') {
      const id = 'evt_' + randomUUID()
      billing.subscription.mockResolvedValueOnce(object)
      const event = { id, type, data: { object: type === 'invoice.paid'
        ? { parent: { subscription_details: { subscription: object.id } } } : object } }
      const payload = JSON.stringify(event)
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: env.STRIPE_WEBHOOK_SECRET })
      const result = await app.inject({ method: 'POST', url: '/webhooks/stripe-billing', payload,
        remoteAddress: '127.0.0.200',
        headers: { 'content-type': 'application/json', 'stripe-signature': signature } })
      expect(result.statusCode).toBe(200)
      await vi.waitFor(async () => {
        expect(await owner`select status from raw_webhooks where event_id = ${id}`).toEqual([{ status: expected }])
      })
    }
    const plan = async () => (await app.inject({ headers, url: '/billing/subscription' })).json().data
    const checkout = (successUrl = 'tradiemate://billing/success') => app.inject({
      method: 'POST', headers, url: '/billing/checkout-session',
      payload: { planCode: 'SOLO', successUrl, cancelUrl: 'tradiemate://billing/cancel' },
    })
    const portal = (returnUrl: string) => app.inject({
      method: 'POST', headers, url: '/billing/portal-session', payload: { returnUrl },
    })
    const [row] = await owner`insert into subscription_plans(code,display_name,price_cents,stripe_price_id)
      values ('SOLO','Solo',1900,${price.id}) returning id`
    try {
      billing.price.mockResolvedValue(price)
      billing.customer.mockResolvedValue({ id: providerCustomer })
      billing.sessions.mockResolvedValue({ data: [] })
      billing.subscriptions.mockResolvedValue({ data: [] })
      billing.checkout.mockResolvedValue({ url: 'https://checkout.stripe.test/solo' })
      billing.portal.mockResolvedValue({ url: 'https://billing.stripe.test/solo' })
      expect(await plan()).toMatchObject({ planCode: 'FREE', canManageBilling: false })
      const snapshot = await webPlan()
      expect(snapshot.headers['cache-control']).toContain('no-store')
      expect(snapshot.headers['access-control-allow-origin']).toBe(webOrigin)
      expect(snapshot.json().data).toMatchObject({
        planCode: 'FREE', profileId: expect.any(String), billingEmail: credentials.email, checkoutPending: false,
      })
      const expected = { 'x-expected-profile-id': snapshot.json().data.profileId }
      const webCheckout = (headers = { ...webHeaders, ...expected }, options = {}) => app.inject({
        method: 'POST', remoteAddress: webAddress, url: '/api/v1/billing/checkout-session', headers,
        payload: { channel: 'web', planCode: 'SOLO', ...options },
      })
      const webPortal = (options = {}) => app.inject({
        method: 'POST', remoteAddress: webAddress, url: '/api/v1/billing/portal-session', headers: { ...webHeaders, ...expected },
        payload: { channel: 'web', ...options },
      })
      expect((await webCheckout({ ...webHeaders, ...expected, origin: 'https://other.test' })).statusCode).toBe(403)
      expect((await webCheckout({ ...webHeaders, 'x-expected-profile-id': randomUUID() })).statusCode).toBe(409)
      for (const data of [{ successUrl: 'https://other.test' }, { priceCents: 100 }, { customer: 'cus_other' }]) {
        expect((await webCheckout(undefined, data)).statusCode).toBe(400)
      }
      expect((await webPortal({ returnUrl: 'https://other.test' })).statusCode).toBe(400)
      expect(billing.customer).not.toHaveBeenCalled()
      expect((await checkout('https://foreign.test')).statusCode).toBe(400)
      const opened = await checkout()
      expect(opened.statusCode, opened.body).toBe(200)
      const [session, options] = billing.checkout.mock.calls[0]
      expect(options.idempotencyKey).toContain(providerCustomer)
      expect(session).toMatchObject({ mode: 'subscription', customer: providerCustomer,
        line_items: [{ price: price.id, quantity: 1 }], subscription_data: { metadata: subscription.metadata } })
      billing.sessions.mockResolvedValueOnce({ data: [{ ...session, status: 'open', url: opened.json().data.checkoutUrl }] })
      expect((await checkout()).json()).toEqual(opened.json())
      expect(billing.checkout).toHaveBeenCalledTimes(1)
      const openApp = { ...session, id: 'cs_app', status: 'open', url: opened.json().data.checkoutUrl }
      billing.sessions.mockResolvedValueOnce({ data: [openApp] })
      expect((await webCheckout()).json().error.code).toBe('CHECKOUT_PENDING')
      expect(billing.checkout).toHaveBeenCalledTimes(1)
      const expired = { ...openApp, status: 'expired', url: null }
      billing.sessions.mockResolvedValueOnce({ data: [expired] })
      const web = await webCheckout()
      expect(web.statusCode, web.body).toBe(200)
      const [webSession, webOptions] = billing.checkout.mock.lastCall!
      expect(webSession).toMatchObject({
        customer: providerCustomer, success_url: webOrigin + '/billing?return=success',
        cancel_url: webOrigin + '/billing?return=cancel', line_items: [{ price: price.id, quantity: 1 }],
      })
      expect(webOptions.idempotencyKey).toContain(expired.id)
      expect(billing.customer).toHaveBeenCalledTimes(1)
      billing.subscriptions.mockResolvedValueOnce({ data: [{ id: 'sub_old', status: 'canceled' }], has_more: true })
        .mockResolvedValueOnce({ data: [subscription] })
      expect((await checkout()).statusCode).toBe(409)
      expect(billing.subscriptions).toHaveBeenLastCalledWith(expect.objectContaining({ starting_after: 'sub_old' }))
      expect(await plan()).toMatchObject({ planCode: 'FREE' })
      await deliver({ ...subscription, customer: 'cus_other' }, 'customer.subscription.created', 'failed')
      await deliver({ ...subscription, items: { data: [{ ...subscription.items.data[0], quantity: 2 }] } },
        'customer.subscription.created', 'failed')
      await deliver({ ...subscription, items: { data: [{ ...subscription.items.data[0], price: { ...price, unit_amount: 2900 } }] } },
        'customer.subscription.created', 'failed')
      expect(await plan()).toMatchObject({ planCode: 'FREE' })
      const declined = { ...subscription, status: 'incomplete' }
      await deliver(declined, 'customer.subscription.created')
      const openWeb = { ...webSession, id: 'cs_web', status: 'open', subscription: declined.id, url: web.json().data.checkoutUrl }
      billing.sessions.mockResolvedValue({ data: [openWeb] })
      billing.subscriptions.mockResolvedValue({ data: [declined] })
      expect((await webPlan()).json().data).toMatchObject({
        planCode: 'FREE', checkoutPending: true, canManageBilling: true,
      })
      expect((await webCheckout()).json()).toEqual(web.json())
      expect((await checkout()).json().error.code).toBe('CHECKOUT_PENDING')
      expect(billing.checkout).toHaveBeenCalledTimes(2)
      billing.sessions.mockResolvedValue({ data: [] })
      billing.subscriptions.mockResolvedValue({ data: [] })
      expect((await webCheckout()).statusCode).toBe(409)
      await deliver(subscription, 'customer.subscription.updated')
      expect((await webPlan()).json().data).toMatchObject({ planCode: 'SOLO', checkoutPending: false })
      expect((await webCheckout()).json().error.code).toBe('ALREADY_SUBSCRIBED')
      expect((await webPortal()).statusCode).toBe(200)
      expect(billing.portal).toHaveBeenCalledWith({ customer: providerCustomer, return_url: webOrigin + '/billing?return=portal' })
      expect(await plan()).toMatchObject({ planCode: 'SOLO', canManageBilling: true,
        entitlements: { maxJobsPerMonth: null, xeroSyncEnabled: true } })
      expect((await portal('https://foreign.test')).statusCode).toBe(400)
      expect((await portal('tradiemate://billing/portal')).statusCode).toBe(200)
      expect(billing.portal).toHaveBeenCalledWith({ customer: providerCustomer, return_url: 'tradiemate://billing/portal' })
      await deliver({ ...subscription, status: 'past_due', items: { data: [{ ...subscription.items.data[0],
        current_period_start: Math.floor(Date.now() / 1000) - 40 * 86400,
        current_period_end: Math.floor(Date.now() / 1000) - 9 * 86400 }] } })
      expect(await plan()).toMatchObject({ planCode: 'FREE', canManageBilling: true })
      await deliver({ ...subscription, status: 'unpaid' })
      expect(await plan()).toMatchObject({ planCode: 'FREE', canManageBilling: true })
      expect((await checkout()).statusCode).toBe(409)
      await owner`update subscription_plans set price_cents = 2900, stripe_price_id = 'price_Standard' where id = ${row.id}`
      await deliver(subscription, 'invoice.paid')
      expect(await plan()).toMatchObject({ planCode: 'SOLO', cancelAtPeriodEnd: false })
      await deliver({ ...subscription, cancel_at_period_end: true })
      expect(await plan()).toMatchObject({ planCode: 'SOLO', cancelAtPeriodEnd: true })
      const canceled = { ...subscription, status: 'canceled' }
      await deliver(canceled, 'customer.subscription.deleted')
      await deliver(subscription)
      expect(await plan()).toMatchObject({ planCode: 'FREE', canManageBilling: false,
        entitlements: { maxJobsPerMonth: 30, xeroSyncEnabled: false } })
      await owner`update subscription_plans set price_cents = 1900, stripe_price_id = ${price.id} where id = ${row.id}`
      expect((await checkout()).statusCode).toBe(200)
      expect(billing.customer).toHaveBeenCalledTimes(1)
      await deliver({ ...subscription, id: 'sub_' + randomUUID() }, 'customer.subscription.created')
      await deliver(canceled, 'customer.subscription.deleted')
      expect(await plan()).toMatchObject({ planCode: 'SOLO', cancelAtPeriodEnd: false })
    } finally {
      await owner`delete from subscription_plans where id = ${row.id}`
    }
  })
})
