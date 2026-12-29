import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { memory, otpBudget, sendSms, selectTradie, updateTradie } = vi.hoisted(() => ({
  memory: { user: [] as any[], account: [] as any[], verification: [] as any[], session: [] as any[] },
  otpBudget: vi.fn(),
  sendSms: vi.fn(),
  selectTradie: vi.fn(),
  updateTradie: vi.fn(),
}))

vi.mock('../../src/config/env', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/config/env')>()
  return {
    ...real,
    env: {
      ...real.env,
      NODE_ENV: 'development',
      AUTH_DEV_MOCK: '1',
    },
  }
})

vi.mock('better-auth/adapters/drizzle', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory')
  return { drizzleAdapter: () => memoryAdapter(memory) }
})

vi.mock('../../src/config/db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: selectTradie }) }) }),
    update: () => ({ set: () => ({ where: updateTradie }) }),
    insert: () => ({ values: () => ({ onConflictDoNothing: async () => {} }) }),
  },
}))

vi.mock('../../src/utils/redis', () => ({ redis: { status: 'ready', eval: otpBudget, del: async () => 0 } }))
vi.mock('../../src/services/session-profile.service', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/services/session-profile.service')>()
  return {
    ...real,
    resolveSessionProfile: async () => ({
      activeProfile: { id: 'profile-test', orgId: '75e989c5-d401-45de-87b0-b05d935d9af9', role: 'owner' },
      changed: false,
    }),
  }
})
vi.mock('../../src/services/sms.service', () => ({ sendOtpSms: sendSms }))
vi.mock('../../src/config/firebase', () => ({ firestore: {}, fcm: {}, firebaseAdmin: {} }))

import { buildApp } from '../../src/app'

const sampleTradie = { id: 'tradie-dev', firstName: 'Liam', onboardingStatus: 'PHONE_VERIFIED', isActive: true }

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApp()
})

afterAll(async () => {
  await app.close()
})

beforeEach(() => {
  vi.resetAllMocks()
  Object.values(memory).forEach((table) => table.splice(0))
  selectTradie.mockResolvedValue([sampleTradie])
  otpBudget.mockResolvedValue(0)
  sendSms.mockResolvedValue(undefined)
})

describe('Development default OTP (ADR-0079)', () => {
  it('allows any AU mobile number to verify with 000000 across Web Better Auth routes without sending SMS', async () => {
    const webPhone = '0413 100 101'
    const sendRes = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/send-otp',
      remoteAddress: '192.0.2.10',
      payload: { phoneNumber: webPhone },
    })
    expect(sendRes.statusCode).toBe(200)
    expect(sendSms).not.toHaveBeenCalled()
    expect(memory.verification).toHaveLength(1)

    const wrongRes = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/verify',
      payload: { phoneNumber: webPhone, code: '111111' },
    })
    expect(wrongRes.statusCode).toBe(400)
    expect(memory.session).toHaveLength(0)

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/verify',
      payload: { phoneNumber: webPhone, code: '000000' },
    })
    expect(okRes.statusCode).toBe(200)
    expect(memory.user).toHaveLength(1)
    expect(memory.session).toHaveLength(1)
    expect(memory.verification).toHaveLength(0)
  })

  it('allows any AU mobile number to verify with 000000 across Mobile /auth/otp/* routes', async () => {
    const mobilePhone = '0499 888 777'
    const sendRes = await app.inject({
      method: 'POST',
      url: '/auth/otp/send',
      remoteAddress: '192.0.2.11',
      payload: { phone: mobilePhone },
    })
    expect(sendRes.statusCode).toBe(200)
    expect(sendSms).not.toHaveBeenCalled()

    const okRes = await app.inject({
      method: 'POST',
      url: '/auth/otp/verify',
      payload: { phone: mobilePhone, otp: '000000' },
    })
    expect(okRes.statusCode).toBe(200)
    expect(okRes.json().data.access_token).toEqual(expect.any(String))
    expect(okRes.json().data.access_token).not.toBe('mock-token-new')
  })

  it('rejects 000000 when no active verification exists or when expired, and still rejects invalid numbers', async () => {
    const noSend = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/verify',
      payload: { phoneNumber: '+61413100105', code: '000000' },
    })
    expect(noSend.statusCode).toBe(400)

    await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/send-otp',
      remoteAddress: '192.0.2.12',
      payload: { phoneNumber: '+61413100106' },
    })
    memory.verification[0].expiresAt = new Date(Date.now() - 1000)
    const expired = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/verify',
      payload: { phoneNumber: '+61413100106', code: '000000' },
    })
    expect(expired.statusCode).toBe(400)

    const badNumber = await app.inject({
      method: 'POST',
      url: '/api/auth/phone-number/send-otp',
      remoteAddress: '192.0.2.13',
      payload: { phoneNumber: '+12025550123' },
    })
    expect(badNumber.statusCode).toBe(400)
  })
})
