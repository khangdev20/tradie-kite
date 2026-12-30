import { afterEach, describe, expect, it, vi } from 'vitest'
import { signPayload, type CoreEvent } from '@tradiemate/contracts'
import { eventsRoutes, type EventsRouteOptions } from '../routes/events'
import Fastify from 'fastify'

const SECRET = 'a'.repeat(48)
const ORG = '00000000-0000-0000-0000-0000000000cc'

function event(): CoreEvent {
  return {
    id: '88888888-8888-8888-8888-888888888888',
    type: 'entitlements.changed', orgId: ORG, version: 1,
    occurredAt: new Date().toISOString(), flags: { website: true },
  } as CoreEvent
}

function appWithFakeQueue() {
  const app = Fastify({ logger: false })
  const add = vi.fn<EventsRouteOptions['applyEvent']['add']>()
  app.register(eventsRoutes, {
    applyEvent: { add },
    webhookSecret: SECRET,
  })
  return { app, add }
}

afterEach(() => vi.restoreAllMocks())

describe('POST /events/core', () => {
  it('401 khi chữ ký sai, không enqueue', async () => {
    const { app, add } = appWithFakeQueue()
    const raw = JSON.stringify(event())
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json', 'x-tradiemate-signature': 'sha256=deadbeef' },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(401)
    expect(add).not.toHaveBeenCalled()
  })

  it('200 và enqueue khi chữ ký đúng', async () => {
    const { app, add } = appWithFakeQueue()
    const input = event()
    const raw = JSON.stringify(input)
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json', 'x-tradiemate-signature': signPayload(raw, SECRET) },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(200)
    expect(add).toHaveBeenCalledTimes(1)
    expect(add).toHaveBeenCalledWith('core-event', { kind: 'core-event', raw: input }, expect.objectContaining({
      jobId: input.id, attempts: 6, backoff: { type: 'exponential', delay: 10_000 },
    }))
  })

  it('401 khi thiếu chữ ký', async () => {
    const { app, add } = appWithFakeQueue()
    const raw = JSON.stringify(event())
    const res = await app.inject({
      method: 'POST', url: '/events/core',
      headers: { 'content-type': 'application/json' },
      payload: raw,
    })
    await app.close()
    expect(res.statusCode).toBe(401)
    expect(add).not.toHaveBeenCalled()
  })
})
