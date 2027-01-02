import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const runtime = process.env.CORE_RUNTIME_TEST_DATABASE_URL
describe.skipIf(!runtime)('public directory under the Core runtime role', () => {
  let app: FastifyInstance
  beforeAll(async () => {
    const url = new URL(runtime!)
    if (url.hostname !== '127.0.0.1' || url.username !== 'tm_core_api_fixture')
      throw new Error('Use a disposable loopback runtime fixture.')
    vi.stubEnv('DATABASE_URL', runtime!)
    const { assertCoreRole } = await import('../../src/config/db')
    await assertCoreRole('tm_core_runtime')
    const { buildApp } = await import('../../src/app')
    app = await buildApp()
  })
  afterAll(async () => {
    await app?.close()
    vi.unstubAllEnvs()
  })

  async function account(onboarded = false) {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/email/register',
      payload: {
        email: `${randomUUID()}@example.test`,
        password: 'FixturePassword123!',
        first_name: 'Directory',
        last_name: 'Test',
        trade_type: 'PLUMBER',
      },
    })
    expect(response.statusCode, response.body).toBe(201)
    if (onboarded) {
      const { db } = await import('../../src/config/db')
      const { tradies } = await import('../../src/db/schema/tradies')
      const { eq } = await import('drizzle-orm')
      await db
        .update(tradies)
        .set({ isOnboarded: true })
        .where(eq(tradies.id, response.json().data.tradie_id))
    }
    return { authorization: `Bearer ${response.json().data.access_token}` }
  }

  it('publishes only the owner, protects hidden rates and removes both public reads on opt-out', async () => {
    const a = await account()
    const b = await account()
    const slug = `directory-${randomUUID()}`
    const settings = '/tradies/profile/public'
    const patch = (headers: typeof a, payload: Record<string, unknown>) =>
      app.inject({ method: 'PATCH', url: settings, headers, payload })
    const search = '/api/v1/public/tradies?trade=PLUMBER&suburb=' + slug
    expect((await patch(a, { enabled: true, slug })).statusCode).toBe(422)
    expect(
      (
        await patch(a, {
          enabled: true,
          slug,
          businessName: slug,
          serviceSuburbs: ['Paddington'],
          hourlyRateCents: 9800,
          hourlyRatePublic: false,
          serviceAreaLat: -27.46,
          serviceAreaLng: 153.0,
        })
      ).statusCode,
    ).toBe(200)
    const ownerSettings = await app.inject({ url: settings, headers: a })
    expect(ownerSettings.json().data.hourlyRateCents).toBe(9800)
    expect((await patch(b, { slug, enabled: true, serviceSuburbs: ['Paddington'] })).statusCode).toBe(409)
    const get = async (url: string) => {
      const res = await app.inject({ url })
      expect(res.statusCode, res.body).toBe(200)
      return res.json().data
    }
    const detail = '/public/profiles/' + slug
    const directory = await get(search)
    expect(directory.total).toBe(1)
    for (const item of [directory.items[0], await get(detail)]) {
      expect(item).toMatchObject({ slug, hourlyRateCents: null, location: { lat: -27.46, lng: 153.0 } })
      for (const key of [
        'email',
        'phone',
        'abn',
        'authUserId',
        'stripeConnectAccountId',
        'fcmToken',
        'twilioNumber',
      ])
        expect(item).not.toHaveProperty(key)
    }
    expect((await get(search + '&lat=-27.46&lng=153&sort=distance')).items[0].distanceKm).toBeCloseTo(0, 2)
    expect((await get(search + '&lat=-34&lng=151')).items).toHaveLength(0)
    expect(
      (await patch(a, { hourlyRatePublic: true, serviceAreaLat: null, serviceAreaLng: null })).statusCode,
    ).toBe(200)
    expect((await get(search)).items[0]).toMatchObject({ hourlyRateCents: 9800, location: null })
    expect((await get(search + '&lat=-27.46&lng=153')).items).toHaveLength(0)
    expect((await patch(b, { enabled: false })).statusCode).toBe(200)
    expect((await get(search)).total).toBe(1)
    expect((await patch(a, { enabled: false })).statusCode).toBe(200)
    expect((await get(search)).total).toBe(0)
    expect((await app.inject({ url: detail })).statusCode).toBe(404)

    const { db } = await import('../../src/config/db')
    const { tradies } = await import('../../src/db/schema/tradies')
    const { eq } = await import('drizzle-orm')
    const fixture = eq(tradies.publicProfileSlug, slug)
    await db.update(tradies).set({ publicProfileEnabled: true, isActive: false }).where(fixture)
    expect((await get(search)).total).toBe(0)
    expect((await app.inject({ url: detail })).statusCode).toBe(404)
    await db.update(tradies).set({ isActive: true, deletedAt: new Date() }).where(fixture)
    expect((await get(search)).total).toBe(0)
    expect((await app.inject({ url: detail })).statusCode).toBe(404)
  })

  it('checks only opted-in personal schedules and ranks specialties and approximate proximity', async () => {
    const { db } = await import('../../src/config/db')
    const { and, eq } = await import('drizzle-orm')
    const { withTenant } = await import('@tradiemate/contracts/tenant-db')
    const { organisations } = await import('../../src/db/schema/teams')
    const { customers } = await import('../../src/db/schema/customers')
    const { jobs } = await import('../../src/db/schema/jobs')
    const { fromZonedTime, formatInTimeZone } = await import('date-fns-tz')
    const a = await account(true)
    const b = await account(true)
    const suburb = 'Test ' + randomUUID()
    const url = '/tradies/profile/public'
    const patch = (headers: typeof a, payload: Record<string, unknown>) =>
      app.inject({ method: 'PATCH', url, headers, payload })
    const prefs = { trade: 'PLUMBER', suburb, priority: 'callout', urgency: 'tomorrow', emergency: false }
    const post = (extra = {}) =>
      app.inject({ method: 'POST', url: '/public/tradies/match', payload: { ...prefs, ...extra } })
    const get = async (extra = {}) => {
      const r = await post(extra)
      expect(r.statusCode, r.body).toBe(200)
      expect(r.body).not.toMatch(
        /matchHours|busyUntil|timezone|scheduledAt|estimatedDuration|orgId|private fixture|08:00/,
      )
      return r.json().data.items
    }
    const slug = 'smart-' + randomUUID()
    const initial = await patch(a, {
      slug,
      enabled: true,
      serviceSuburbs: [suburb],
      calloutFeeCents: 5000,
      serviceAreaLat: -27.45,
      serviceAreaLng: 153.01,
      tradeSpecialties: ['Blocked drains'],
    })
    expect(initial.statusCode, initial.body).toBe(200)
    const { matchTimezone: timezone, matchHours, specialtyOptions } = initial.json().data
    expect(matchHours).toBeNull()
    expect(specialtyOptions).toContain('Blocked drains')
    expect(timezone).toBe('Australia/Brisbane')
    const setting = {
      timezone,
      days: Object.fromEntries(
        ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((k) => [k, '08:00-12:00']),
      ),
    }
    const other = await patch(b, {
      slug: 'other-' + randomUUID(),
      enabled: true,
      serviceSuburbs: [suburb],
      calloutFeeCents: 0,
    })
    expect(other.statusCode).toBe(200)
    const morning = { window: 'morning' }
    expect((await get(morning)).map((x: { timeFit: string }) => x.timeFit)).toEqual(['unknown', 'unknown'])
    expect((await get({ specialty: 'Blocked drains' }))[0]).toMatchObject({
      slug,
      reasonCodes: expect.arrayContaining(['SPECIALTY']),
    })
    const nearest = await get({ priority: 'closest', origin: { lat: -27.450002, lng: 153.010001 } })
    expect(nearest[0]).toMatchObject({ slug, distanceKm: 0 })
    expect(nearest[1].distanceKm).toBeNull()
    for (const extra of [
      { window: 'noon' },
      { urgency: 'week', window: 'any' },
      { origin: { lat: -30 } },
      { origin: { lat: 20, lng: 153 } },
      { specialty: 'Switchboards' },
    ]) {
      expect((await post(extra)).statusCode).toBe(422)
    }
    expect((await patch(a, { tradeSpecialties: ['Switchboards'] })).statusCode).toBe(422)
    expect((await patch(a, { matchHours: { ...setting, timezone: 'Australia/Perth' } })).statusCode).toBe(422)
    expect((await patch(a, { matchHours: setting })).statusCode).toBe(200)
    expect((await patch(a, { availableNow: false })).json().data).toMatchObject({
      matchHours: setting,
      tradeSpecialties: ['Blocked drains'],
    })
    expect((await app.inject({ url, headers: b })).json().data.matchHours).toBeNull()
    expect((await get())[1].timeFit).toBe('unknown')
    expect((await get(morning))[0]).toMatchObject({ slug, timeFit: 'possible' })
    expect((await get({ window: 'afternoon' }))[1]).toMatchObject({ slug, timeFit: 'unknown' })
    const profile = await app.inject({ url: '/public/profiles/' + slug })
    expect(profile.body).not.toMatch(/matchHours|timezone|08:00/)
    const id = profile.json().data.id
    const [org] = await db
      .select()
      .from(organisations)
      .where(and(eq(organisations.ownerId, id), eq(organisations.kind, 'personal')))
    const date = new Date(formatInTimeZone(new Date(), timezone, 'yyyy-MM-dd') + 'T00:00Z')
    date.setUTCDate(date.getUTCDate() + 1)
    const start = fromZonedTime(date.toISOString().slice(0, 10) + 'T08:00', timezone)
    // A busy business calendar for the same account must not affect its personal listing.
    const [business] = await db
      .insert(organisations)
      .values({ ownerId: id, kind: 'business', name: 'Private business' })
      .returning()
    await withTenant(business.id, async () => {
      const [customer] = await db
        .insert(customers)
        .values({ orgId: business.id, tradieId: id, name: 'private fixture', phone: '+61412345679' })
        .returning()
      await db
        .insert(jobs)
        .values({
          orgId: business.id,
          tradieId: id,
          customerId: customer.id,
          title: 'private fixture',
          scheduledAt: start,
          estimatedDurationMin: 240,
        })
    })
    expect((await get(morning))[0]).toMatchObject({ slug, timeFit: 'possible' })
    expect((await patch(b, { id, matchHours: setting })).statusCode).toBe(422)
    const job = await withTenant(org.id, async () => {
      const [customer] = await db
        .insert(customers)
        .values({ orgId: org.id, tradieId: id, name: 'private fixture', phone: '+61412345678' })
        .returning()
      const [blocked] = await db
        .insert(jobs)
        .values({
          orgId: org.id,
          tradieId: id,
          customerId: customer.id,
          title: 'private fixture',
          scheduledAt: start,
          estimatedDurationMin: 240,
        })
        .returning()
      return blocked
    })
    expect((await get(morning))[1]).toMatchObject({ slug, timeFit: 'unknown' })
    await withTenant(org.id, async () => {
      await db.update(jobs).set({ status: 'CANCELLED' }).where(eq(jobs.id, job.id))
    })
    expect((await get(morning))[0].timeFit).toBe('possible')
    try {
      vi.stubEnv('SMART_MATCH_ADVANCED_ENABLED', 'false')
      expect(await get({ ...morning, specialty: 'Blocked drains' })).toEqual(await get())
    } finally {
      vi.stubEnv('SMART_MATCH_ADVANCED_ENABLED', 'true')
    }
    expect((await patch(a, { matchHours: null })).json().data.matchHours).toBeNull()
    expect((await get(morning))[1].timeFit).toBe('unknown')
  })

  it('ranks the full eligible area, keeps zero distinct from unknown and ignores private rates', async () => {
    const { db } = await import('../../src/config/db')
    const { tradies } = await import('../../src/db/schema/tradies')
    const { eq } = await import('drizzle-orm')
    const prefix = 'area-' + randomUUID().slice(0, 8)
    const area = prefix + ' North'
    const rows = Array.from({ length: 56 }, (_, i) => ({
      id: randomUUID(),
      authUserId: randomUUID(),
      firstName: 'Match',
      lastName: 'Test',
      tradeType: 'PLUMBER' as const,
      isOnboarded: true,
      publicProfileEnabled: true,
      publicProfileSlug: prefix + '-' + String(i).padStart(2, '0'),
      businessName: area,
      serviceSuburbs: [area + ' QLD 4065'],
      availableNow: true,
      emergencyCallouts: true,
      hourlyRatePublic: false,
      hourlyRateCents: 7392,
      calloutFeeCents: i === 55 ? 0 : i === 54 ? 6500 : null,
      avgRating: i === 53 ? '4.90' : '5.00',
      totalReviews: i === 53 ? 7 : 0,
    }))
    await db.insert(tradies).values(rows)
    const prefs = {
      trade: 'PLUMBER',
      suburb: prefix + '  NORTH, qld 4065',
      emergency: true,
      urgency: 'today',
      priority: 'callout',
    }
    const post = (changes = {}) =>
      app.inject({
        method: 'POST',
        url: '/public/tradies/match',
        payload: { ...prefs, ...changes },
      })
    const matches = async (changes = {}) => {
      const res = await post(changes)
      expect(res.statusCode, res.body).toBe(200)
      expect(res.headers['cache-control']).toBe('no-store')
      return res.json().data.items as Array<{ id: string }>
    }
    const update = (i: number, patch: Partial<typeof tradies.$inferInsert>) =>
      db.update(tradies).set(patch).where(eq(tradies.id, rows[i].id))
    const { privateHours } = await import('../../src/services/match-settings')
    const { inArray } = await import('drizzle-orm')
    const hours = {
      timezone: 'Australia/Brisbane',
      days: Object.fromEntries(
        ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((key) => [key, '08:00-12:00']),
      ),
    }
    const byTomorrow = { emergency: false, urgency: 'tomorrow', window: 'morning' }
    // With fees, reviews and slug as in this fixture, indexes 4 and 5 are candidates 8 and 9.
    await db.update(privateHours).set({ hours }).where(eq(privateHours.id, rows[5].id))
    expect((await matches(byTomorrow))[0].id).toBe(rows[55].id)
    await db.update(privateHours).set({ hours }).where(eq(privateHours.id, rows[4].id))
    expect((await matches(byTomorrow))[0].id).toBe(rows[4].id)
    await db
      .update(privateHours)
      .set({ hours: null })
      .where(inArray(privateHours.id, [rows[4].id, rows[5].id]))
    const ranked = await matches()
    expect(ranked.map((r) => r.id)).toEqual([55, 54, 53, 0].map((i) => rows[i].id))
    expect(ranked[0]).toMatchObject({
      hourlyRateCents: null,
      calloutFeeCents: 0,
      reasonCodes: ['TRADE', 'SUBURB_NAME', 'EMERGENCY', 'AVAILABLE_NOW', 'CALLOUT'],
    })
    expect(ranked[0]).not.toHaveProperty('phone')
    await update(55, { hourlyRateCents: 1 })
    expect(await matches()).toEqual(ranked)
    expect((await matches({ priority: 'rating' }))[0].id).toBe(rows[53].id)
    expect(await matches({ suburb: area })).toEqual(ranked)
    expect((await post({ suburb: '%' })).statusCode).toBe(422)
    for (const suburb of [prefix, area + ' NSW', area + ' 4000']) {
      expect(await matches({ suburb })).toEqual([])
    }
    expect(await matches({ trade: 'ELECTRICIAN' })).toEqual([])
    expect((await post({ description: 'private' })).statusCode).toBe(422)
    expect((await post({ emergency: false, priority: 'availability', urgency: 'week' })).statusCode).toBe(422)
    await update(55, { availableNow: false, serviceSuburbs: [area] })
    expect((await matches())[0].id).toBe(rows[54].id)
    expect((await matches({ urgency: 'tomorrow', emergency: false }))[0].id).toBe(rows[55].id)
    await update(55, { availableNow: true, emergencyCallouts: false })
    await update(54, { serviceSuburbs: ['Elsewhere'] })
    await update(53, { publicProfileEnabled: false })
    await update(0, { isOnboarded: false })
    await update(1, { deletedAt: new Date() })
    await update(2, { isActive: false })
    expect((await matches())[0].id).toBe(rows[3].id)
  })

  it('commits one private draft and inbox item, then records only one decision across devices', async () => {
    const { db } = await import('../../src/config/db')
    const { eq } = await import('drizzle-orm')
    const { tradies } = await import('../../src/db/schema/tradies')
    const { tradeDocuments } = await import('../../src/db/schema/documents')
    const { NotificationService } = await import('../../src/services/notification.service')
    const push = vi.spyOn(NotificationService, 'pushStored').mockResolvedValue({ sent: 0 })
    const owner = await account()
    const other = await account(true)
    const slug = `requests-${randomUUID()}`
    const suburb = 'Bardon ' + slug
    const publish = await app.inject({
      method: 'PATCH',
      url: '/tradies/profile/public',
      headers: owner,
      payload: { slug, enabled: true, serviceSuburbs: [suburb] },
    })
    expect(publish.statusCode).toBe(200)
    const profilePath = '/public/profiles/' + slug
    const profile = async () => (await app.inject({ url: profilePath })).json().data
    const matched = async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/public/tradies/match',
        payload: { trade: 'PLUMBER', suburb, urgency: 'today', emergency: false, priority: 'availability' },
      })
      expect(res.statusCode, res.body).toBe(200)
      return res.json().data.items.find((row: { slug: string }) => row.slug === slug)
    }
    const profileId = (await profile()).id
    expect((await profile()).acceptsRequests).toBe(false)
    expect(await matched()).toBeUndefined()
    await db.update(tradies).set({ isOnboarded: true }).where(eq(tradies.id, profileId))
    expect((await profile()).acceptsRequests).toBe(true)
    expect(await matched()).toMatchObject({ id: profileId, slug })
    const payload = {
      profileId,
      name: 'Test Contact',
      phone: '0412 345 678',
      description: 'Kitchen tap leak',
      preferredTime: 'Friday',
      suburb,
      consent: true,
    }
    const send = (key: string, changes: Record<string, unknown> = {}) =>
      app.inject({
        method: 'POST',
        url: profilePath + '/requests',
        headers: { 'idempotency-key': key },
        payload: { ...payload, ...changes },
      })
    const inbox = async (headers: typeof owner) => {
      const result = await app.inject({ url: '/notifications', headers })
      expect(result.statusCode, result.body).toBe(200)
      return result
        .json()
        .data.notifications.filter((n: { data?: { kind?: string } }) => n.data?.kind === 'PUBLIC_REQUEST')
    }
    expect((await send(randomUUID(), { consent: false })).statusCode).toBe(422)
    expect((await send(randomUUID(), { profileId: randomUUID() })).statusCode).toBe(404)
    const key = randomUUID()
    const [a, b] = await Promise.all([send(key), send(key)])
    expect(a.statusCode, a.body).toBe(200)
    expect(a.json().data).toEqual({ reference: expect.any(String) })
    expect(b.json()).toEqual(a.json())
    expect((await send(key, { name: 'Another person' })).statusCode).toBe(409)
    expect(push).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(push.mock.calls)).not.toContain('Kitchen tap')
    const requests = await inbox(owner)
    expect(requests).toHaveLength(1)
    expect(await inbox(other)).toEqual([])
    const jobId = requests[0].data.jobId
    const view = async (id: string) => (await app.inject({ url: '/jobs/' + id, headers: owner })).json().data
    expect(await view(jobId)).toMatchObject({
      status: 'DRAFT',
      customerName: 'Test Contact',
      customerPhone: '+61412345678',
      description: expect.stringContaining('Friday'),
      scheduledAt: null,
      trackingToken: null,
    })
    const decide = (id: string, decision: string, headers = owner) =>
      app.inject({
        method: 'PATCH',
        url: `/jobs/${id}/request-decision`,
        headers,
        payload: { decision },
      })
    const forbidden = await decide(jobId, 'ACCEPTED', other)
    expect(forbidden.statusCode).toBe(404)
    expect((await app.inject({ url: '/jobs/' + jobId, headers: other })).statusCode).toBe(404)
    const acting = (await app.inject({ url: '/auth/me', headers: owner })).json().data.activeProfile
    const command = () => ({ ...owner, 'x-expected-profile-id': acting.id, 'idempotency-key': randomUUID() })
    const generic = await app.inject({
      method: 'PATCH',
      url: '/jobs/' + jobId + '/status',
      headers: command(),
      payload: { status: 'UPCOMING', expectedVersion: 1 },
    })
    expect(generic.statusCode).toBe(409)
    const list = await app.inject({ url: '/jobs?status=DRAFT', headers: owner })
    expect(list.json().data.jobs).toHaveLength(1)
    const [yes, no] = await Promise.all([decide(jobId, 'ACCEPTED'), decide(jobId, 'DECLINED')])
    expect([yes.statusCode, no.statusCode].sort()).toEqual([200, 409])
    const accepted = yes.statusCode === 200
    const winner = accepted ? 'ACCEPTED' : 'DECLINED'
    expect((await inbox(owner))[0]).toMatchObject({ isRead: true, data: { decision: winner } })
    expect((await decide(jobId, winner)).statusCode).toBe(200)
    expect((await view(jobId)).status).toBe(accepted ? 'UPCOMING' : 'CANCELLED')
    const next = await send(randomUUID())
    const nextItem = (await inbox(owner)).find(
      (item: { id: string }) => item.id === next.json().data.reference,
    )
    expect((await decide(nextItem.data.jobId, accepted ? 'DECLINED' : 'ACCEPTED')).statusCode).toBe(200)
    expect((await view(nextItem.data.jobId)).status).toBe(accepted ? 'CANCELLED' : 'UPCOMING')

    const approvedId = accepted ? jobId : nextItem.data.jobId
    const requestJob = await view(approvedId)
    const start = async () => app.inject({
      method: 'PATCH', url: '/jobs/' + approvedId + '/status', headers: command(),
      payload: { status: 'IN_PROGRESS', expectedVersion: (await view(approvedId)).version },
    })
    expect((await start()).statusCode).toBe(409)
    const scheduledAt = new Date(Date.now() + 86_400_000).toISOString()
    const schedule = (address: string, headers = owner) => app.inject({
      method: 'PATCH', url: '/jobs/' + approvedId + '/schedule', headers,
      payload: { address, scheduledAt, estimatedDurationMin: 75, expectedVersion: requestJob.version },
    })
    const { MapboxService } = await import('../../src/services/mapbox.service')
    const pin = vi.spyOn(MapboxService, 'geocodeAddress').mockResolvedValue({
      formattedAddress: '1 Example Street, Bardon', latitude: -27.47, longitude: 153.01, confidence: 98,
    })
    try {
      expect((await schedule('10 Example Street, Bardon', other)).statusCode).toBe(404)
      expect((await schedule(suburb)).statusCode).toBe(422)
      expect(pin).not.toHaveBeenCalled()
      const address = '1 Example Street, Bardon'
      const confirmed = await schedule(address)
      expect(confirmed.statusCode, confirmed.body).toBe(200)
      expect(await view(approvedId)).toMatchObject({
        address, scheduledAt, estimatedDurationMin: 75, version: requestJob.version + 1,
      })
      expect(pin).toHaveBeenCalledWith(address)
      expect((await schedule(address)).statusCode).toBe(200)
      expect((await schedule('Another address, Bardon')).statusCode).toBe(409)
      expect((await start()).statusCode).toBe(200)
    } finally {
      pin.mockRestore()
    }

    await db.insert(tradeDocuments).values({ tradieId: profileId, docType: 'WHITE_CARD', status: 'EXPIRED' })
    expect((await profile()).acceptsRequests).toBe(false)
    expect(await matched()).toBeUndefined()
    expect((await send(randomUUID())).statusCode).toBe(409)
    await db.insert(tradeDocuments).values([
      {
        tradieId: profileId,
        docType: 'WHITE_CARD',
        status: 'VERIFIED',
        expiresAt: new Date(Date.now() + 86400000),
      },
      { tradieId: profileId, docType: 'POLICE_CHECK', status: 'EXPIRED' },
    ])
    expect((await profile()).acceptsRequests).toBe(true)
    expect(await matched()).toMatchObject({ id: profileId, slug })
    await app.inject({
      method: 'PATCH',
      url: '/tradies/profile/public',
      headers: owner,
      payload: { enabled: false },
    })
    expect((await send(randomUUID())).statusCode).toBe(404)
    expect(await inbox(owner)).toHaveLength(2)
    const finalList = await app.inject({ url: '/jobs', headers: owner })
    expect(finalList.json().data.jobs).toHaveLength(2)
    push.mockRestore()
  })
})
