// ADR-0170. Operator on the trusted local Mac. Never ship this script in the API image.
// --check reads provider and 1Password configuration. --prepare-pin creates one
// concealed test field. --arm consumes the deployment's temporary grant from stdin.
import { execFileSync } from 'node:child_process'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const origin = 'https://tm-core-temp-461926091537.australia-southeast1.run.app'
const webhook = 'https://dev-api.tradiekite.com.au/webhooks/voice/telnyx'
const api = 'https://api.telnyx.com/v2'
const pinField = 'VOICE_TELNYX_TEST_PIN'
const ensure = condition => { if (!condition) throw Error() }
function op(args, input) {
  // op detects a piped template via the file descriptor type. Node uses a
  // socket pair for stdin on macOS, so supply a real pipe for edits.
  const cli = ['item', ...args, '--format=json']
  const program = input ? '/bin/sh' : 'op'
  const argv = input ? ['-c', 'cat | op "$@"', 'op', ...cli] : cli
  return JSON.parse(execFileSync(program, argv, {
    input, timeout: 90000, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'],
  }))
}
function item(ref, name) {
  const match = /^op:\/\/([^/]+)\/([^/]+)\/.+$/.exec(ref)
  ensure(match)
  const json = op(['get', match[2], '--vault', match[1]])
  ensure(json.title === 'TradieMate local - ' + name && json.category === 'SECURE_NOTE')
  return json
}
const value = (it, key) => {
  const fields = it.fields.filter(f => f.label === key)
  ensure(fields.length === 1 && fields[0].value)
  return fields[0].value.trim()
}
function prepare(it) {
  ensure(!it.files?.length && !it.fields.some(f => f.label === pinField || f.type === 'PASSKEY'))
  const pin = randomInt(100000, 1000000).toString()
  const before = it.fields.filter(f => f.value)
  it.fields.push({ label: pinField, type: 'CONCEALED', value: pin })
  const updated = op(['edit', it.id, '--vault', it.vault.id], JSON.stringify(it))
  ensure(updated.id === it.id && value(updated, pinField) === pin &&
    updated.fields.some(f => f.label === pinField && f.type === 'CONCEALED') &&
    before.every(f => updated.fields.some(g => g.id === f.id && f.value === g.value)))
  console.log('1Password: new concealed test PIN verified, original fields unchanged')
}
async function get(url, token, headers = {}) {
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, ...headers },
    redirect: 'error', signal: AbortSignal.timeout(8000),
  })
  ensure(response.ok)
  return response.json()
}
async function check(t, ai) {
  const telnyx = value(t, 'VOICE_TELNYX_API_KEY')
  const connectionId = value(t, 'VOICE_TELNYX_CONNECTION_ID')
  const did = value(t, 'VOICE_TELNYX_DID').replace(/[ ()-]/g, '')
  ensure(/^\+61\d{9}$/.test(did) && /^\d+$/.test(connectionId))
  const { data: app } = await get(api + '/call_control_applications/' + connectionId, telnyx)
  ensure(app.id === connectionId && app.active && app.application_name === 'TradieKite Voice Dev' &&
    app.webhook_event_url === webhook && !app.webhook_event_failover_url &&
    app.webhook_api_version === '2' && Number(app.inbound?.channel_limit) === 1)
  console.log('Telnyx: active Dev application, v2 webhook, inbound limit 1')
  const { data: numbers } = await get(api + '/phone_numbers?filter[connection_id]=' + connectionId, telnyx)
  ensure(numbers.length === 1 && numbers[0].phone_number === did && numbers[0].status === 'active' &&
    numbers[0].connection_id === connectionId)
  console.log('Telnyx: one active AU DID matches this application')
  const apiKey = value(ai, 'VOICE_OPENAI_API_KEY')
  const projectId = value(ai, 'VOICE_OPENAI_PROJECT_ID')
  ensure(/^proj_[\w-]+$/.test(projectId) && /^sk-(proj|svcacct)-[\w-]+$/.test(apiKey))
  const model = 'gpt-realtime-2.1-mini'
  const result = await get('https://api.openai.com/v1/models/' + model, apiKey, { 'OpenAI-Project': projectId })
  ensure(result.id === model)
  console.log('OpenAI: dedicated Voice project and Realtime model verified')
  return { did, telnyx, apiKey, projectId, connectionId }
}

// Only the verified inbound control ID can be used, and only to disconnect.
// A separate timer here survives termination of the Cloud Run process.
export async function watchCall(grant, authorization) {
  const request = async (action, body, timeout = 8000) => {
    const res = await fetch(origin + '/webhooks/voice/dev/' + action, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: {
        Authorization: 'Bearer ' + (action === 'arm' ? authorization : grant.watch),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      }, body: body ? JSON.stringify(body) : undefined,
    })
    ensure(res.ok)
    return (await res.json()).data
  }
  const { expires } = await request('arm', grant)
  authorization = undefined
  ensure(Number.isSafeInteger(expires) && expires > Date.now() && expires <= Date.now() + 905000)
  let active
  let closing
  const hangup = async () => {
    if (!active) return
    const id = active
    const command_id = randomUUID()
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(api + '/calls/' + encodeURIComponent(id) + '/actions/hangup', {
          method: 'POST', headers: { Authorization: 'Bearer ' + grant.telnyx, 'Content-Type': 'application/json' },
          body: JSON.stringify({ command_id }), redirect: 'error', signal: AbortSignal.timeout(2400),
        })
        await res.body?.cancel()
        if (res.ok) return
      } catch { /* Retry only the same hangup, never answer or arm again. */ }
    }
    console.log('Watchdog: check terminal status in Telnyx')
  }
  const disconnect = () => { closing ??= hangup(); return closing }
  const emergency = async () => {
    await Promise.allSettled([disconnect(), request('stop')])
    process.exit(1)
  }
  process.once('SIGTERM', emergency)
  process.once('SIGINT', emergency)
  try {
    let ready = false
    while (Date.now() < expires) {
      const waiting = request('watch', undefined, 124000)
      void waiting.catch(() => {})
      if (!ready) {
        const state = await request('status')
        if (state.phase !== 'armed' || !state.watching) {
          await new Promise(resolve => setTimeout(resolve, 400))
          const again = await request('status')
          ensure(again.phase === 'armed' && again.watching)
        }
        console.log('ARMED: 1 inbound test. Watchdog confirmed. Admission ends ' + new Date(expires).toISOString())
        ready = true
      }
      const next = await waiting
      if (next.phase === 'armed') continue
      if (next.phase === 'ended') break
      ensure(next.phase === 'claimed' && /^[A-Za-z0-9_:-]{1,256}$/.test(next.id))
      active = next.id
      console.log('Inbound attempt claimed, second call locked out')
      const timer = setTimeout(() => { void disconnect() }, 84000)
      try {
        const result = await request('run', { id: active }, 92000)
        ensure(result.phase === 'ended' && result.outcome !== 'uncertain')
        if (closing) await closing
        active = undefined
        const allowed = ['caller', 'media', 'limit', 'denied', 'command', 'stream-failed', 'pin-timeout']
        console.log('CLOSED: ' + (allowed.includes(result.outcome) ? result.outcome : 'ended'))
      } finally { clearTimeout(timer) }
      return
    }
    console.log('CLOSED: window expired')
  } finally {
    await Promise.allSettled([disconnect(), request('stop')])
    process.off('SIGTERM', emergency)
    process.off('SIGINT', emergency)
  }
}

async function main(mode) {
  ensure(['--check', '--prepare-pin', '--arm'].includes(mode))
  const config = parseEnv(readFileSync('.env.voice', 'utf8'))
  const t = item(config.VOICE_TELNYX_API_KEY_REF, 'Telnyx')
  const ai = item(config.VOICE_OPENAI_API_KEY_REF, 'OpenAI Voice')
  const verified = await check(t, ai)
  if (mode === '--check') return
  if (mode === '--prepare-pin') return prepare(t)
  const token = readFileSync(0, 'utf8').trim()
  const pin = value(t, pinField)
  ensure(/^[\w-]{43}$/.test(token) && /^\d{6}$/.test(pin))
  await watchCall({ ...verified, pin, watch: randomBytes(32).toString('base64url') }, token)
}

if (import.meta.main) main(process.argv[2]).catch(() => {
  console.error('Stopped. Check the last verified stage. Do not retry a grant.')
  process.exitCode = 1
})
