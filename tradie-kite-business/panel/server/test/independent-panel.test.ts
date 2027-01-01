import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import type { SessionVerifier, BusinessSession } from '@tradiemate/auth'
import { unsupportedCoreFacade, type CoreApiClient, type OrgIntakeLink } from '@tradiemate/contracts'
import * as schema from '@tradiemate/business-db/schema'
import { cleanPhoto } from '../lib/private-photos'
import type { EnquiryPhotoStore } from '../lib/enquiry-photos'
import sharp from 'sharp'
import { buildApp } from '../app'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://${process.env.USER ?? 'postgres'}@127.0.0.1:5432/tmbiz_api_test`
const MIGRATIONS = path.resolve(process.cwd(), '../db/drizzle')

const ORG_NO_SITE = '00000000-0000-0000-0000-0000000001aa'
const ORG_OTHER = '00000000-0000-0000-0000-0000000001bb'
const PROFILE_OWNER = '00000000-0000-0000-0000-0000000001a1'
const PROFILE_MANAGER = '00000000-0000-0000-0000-0000000001a2'
const PROFILE_OTHER = '00000000-0000-0000-0000-0000000001b1'
const PANEL_ORIGIN = 'https://panel.example.test'
const WEB_ORIGIN = 'https://tradiekite.com.au'

const ownerHeaders = {
  cookie: 'fixture=1',
  origin: PANEL_ORIGIN,
  'x-expected-profile-id': PROFILE_OWNER,
}
const managerHeaders = {
  cookie: 'fixture=1',
  origin: PANEL_ORIGIN,
  'x-expected-profile-id': PROFILE_MANAGER,
}
const otherHeaders = {
  cookie: 'fixture=1',
  origin: PANEL_ORIGIN,
  'x-expected-profile-id': PROFILE_OTHER,
}

let sql: ReturnType<typeof postgres>
let db: PostgresJsDatabase<typeof schema>

function verifierFor(orgId: string, profileId: string, role: BusinessSession['role'] = 'owner'): SessionVerifier {
  return {
    async verify() {
      return {
        outcome: 'verified',
        session: {
          accountId: '00000000-0000-0000-0000-000000000901',
          profileId,
          orgId,
          role,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
        profileChanged: false,
      }
    },
  }
}

function createMockCore(overrides?: Partial<CoreApiClient>): CoreApiClient {
  let link: OrgIntakeLink = { enabled: false, key: null, version: 0, rotatedAt: null }
  const existingCustomerId = '00000000-0000-0000-0000-000000000c11'
  const quoteId = '00000000-0000-0000-0000-000000000d22'
  const jobId = '00000000-0000-0000-0000-000000000e33'

  return {
    ...unsupportedCoreFacade(),
    async getOrgEntitlements(orgId) {
      // Never bought Website Add-on: empty entitlement flags.
      return { orgId, version: 1, flags: {} }
    },
    async getPanelContext(_accountId, query) {
      return {
        orgName: 'Independent Plumbing Co',
        timezone: 'Australia/Brisbane',
        profiles: [
          {
            id: query?.profileId ?? PROFILE_OWNER,
            orgId: ORG_NO_SITE,
            orgName: 'Independent Plumbing Co',
            role: 'owner',
            displayName: 'Dave',
          },
        ],
      }
    },
    async getOverview() {
      return {
        money: {
          owedCents: 0, overdueCents: 0, paidThisMonthCents: 0, gstCents: 0,
          nextPayoutCents: null, nextPayoutAt: null, keepForBasCents: 0, afterBasCents: 0,
        },
        today: [],
        needsAttention: [],
        recentPayments: [],
      }
    },
    async sendSms() {
      return { messageId: 'sms_ind_1' }
    },
    async createCustomer() {
      return { id: existingCustomerId }
    },
    async quoteFromEnquiry(_org, input) {
      expect(input.amountCents).toBe(12000)
      return { quoteId, customerId: existingCustomerId }
    },
    async createQuote() {
      return { id: quoteId, updatedAt: new Date().toISOString() }
    },
    async createJobFromEnquiry(input) {
      if (!input.customerId && !input.createNewCustomer && input.customerName === 'Ambiguous Caller') {
        const { CoreHttpError } = await import('../clients/core-client')
        throw new CoreHttpError(409, 'Ambiguous phone', 'CUSTOMER_AMBIGUOUS', {
          candidates: [{ id: existingCustomerId, name: 'Existing Caller', phone: input.customerPhone, suburb: 'Newstead' }],
        })
      }
      return { jobId, customerId: input.customerId ?? existingCustomerId }
    },
    async startPayment() {
      throw new Error('unused')
    },
    async getIntakeLink() {
      return link
    },
    async rotateIntakeLink() {
      link = {
        enabled: true,
        key: `intake-key-v${link.version + 1}-0123456789abcdef`,
        version: link.version + 1,
        rotatedAt: new Date().toISOString(),
      }
      return link
    },
    async revokeIntakeLink() {
      link = {
        enabled: false,
        key: null,
        version: link.version + 1,
        rotatedAt: new Date().toISOString(),
      }
      return link
    },
    async resolveIntakeLink(key) {
      if (link.enabled && link.key === key) {
        return { orgId: ORG_NO_SITE, orgName: 'Independent Plumbing Co', version: link.version }
      }
      const { CoreHttpError } = await import('../clients/core-client')
      throw new CoreHttpError(404, 'Not found', 'INTAKE_LINK_UNAVAILABLE')
    },
    ...overrides,
  }
}

beforeAll(async () => {
  if (!process.env.TEST_DATABASE_URL) {
    const dbName = new URL(DB_URL).pathname.slice(1)
    try {
      execFileSync('createdb', ['--no-password', '-h', '127.0.0.1', dbName], { stdio: 'ignore' })
    } catch {
      // May already exist.
    }
  }
  sql = postgres(DB_URL, { prepare: false })
  db = drizzle(sql, { schema })
  await migrate(db, { migrationsFolder: MIGRATIONS })
})

beforeEach(async () => {
  await db.delete(schema.enquiryPhotos)
  await db.delete(schema.enquiries)
  await db.delete(schema.idempotencyKeys)
})

afterAll(async () => {
  await sql?.end()
})

describe('ADR-0173 · Independent Business Panel (websiteAddon: false)', () => {
  it('serves health without Redis, trims Website Add-on from OpenAPI, and enforces A01/A02/A04 contracts', async () => {
    const core = createMockCore()
    const app = buildApp({
      db,
      core,
      verifier: verifierFor(ORG_NO_SITE, PROFILE_OWNER, 'owner'),
      panelOrigin: PANEL_ORIGIN,
      webOrigin: WEB_ORIGIN,
      websiteAddon: false,
      logger: false,
    })
    try {
      const health = await app.inject('/health')
      expect(health.statusCode).toBe(200)
      expect(health.json()).toEqual({ status: 'ok', checks: { postgres: 'ok' } })

      // Legacy Website Add-on endpoints are not mounted in standalone mode.
      expect((await app.inject({ url: '/v1/sites', headers: ownerHeaders })).statusCode).toBe(404)
      expect((await app.inject({ url: '/v1/templates', headers: ownerHeaders })).statusCode).toBe(404)
      expect((await app.inject({ url: '/v1/traffic', headers: ownerHeaders })).statusCode).toBe(404)
      expect((await app.inject({ method: 'POST', url: '/public/enquiries', payload: {} })).statusCode).toBe(404)

      // OpenAPI reflects standalone Panel surface + A01/A02/A04 fixes.
      const openapi = (await app.inject('/docs/openapi.json')).json()
      expect(openapi.paths['/v1/sites']).toBeUndefined()
      expect(openapi.paths['/v1/traffic']).toBeUndefined()
      expect(openapi.paths['/public/enquiries']).toBeUndefined()
      expect(openapi.paths['/v1/enquiries'].post).toBeTruthy()
      expect(openapi.paths['/v1/intake-link'].get).toBeTruthy()
      expect(openapi.paths['/public/panel/enquiries/{key}'].post).toBeTruthy()

      const appointment = openapi.paths['/v1/jobs/{id}/schedule'].patch
      for (const name of ['X-Expected-Profile-Id', 'Idempotency-Key']) {
        expect(appointment.parameters).toContainEqual(expect.objectContaining({ name, required: true }))
      }
      expect(openapi.components.schemas.ScheduleResponse.properties.unscheduledJobs).toBeTruthy()
      // A02: schedule from/to query parameters are required.
      const scheduleParams = openapi.paths['/v1/schedule'].get.parameters as Array<{ name: string; required: boolean }>
      expect(scheduleParams.find((p) => p.name === 'from')?.required).toBe(true)
      expect(scheduleParams.find((p) => p.name === 'to')?.required).toBe(true)

      // A01: Panel write endpoints document X-Expected-Profile-Id.
      const replyParams = openapi.paths['/v1/enquiries/{id}/reply'].post.parameters as Array<{ name: string; required: boolean }>
      expect(replyParams.some((p) => p.name === 'X-Expected-Profile-Id' && p.required)).toBe(true)

      // A04: phone maxLength is 20 on Panel intake schemas.
      expect(openapi.components.schemas.CreateEnquiryBody.properties.phone.maxLength).toBe(20)
      expect(openapi.components.schemas.PublicPanelEnquiryBody.properties.phone.maxLength).toBe(20)

      // /v1/me confirms independent Panel mode with no website entitlement.
      const me = await app.inject({ url: '/v1/me', headers: ownerHeaders })
      expect(me.statusCode).toBe(200)
      expect(me.json().plan).toMatchObject({ website: false, websiteAddonEnabled: false })
    } finally {
      await app.close()
    }
  })

  it('allows only the owner to enable SMS and accepts a signed unsubscribe without login or a site', async () => {
    const url = '/v1/settings/missed-call-sms'
    const details = { enabled: false, active: false, revision: 1, timezone: 'Australia/Sydney', reason: null, oneWay: false }
    let writes = 0
    const core = createMockCore({
      async smsSettings() { return details },
      async changeSmsSettings(orgId, body, key, ctx) {
        expect([orgId, body, key, ctx.actorProfileId]).toEqual([
          ORG_NO_SITE, { enabled: true, revision: 1 }, 'save-sms', PROFILE_OWNER,
        ])
        writes++
        return { ...details, active: true, enabled: true, revision: 2 }
      },
      async unsubscribeSms(token) { expect(token).toBe('x'.repeat(90)); return { stopped: true } },
    })
    const build = (role: 'owner' | 'manager', publicIntakeEnabled = true) => buildApp({
      db, core, publicIntakeEnabled, websiteAddon: false, panelOrigin: PANEL_ORIGIN, logger: false,
      verifier: verifierFor(ORG_NO_SITE, role === 'manager' ? PROFILE_MANAGER : PROFILE_OWNER, role),
    })
    const owner = build('owner')
    const manager = build('manager')
    const disabled = build('owner', false)
    try {
      const write = { method: 'POST' as const, url, payload: { enabled: true, revision: 1 },
        headers: { ...ownerHeaders, 'idempotency-key': 'save-sms' } }
      expect((await manager.inject({ url, headers: managerHeaders })).json()).toMatchObject({ enabled: false })
      expect((await manager.inject({ ...write, headers: managerHeaders })).statusCode).toBe(403)
      expect((await owner.inject({ ...write, headers: managerHeaders })).statusCode).toBe(409)
      expect((await disabled.inject(write)).statusCode).toBe(409)
      expect((await owner.inject(write)).json()).toMatchObject({ enabled: true, revision: 2 })
      expect(writes).toBe(1)
      const post = { method: 'POST' as const, url: '/public/panel/sms/unsubscribe' }
      expect((await disabled.inject({ ...post, payload: { token: 'invalid' } })).statusCode).toBe(422)
      const stopped = await disabled.inject({ ...post, payload: { token: 'x'.repeat(90) } })
      expect(stopped.json()).toEqual({ stopped: true })
      expect(stopped.headers['cache-control']).toContain('no-store')
      const docs = (await owner.inject('/docs/openapi.json')).json()
      expect(docs.paths[post.url].post.security ?? docs.security ?? []).toEqual([])
      expect(docs.paths[url].post).toBeTruthy()
    } finally { await Promise.all([owner.close(), manager.close(), disabled.close()]) }
  })

  it('allows manual enquiry creation, F03 overview counting, F04 quote draft, and F01 customer disambiguation without any site', async () => {
    const core = createMockCore()
    const app = buildApp({
      db,
      core,
      verifier: verifierFor(ORG_NO_SITE, PROFILE_OWNER, 'owner'),
      panelOrigin: PANEL_ORIGIN,
      webOrigin: WEB_ORIGIN,
      websiteAddon: false,
      logger: false,
    })
    try {
      // Phone > 20 chars is rejected (A04).
      const tooLongPhone = await app.inject({
        method: 'POST',
        url: '/v1/enquiries',
        headers: { ...ownerHeaders, 'idempotency-key': 'manual-bad-phone' },
        payload: {
          name: 'Sam',
          phone: '+61 400 123 456 789 012',
          message: 'Leaking tap',
          kind: 'quote',
        },
      })
      expect(tooLongPhone.statusCode).toBe(422)

      // Manual enquiry works with no site record and no website entitlement.
      const created = await app.inject({
        method: 'POST',
        url: '/v1/enquiries',
        headers: { ...ownerHeaders, 'idempotency-key': 'manual-1' },
        payload: {
          name: 'Ambiguous Caller',
          phone: '0412 345 678',
          suburb: 'Paddington',
          address: '14 Given Terrace',
          message: 'Burst pipe under kitchen sink',
          kind: 'quote',
        },
      })
      expect(created.statusCode, created.body).toBe(201)
      const enquiryId = created.json().id as string
      expect(created.json().intakeChannel).toBe('panel_manual')

      // Idempotent replay returns same record without duplicating.
      const replay = await app.inject({
        method: 'POST',
        url: '/v1/enquiries',
        headers: { ...ownerHeaders, 'idempotency-key': 'manual-1' },
        payload: {
          name: 'Ambiguous Caller',
          phone: '0412 345 678',
          suburb: 'Paddington',
          address: '14 Given Terrace',
          message: 'Burst pipe under kitchen sink',
          kind: 'quote',
        },
      })
      expect(replay.statusCode).toBe(201)
      expect(replay.json().id).toBe(enquiryId)

      // Overview counts new & monthly enquiries directly from `enquiries` with websiteEnabled: false (F03).
      const overview = await app.inject({ url: '/v1/overview', headers: ownerHeaders })
      expect(overview.statusCode).toBe(200)
      expect(overview.json().native).toMatchObject({
        enquiriesNew: 1,
        enquiriesTotal: 1,
        enquiriesThisMonth: 1,
        websiteEnabled: false,
        sitesLive: 0,
      })

      // List + detail return siteId: null, intakeChannel, suburb, address.
      const list = await app.inject({ url: '/v1/enquiries', headers: ownerHeaders })
      expect(list.statusCode).toBe(200)
      expect(list.json().items).toHaveLength(1)
      expect(list.json().items[0]).toMatchObject({
        id: enquiryId,
        siteId: null,
        intakeChannel: 'panel_manual',
        suburb: 'Paddington',
        address: '14 Given Terrace',
      })

      // F04: Create real Core quote draft from enquiry and store quoteId.
      const quoted = await app.inject({
        method: 'POST',
        url: `/v1/enquiries/${enquiryId}/quote`,
        headers: { ...ownerHeaders, 'idempotency-key': 'quote-1' },
        payload: { amountCents: 12000 },
      })
      expect(quoted.statusCode, quoted.body).toBe(200)
      expect(quoted.json()).toMatchObject({
        status: 'quoted',
        quoteId: '00000000-0000-0000-0000-000000000d22',
      })

      const sentAt = new Date().toISOString()
      core.markQuoteSent = async (orgId, id, _body, key, ctx) => {
        expect(orgId).toBe(ORG_NO_SITE)
        expect(ctx.actorProfileId).toBe(PROFILE_OWNER)
        expect(key).toBe('confirm-send')
        return { id, sentAt }
      }
      const mark = await app.inject({ method: 'POST', url: `/v1/quotes/${quoted.json().quoteId}/sent`,
        headers: { ...ownerHeaders, 'idempotency-key': 'confirm-send' }, payload: { updatedAt: sentAt } })
      expect(mark.statusCode, mark.body).toBe(200)
      const later = await app.inject({ method: 'POST', url: `/v1/enquiries/${enquiryId}/reply`,
        headers: { ...ownerHeaders, 'idempotency-key': 'later-reply' }, payload: { text: 'Following up' } })
      expect(later.json().repliedAt).toBe(sentAt)
      const first = await app.inject({ url: `/v1/enquiries/${enquiryId}`, headers: ownerHeaders })
      expect(first.json()).toMatchObject({ status: 'quoted', repliedAt: sentAt })

      // The customer can accept before a dispatcher opens the Inbox again.
      const jobId = '00000000-0000-0000-0000-000000000e33'
      let appointment: string | null = null
      core.enquiryJobs = async (orgId, ids, ctx) => {
        expect(orgId).toBe(ORG_NO_SITE)
        expect(ctx.actorProfileId).toBe(PROFILE_OWNER)
        expect(ids).toEqual([enquiryId])
        return [{ enquiryId, jobId, scheduledAt: appointment, status: 'UPCOMING' }]
      }
      const waiting = await app.inject({ url: '/v1/enquiries?status=booked', headers: ownerHeaders })
      expect(waiting.json().items[0]).toMatchObject({ id: enquiryId, status: 'booked', linkedJob: { jobId, scheduledAt: null } })
      const quotesOnly = await app.inject({ url: '/v1/enquiries?status=quoted', headers: ownerHeaders })
      expect(quotesOnly.json().items).toEqual([])
      appointment = '2027-01-14T02:30:00.000Z'
      const detail = await app.inject({ url: `/v1/enquiries/${enquiryId}`, headers: ownerHeaders })
      expect(detail.json()).toMatchObject({ jobId, linkedJob: { jobId, scheduledAt: appointment } })

      const linked = await app.inject({
        method: 'POST', url: `/v1/enquiries/${enquiryId}/accept`,
        headers: { ...ownerHeaders, 'idempotency-key': 'linked-1' },
      })
      expect(linked.json().customerId).toBe(quoted.json().customerId)
      const second = await app.inject({
        method: 'POST', url: '/v1/enquiries',
        headers: { ...ownerHeaders, 'idempotency-key': 'manual-2' },
        payload: { name: 'Ambiguous Caller', phone: '0412 345 678', message: 'Another request' },
      })
      const secondId = second.json().id
      // F01: Accepting enquiry with ambiguous phone returns 409 + candidates; retrying with explicit customerId succeeds.
      const ambiguous = await app.inject({
        method: 'POST',
        url: `/v1/enquiries/${secondId}/accept`,
        headers: { ...ownerHeaders, 'idempotency-key': 'accept-1' },
      })
      expect(ambiguous.statusCode).toBe(409)
      expect(ambiguous.json().details.code).toBe('CUSTOMER_AMBIGUOUS')
      expect(ambiguous.json().details.candidates).toHaveLength(1)

      const accepted = await app.inject({
        method: 'POST',
        url: `/v1/enquiries/${secondId}/accept`,
        headers: { ...ownerHeaders, 'idempotency-key': 'accept-2' },
        payload: { customerId: '00000000-0000-0000-0000-000000000c11' },
      })
      expect(accepted.statusCode, accepted.body).toBe(200)
      expect(accepted.json()).toMatchObject({
        status: 'booked',
        customerId: '00000000-0000-0000-0000-000000000c11',
        jobId: '00000000-0000-0000-0000-000000000e33',
      })
    } finally {
      await app.close()
    }
  })

  it('imports a confirmed message once and does not create a job or send a text when opening it', async () => {
    const id = '00000000-0000-4000-8000-000000000045'
    let archived = false
    let reads = 0
    const core = createMockCore({
      async missedCalls(org, ctx) {
        expect([org, ctx.actorProfileId]).toEqual([ORG_NO_SITE, PROFILE_OWNER])
        reads++
        return { items: [{ id, name: 'Test Caller', phone: '+61491570156', message: 'Leaking tap', suburb: 'New Farm',
          preferredTime: 'Morning', confirmedAt: new Date().toISOString() }], textBackEnabled: false }
      },
      async archiveCall() { archived = true; return { id } },
      async sendSms() { throw new Error('No auto replies') },
      async createJobFromEnquiry() { throw new Error('No auto booking') },
    })
    const app = buildApp({ db, core, verifier: verifierFor(ORG_NO_SITE, PROFILE_OWNER), panelOrigin: PANEL_ORIGIN,
      websiteAddon: false, logger: false })
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await app.inject({ method: 'POST', url: `/v1/inbox/calls/${id}/enquiry`, headers: ownerHeaders })
        expect(res.json()).toEqual({ id })
      }
      expect(reads).toBe(1)
      expect(archived).toBe(true)
      const list = await app.inject({ url: '/v1/enquiries', headers: ownerHeaders })
      expect(list.json().items).toMatchObject([{ id, intakeChannel: 'missed_call', status: 'new' }])
    } finally { await app.close() }
  })

  it('stores up to four private photos once, strips metadata and rejects invalid or cross-tenant reads', async () => {
    const objects = new Map<string, Buffer>()
    const store: EnquiryPhotoStore = {
      async upload(key, photo) {
        const bytes = await cleanPhoto(photo)
        objects.set(key, bytes)
        return bytes.length
      },
      async remove(key) { objects.delete(key) },
      async read(key) { return objects.get(key)! },
      token(org, _path, until) { return org + '-' + until },
    }
    const core = createMockCore()
    const build = (org: string, profile: string) => buildApp({
      db, core, verifier: verifierFor(org, profile), panelOrigin: PANEL_ORIGIN, photoStore: store,
      websiteAddon: false, logger: false,
    })
    const app = build(ORG_NO_SITE, PROFILE_OWNER)
    const other = build(ORG_OTHER, PROFILE_OTHER)
    try {
      const { key } = await core.rotateIntakeLink!(ORG_NO_SITE, 'test', {})
      const url = `/public/panel/enquiries/${key}`
      expect((await app.inject({ url })).json().photosEnabled).toBe(true)
      const source = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'black' } }).withMetadata().png().toBuffer()
      const photo = { data: source.toString('base64'), type: 'image/png' }
      const send = (photos: typeof photo[]) => app.inject({ method: 'POST', url, payload: {
        name: 'Fixture', phone: '0412 345 678', message: 'Leak', privacyAccepted: true, idempotencyKey: 'safe-intake', photos,
      } })
      expect((await send(Array(5).fill(photo))).statusCode).toBe(422)
      expect((await send([photo, { ...photo, type: 'image/jpeg' }])).statusCode).toBe(422)
      expect(objects.size).toBe(0)
      for (let i = 0; i < 2; i++) {
        const response = await send(Array(4).fill(photo))
        expect(response.statusCode, response.body).toBe(201)
        expect(response.json()).toEqual({ status: 'received' })
      }
      expect(objects.size).toBe(4)
      const [row] = await db.select().from(schema.enquiries)
      const detail = await app.inject({ url: '/v1/enquiries/' + row.id, headers: ownerHeaders })
      expect(detail.json().photos).toHaveLength(4)
      expect(detail.body).not.toContain('r2Key')
      const view = detail.json().photos[0].url
      const image = await app.inject({ url: view, headers: ownerHeaders })
      expect(image.headers['content-type']).toBe('image/webp')
      expect((await sharp(image.rawPayload).metadata()).exif).toBeUndefined()
      expect((await other.inject({ url: view, headers: otherHeaders })).statusCode).toBe(404)
      expect((await app.inject({ url: view.replace(/until=\d+/, 'until=1'), headers: ownerHeaders })).statusCode).toBe(404)
      expect((await app.inject({ url: view })).statusCode).toBe(401)
    } finally { await app.close(); await other.close() }
  })

  it('manages shareable TradieKite intake links, accepts public requests without leaking IDs, and invalidates rotated/revoked keys', async () => {
    const core = createMockCore()
    const ownerApp = buildApp({
      db,
      core,
      verifier: verifierFor(ORG_NO_SITE, PROFILE_OWNER, 'owner'),
      panelOrigin: PANEL_ORIGIN,
      webOrigin: WEB_ORIGIN,
      websiteAddon: false,
      logger: false,
    })
    const managerApp = buildApp({
      db,
      core,
      verifier: verifierFor(ORG_NO_SITE, PROFILE_MANAGER, 'manager'),
      panelOrigin: PANEL_ORIGIN,
      webOrigin: WEB_ORIGIN,
      websiteAddon: false,
      logger: false,
    })
    const otherApp = buildApp({
      db,
      core,
      verifier: verifierFor(ORG_OTHER, PROFILE_OTHER, 'owner'),
      panelOrigin: PANEL_ORIGIN,
      webOrigin: WEB_ORIGIN,
      websiteAddon: false,
      logger: false,
    })

    try {
      // Manager cannot manage intake link (owner-only).
      expect((await managerApp.inject({ url: '/v1/intake-link', headers: managerHeaders })).statusCode).toBe(403)

      // Owner rotates to enable link v1.
      const enabled = await ownerApp.inject({
        method: 'POST',
        url: '/v1/intake-link/rotate',
        headers: { ...ownerHeaders, 'idempotency-key': 'rot-1' },
      })
      expect(enabled.statusCode, enabled.body).toBe(200)
      const keyV1 = enabled.json().key as string
      expect(enabled.json().enabled).toBe(true)
      expect(enabled.json().url).toBe(`${PANEL_ORIGIN}/request/${keyV1}`)

      // Public GET returns orgName + legal URLs without orgId/siteId.
      const info = await ownerApp.inject({ url: `/public/panel/enquiries/${keyV1}` })
      expect(info.statusCode).toBe(200)
      expect(info.json()).toEqual({
        orgName: 'Independent Plumbing Co',
        version: 1,
        privacyUrl: `${WEB_ORIGIN}/legal/privacy`,
        termsUrl: `${WEB_ORIGIN}/legal/terms`,
        photosEnabled: false,
      })
      expect(info.json().orgId).toBeUndefined()

      // Public POST without privacyAccepted fails validation.
      const missingConsent = await ownerApp.inject({
        method: 'POST',
        url: `/public/panel/enquiries/${keyV1}`,
        payload: { name: 'Casey', phone: '0411 222 333', message: 'Quote please', kind: 'quote' },
      })
      expect(missingConsent.statusCode).toBe(422)

      // Public POST succeeds without session, ignores attacker orgId/siteId, returns no record IDs.
      const submitted = await ownerApp.inject({
        method: 'POST',
        url: `/public/panel/enquiries/${keyV1}`,
        payload: {
          orgId: ORG_OTHER,
          siteId: '00000000-0000-0000-0000-000000000999',
          name: 'Casey',
          phone: '0411 222 333',
          suburb: 'Newstead',
          message: 'Need hot water system checked',
          kind: 'quote',
          privacyAccepted: true,
          idempotencyKey: 'pub-req-0001',
        },
      })
      expect(submitted.statusCode, submitted.body).toBe(201)
      expect(submitted.json()).toEqual({ status: 'received' })

      // Duplicate submission with same idempotencyKey does not create a second enquiry.
      const duplicate = await ownerApp.inject({
        method: 'POST',
        url: `/public/panel/enquiries/${keyV1}`,
        payload: {
          name: 'Casey',
          phone: '0411 222 333',
          suburb: 'Newstead',
          message: 'Need hot water system checked',
          kind: 'quote',
          privacyAccepted: true,
          idempotencyKey: 'pub-req-0001',
        },
      })
      expect(duplicate.statusCode).toBe(201)

      // Enquiry lands strictly in ORG_NO_SITE (not ORG_OTHER).
      const ownerList = await ownerApp.inject({ url: '/v1/enquiries', headers: ownerHeaders })
      expect(ownerList.json().items).toHaveLength(1)
      expect(ownerList.json().items[0]).toMatchObject({
        name: 'Casey',
        suburb: 'Newstead',
        siteId: null,
        intakeChannel: 'panel_link',
      })
      const otherList = await otherApp.inject({ url: '/v1/enquiries', headers: otherHeaders })
      expect(otherList.json().items).toHaveLength(0)

      // Rotating invalidates keyV1 immediately.
      const rotated = await ownerApp.inject({
        method: 'POST',
        url: '/v1/intake-link/rotate',
        headers: { ...ownerHeaders, 'idempotency-key': 'rot-2' },
      })
      const keyV2 = rotated.json().key as string
      expect(keyV2).not.toBe(keyV1)
      expect((await ownerApp.inject({ url: `/public/panel/enquiries/${keyV1}` })).statusCode).toBe(404)
      expect((await ownerApp.inject({ url: `/public/panel/enquiries/${keyV2}` })).statusCode).toBe(200)

      // Revoking disables keyV2 immediately while preserving existing enquiries.
      const revoked = await ownerApp.inject({
        method: 'POST',
        url: '/v1/intake-link/revoke',
        headers: { ...ownerHeaders, 'idempotency-key': 'rev-1' },
      })
      expect(revoked.statusCode).toBe(200)
      expect(revoked.json().enabled).toBe(false)
      expect(revoked.json().url).toBeNull()
      expect((await ownerApp.inject({ url: `/public/panel/enquiries/${keyV2}` })).statusCode).toBe(404)
      expect((await ownerApp.inject({ url: '/v1/enquiries', headers: ownerHeaders })).json().items).toHaveLength(1)
    } finally {
      await Promise.all([ownerApp.close(), managerApp.close(), otherApp.close()])
    }
  })

  it('preserves enquiries and enquiry_photos with site_id = NULL when a legacy site is deleted', async () => {
    await db.insert(schema.templates).values({
      id: 'clean-ind',
      name: 'Clean',
      tier: 'free',
      status: 'live',
      trades: [],
      priceCents: 0,
      presetVersion: 1,
      preset: {
        templateId: 'clean-ind',
        sections: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        theme: { brandColor: '#1f6feb', buttonShape: 'rounded', stickyCallBar: true },
      },
    }).onConflictDoNothing()

    const [site] = await db.insert(schema.sites).values({
      orgId: ORG_NO_SITE,
      slug: `legacy-del-${Date.now().toString(36).slice(-6)}`,
      templateId: 'clean-ind',
      draft: {
        schemaVersion: 2,
        slug: 'legacy-del',
        templateId: 'clean-ind',
        layout: [{ id: 'hero', type: 'hero', variant: 'clean', hidden: false }],
        themeOverrides: {},
        content: {},
      },
    }).returning({ id: schema.sites.id })

    const [enq] = await db.insert(schema.enquiries).values({
      orgId: ORG_NO_SITE,
      siteId: site.id,
      intakeChannel: 'website',
      name: 'Legacy Customer',
      phone: '0400 111 222',
      message: 'Keep my history when site is removed',
      kind: 'quote',
    }).returning({ id: schema.enquiries.id })

    await db.insert(schema.enquiryPhotos).values({
      orgId: ORG_NO_SITE,
      enquiryId: enq.id,
      r2Key: `enquiries/${ORG_NO_SITE}/${enq.id}/photo1.jpg`,
      bytes: 2048n,
    })

    // Delete the site: ON DELETE SET NULL (site_id) must preserve both enquiry and its photos.
    await db.delete(schema.sites).where(eq(schema.sites.id, site.id))

    const [preserved] = await db.select().from(schema.enquiries).where(eq(schema.enquiries.id, enq.id))
    expect(preserved).toBeTruthy()
    expect(preserved.orgId).toBe(ORG_NO_SITE)
    expect(preserved.siteId).toBeNull()
    expect(preserved.intakeChannel).toBe('website')

    const photos = await db.select().from(schema.enquiryPhotos).where(eq(schema.enquiryPhotos.enquiryId, enq.id))
    expect(photos).toHaveLength(1)
  })
})
