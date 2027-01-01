import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const twilioCreate = vi.hoisted(() => vi.fn(async () => ({ sid: 'SM_TEST_123' })))

// PostgreSQL suppression and cross-profile behaviour are covered with restricted integration fixtures.
vi.mock('../../src/services/sms/preferences', () => ({ assertPanelSmsAllowed: vi.fn() }))

vi.mock('twilio', () => ({
  default: vi.fn(() => ({
    messages: { create: twilioCreate },
  })),
}))

vi.mock('../../src/utils/redis', () => {
  const store = new Map<string, string>()
  return {
    redis: {
      status: 'ready',
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value)
        return 'OK'
      }),
      eval: vi.fn(async () => 0),
      __store: store,
    },
  }
})

vi.mock('../../src/config/env', () => ({
  env: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-at-least-32-characters',
  },
}))

describe('sendTransactionalSms', () => {
  beforeEach(() => {
    vi.resetModules()
    process.env.TWILIO_ACCOUNT_SID = ''
    process.env.TWILIO_AUTH_TOKEN = ''
    process.env.TWILIO_FROM_NUMBER = '+61400000000'
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('returns a test message id when Twilio is not configured in test', async () => {
    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    const result = await sendTransactionalSms({
      orgId: '00000000-0000-0000-0000-0000000000aa',
      to: '+61412345678',
      body: 'Thanks for your enquiry',
      purpose: 'enquiry_reply',
      timezone: 'Australia/Brisbane',
    })
    expect(result.messageId).toMatch(/^test-/)
  })

  it('keeps transactional sends local when CI supplies webhook credentials', async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC' + '0'.repeat(32)
    vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2027-01-01T00:00:00Z'))
    process.env.TWILIO_AUTH_TOKEN = 'fixture'
    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    const result = await sendTransactionalSms({
      orgId: '00000000-0000-0000-0000-0000000000aa', to: '+61491570157',
      body: 'Invoice reminder', purpose: 'payment_reminder', timezone: 'Australia/Brisbane',
    })
    expect(result.messageId).toMatch(/^test-/)
    expect(twilioCreate).not.toHaveBeenCalled()
  })

  it('refuses opted-out recipients', async () => {
    const { redis } = await import('../../src/utils/redis')
    const { createHmac } = await import('node:crypto')
    const orgId = '00000000-0000-0000-0000-0000000000aa'
    const phone = '+61412345678'
    const hash = createHmac('sha256', 'test-jwt-secret-at-least-32-characters')
      .update(`${orgId}:${phone}`)
      .digest('hex')
    await redis.set(`sms:optout:${orgId}:${hash}`, '1')

    const { sendTransactionalSms } = await import('../../src/services/sms.service')
    await expect(
      sendTransactionalSms({
        orgId,
        to: phone,
        body: 'Nudge',
        purpose: 'quote_nudge',
        timezone: 'Australia/Brisbane',
      }),
    ).rejects.toMatchObject({ code: 'SMS_OPTED_OUT', statusCode: 409 })
  })
})

describe('sendOtpSms', () => {
  beforeEach(() => {
    vi.resetModules()
    twilioCreate.mockClear()
    process.env.TWILIO_ACCOUNT_SID = 'AC_test_account'
    process.env.TWILIO_AUTH_TOKEN = 'test_auth_token'
    process.env.TWILIO_FROM_NUMBER = '+61400000000'
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('sends the OTP message in Australian English with a 5-minute expiry', async () => {
    const { sendOtpSms } = await import('../../src/services/sms.service')
    await sendOtpSms('+61412345678', '123456')

    expect(twilioCreate).toHaveBeenCalledExactlyOnceWith({
      to: '+61412345678',
      from: '+61400000000',
      body: 'Your TradieKite verification code is 123456. It expires in 5 minutes.',
    })
  })
})
