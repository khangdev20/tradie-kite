import { z } from 'zod'

type Inventory = Readonly<Record<string, string | undefined>>
const reference = /^op:\/\/[^/\s][^/\r\n]*(?:\/[^/\s][^/\r\n]*){2,3}$/
const uuid = z.string().uuid()
const utc = z.string().datetime()

function integer(value?: string): number {
  return value && /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : NaN
}

function webhook(value: string | undefined, provider: 'telnyx' | 'openai'): boolean {
  if (!value?.startsWith('https://') || !URL.canParse(value)) return false
  const url = new URL(value)
  return !url.username && !url.password && !url.search && !url.hash && url.hostname.includes('.') &&
    !/\.(localhost|local|invalid|test|example|\d+)$/.test(url.hostname) &&
    url.pathname === '/webhooks/voice/' + provider
}

// Inventory only. No secret resolution, provider lookups, credentials or switch to enable calls.
export function voicePreflight(env: Inventory, now = Date.now()) {
  const checks: { label: string; ok: boolean }[] = []
  const check = (label: string, ok: boolean) => checks.push({ label, ok })
  const ref = (value?: string) => !!value && value.trim() === value && reference.test(value)
  const sim = env.VOICE_CONTROLLED_SIM_REF
  const did = env.VOICE_TELNYX_DID_REF
  const busy = env.VOICE_RESTORE_BUSY_REF
  const noAnswer = env.VOICE_RESTORE_NO_ANSWER_REF
  check('Single organisation, profile and account',
    [env.VOICE_ORG_ID, env.VOICE_PROFILE_ID, env.VOICE_ACCOUNT_ID].every(id => uuid.safeParse(id).success))
  check('Controlled SIM approval', env.VOICE_CONTROLLED_SIM_APPROVED === 'true' && ref(sim))
  check('Approved busy and no-answer restoration', env.VOICE_RESTORE_APPROVED === 'true' &&
    ref(busy) && ref(noAnswer) && busy !== did && noAnswer !== did)
  check('Verified Australian Telnyx line and connection', env.VOICE_TELNYX_AU_VERIFIED === 'true' &&
    ref(did) && did !== sim && /^[a-zA-Z0-9_-]+$/.test(env.VOICE_TELNYX_CONNECTION_ID ?? ''))
  check('Dedicated OpenAI Voice project, Realtime and credit verified',
    env.VOICE_OPENAI_PROJECT_VERIFIED === 'true' && /^proj_[a-zA-Z0-9_-]+$/.test(env.VOICE_OPENAI_PROJECT_ID ?? ''))
  const keys = [env.VOICE_TELNYX_API_KEY_REF, env.VOICE_TELNYX_PUBLIC_KEY_REF,
    env.VOICE_OPENAI_API_KEY_REF, env.VOICE_OPENAI_WEBHOOK_SECRET_REF]
  check('Separate Telnyx and OpenAI API and webhook key references',
    keys.every(ref) && new Set(keys).size === keys.length)
  check('Distinct HTTPS webhook endpoints', webhook(env.VOICE_TELNYX_WEBHOOK_URL, 'telnyx') &&
    webhook(env.VOICE_OPENAI_WEBHOOK_URL, 'openai'))

  const start = utc.safeParse(env.VOICE_WINDOW_START)
  const end = utc.safeParse(env.VOICE_WINDOW_END)
  check('Unexpired UTC trial window', start.success && end.success &&
    Date.parse(start.data) < Date.parse(end.data) && Date.parse(end.data) > now)
  const attempts = integer(env.VOICE_MAX_ATTEMPTS)
  const a = integer(env.VOICE_LEG_A_SECONDS)
  const b = integer(env.VOICE_LEG_B_SECONDS)
  check('One to five attempts, one concurrent call', attempts >= 1 && attempts <= 5)
  check('At least 5 seconds per leg, up to 120 seconds on leg B',
    a >= 5 && Number.isSafeInteger(now + a * 1000) && b >= 5 && b <= 120)
  const perAttempt = integer(env.VOICE_PHONE_PER_ATTEMPT_CENTS)
  const fixed = integer(env.VOICE_PHONE_FIXED_CENTS)
  const budget = integer(env.VOICE_PHONE_BUDGET_CENTS)
  check('Approved phone budget including forwarding, both legs and fixed fees',
    env.VOICE_PHONE_QUOTE_APPROVED === 'true' && ['AUD', 'USD'].includes(env.VOICE_PHONE_CURRENCY ?? '') &&
    perAttempt > 0 && fixed + attempts * perAttempt <= budget)
  const reserve = integer(env.VOICE_OPENAI_RESERVE_USD_CENTS)
  check('Approved OpenAI reserve of 10 to 100 US cents before credit',
    env.VOICE_OPENAI_RESERVE_APPROVED === 'true' && reserve >= 10 && reserve <= 100)
  return { complete: checks.every(item => item.ok), checks }
}
