import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { voicePreflight } from '../../src/services/missed-call/preflight'

const inventory = {
  VOICE_ACCOUNT_ID: '00000000-0000-4000-8000-000000000001',
  VOICE_PROFILE_ID: '00000000-0000-4000-8000-000000000002',
  VOICE_ORG_ID: '00000000-0000-4000-8000-000000000003',
  VOICE_CONTROLLED_SIM_REF: 'op://sample/voice/sim',
  VOICE_CONTROLLED_SIM_APPROVED: 'true',
  VOICE_RESTORE_BUSY_REF: 'op://sample/voice/busy',
  VOICE_RESTORE_NO_ANSWER_REF: 'op://sample/voice/no-answer',
  VOICE_RESTORE_APPROVED: 'true',
  VOICE_TELNYX_AU_VERIFIED: 'true',
  VOICE_TELNYX_DID_REF: 'op://sample/voice/receiver',
  VOICE_TELNYX_CONNECTION_ID: 'connection-fixture',
  VOICE_TELNYX_API_KEY_REF: 'op://sample/voice/telnyx',
  VOICE_TELNYX_PUBLIC_KEY_REF: 'op://sample/voice/public',
  VOICE_TELNYX_WEBHOOK_URL: 'https://voice.fixture.au/webhooks/voice/telnyx',
  VOICE_OPENAI_PROJECT_VERIFIED: 'true',
  VOICE_OPENAI_PROJECT_ID: 'proj_fixture',
  VOICE_OPENAI_API_KEY_REF: 'op://sample/voice/openai',
  VOICE_OPENAI_WEBHOOK_SECRET_REF: 'op://sample/voice/hook',
  VOICE_OPENAI_WEBHOOK_URL: 'https://voice.fixture.au/webhooks/voice/openai',
  VOICE_WINDOW_START: '2099-01-01T00:00:00Z',
  VOICE_WINDOW_END: '2099-01-01T00:45:00Z',
  VOICE_MAX_ATTEMPTS: '5',
  VOICE_LEG_A_SECONDS: '160',
  VOICE_LEG_B_SECONDS: '120',
  VOICE_PHONE_CURRENCY: 'AUD',
  VOICE_PHONE_FIXED_CENTS: '125',
  VOICE_PHONE_PER_ATTEMPT_CENTS: '25',
  VOICE_PHONE_BUDGET_CENTS: '250',
  VOICE_PHONE_QUOTE_APPROVED: 'true',
  VOICE_OPENAI_RESERVE_USD_CENTS: '100',
  VOICE_OPENAI_RESERVE_APPROVED: 'true',
}

describe('ADR-0152 offline Voice configuration inventory', () => {
  it('requires every explicit field, with no generic project or legacy fallback', () => {
    expect(voicePreflight(inventory).complete).toBe(true)
    for (const key of Object.keys(inventory)) {
      const env = { ...inventory, [key]: '', OPENAI_API_KEY: inventory.VOICE_OPENAI_API_KEY_REF,
        VAPI_API_KEY: inventory.VOICE_TELNYX_API_KEY_REF }
      expect(voicePreflight(env).complete, key).toBe(false)
    }
  })

  it('rejects reused identifiers, mixed pilots, raw credentials and unsuitable endpoints', () => {
    for (const invalid of [
      { VOICE_RESTORE_BUSY_REF: inventory.VOICE_TELNYX_DID_REF },
      { VOICE_CONTROLLED_SIM_REF: inventory.VOICE_TELNYX_DID_REF },
      { VOICE_PROFILE_ID: inventory.VOICE_PROFILE_ID + ',' + inventory.VOICE_ACCOUNT_ID },
      { VOICE_OPENAI_API_KEY_REF: 'private-sample-value' },
      { VOICE_OPENAI_WEBHOOK_SECRET_REF: inventory.VOICE_OPENAI_API_KEY_REF },
      { VOICE_TELNYX_PUBLIC_KEY_REF: 'op://sample/voice' },
      { VOICE_OPENAI_WEBHOOK_URL: inventory.VOICE_TELNYX_WEBHOOK_URL },
      { VOICE_TELNYX_WEBHOOK_URL: 'https://voice.fixture.au/other' },
      { VOICE_TELNYX_WEBHOOK_URL: 'http://voice.fixture.au/webhooks/voice/telnyx' },
      { VOICE_TELNYX_WEBHOOK_URL: 'https://127.0.0.1/webhooks/voice/telnyx' },
      { VOICE_OPENAI_WEBHOOK_URL: inventory.VOICE_OPENAI_WEBHOOK_URL + '?key=private-sample-value' },
    ]) expect(voicePreflight({ ...inventory, ...invalid }).complete).toBe(false)
  })

  it('bounds the trial independently of each cost approval and includes all forwarding attempts', () => {
    for (const invalid of [
      { VOICE_WINDOW_END: inventory.VOICE_WINDOW_START },
      { VOICE_WINDOW_START: '2099-01-01' },
      { VOICE_MAX_ATTEMPTS: '6' },
      { VOICE_LEG_A_SECONDS: '4' },
      { VOICE_LEG_B_SECONDS: '4' },
      { VOICE_LEG_B_SECONDS: '121' },
      { VOICE_PHONE_CURRENCY: 'unknown' },
      { VOICE_PHONE_BUDGET_CENTS: '249' },
      { VOICE_PHONE_BUDGET_CENTS: '1e6' },
      { VOICE_PHONE_QUOTE_APPROVED: 'false' },
      { VOICE_OPENAI_RESERVE_USD_CENTS: '9' },
      { VOICE_OPENAI_RESERVE_USD_CENTS: '101' },
      { VOICE_OPENAI_RESERVE_APPROVED: 'false' },
    ]) expect(voicePreflight({ ...inventory, ...invalid }).complete).toBe(false)
    expect(voicePreflight(inventory, Date.parse(inventory.VOICE_WINDOW_END)).complete).toBe(false)
  })

  it('checks only the chosen input, reports status without identifiers and rejects unsafe files', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'voice-check-'))
    const loader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href
    const cli = resolve('scripts/voice-preflight.ts')
    const run = (env: Record<string, string>, ...args: string[]) => {
      const result = spawnSync(process.execPath, ['--import', loader, cli, ...args], { cwd, env, encoding: 'utf8' })
      expect(result.stdout + result.stderr).not.toMatch(/op:\/\/|fixture|private-sample|0000-4000/)
      return result
    }
    try {
      const file = join(cwd, '.env.voice')
      const complete = Object.entries(inventory).map(([key, value]) => key + '=' + value).join('\n')
      writeFileSync(join(cwd, '.env'), complete)
      expect(run({}).status).toBe(1)
      expect(run({}, '--file', '.env').status).toBe(2)
      symlinkSync('.env', file)
      expect(run({}, '--file', '.env.voice').status).toBe(2)
      rmSync(file)
      writeFileSync(file, 'VOICE_OPENAI_API_KEY_REF=private-sample')
      expect(run(inventory, '--file', '.env.voice').status).toBe(1)
      writeFileSync(file, complete)
      const pass = run({}, '--file', '.env.voice')
      expect(pass.status).toBe(0)
      expect(pass.stdout).toContain('CONFIG COMPLETE')
      expect(pass.stdout).toContain('Live calls stay disabled')
    } finally {
      rmSync(cwd, { recursive: true })
    }
  })
})
