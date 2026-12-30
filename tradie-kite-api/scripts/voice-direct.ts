import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs, parseEnv } from 'node:util'
import { runDirectRealtime } from '../src/services/missed-call/direct-realtime'
import { directGreeting } from '../src/services/missed-call/voice-copy'

const sampleRate = 24_000
const byteRate = 2 * sampleRate
const demo = 'Hi, I have a leaking tap in the kitchen. Can I leave a message for the plumber?'
const usage = 'npm run voice:direct -- [--text | --wav FILE | --mic] [--live]'
const invalidWave = 'Expected a mono 24 kHz PCM16 WAV file, 0.1 to 8 seconds.'

// Accept only a single PCM stream. Never forward file metadata to the model.
export function readWave(file: Buffer): Buffer {
  const tag = (i: number) => file.toString('latin1', i, i + 4)
  if (file.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE' ||
      file.readUInt32LE(4) + 8 !== file.length) throw Error(invalidWave)
  let formatted = false
  let audio: Buffer | undefined
  for (let i = 12; i < file.length;) {
    if (i + 8 > file.length) throw Error(invalidWave)
    const length = file.readUInt32LE(i + 4)
    const end = i + 8 + length
    if (end + length % 2 > file.length) throw Error(invalidWave)
    if (tag(i) === 'fmt ') {
      if (formatted || length < 16 || file.readUInt16LE(i + 8) !== 1 || file.readUInt16LE(i + 10) !== 1 ||
          file.readUInt32LE(i + 12) !== sampleRate || file.readUInt32LE(i + 16) !== byteRate ||
          file.readUInt16LE(i + 20) !== 2 || file.readUInt16LE(i + 22) !== 16) throw Error(invalidWave)
      formatted = true
    } else if (tag(i) === 'data') {
      if (!formatted || audio || length % 2 || length < byteRate / 10 || length > byteRate * 8) throw Error(invalidWave)
      audio = file.subarray(i + 8, end)
    }
    i = end + length % 2
  }
  if (!audio) throw Error(invalidWave)
  return audio
}

export function writeWave(pcm: Buffer) {
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

function credentials() {
  // Resolve only these two fields. No common .env, call-control key or webhook secret.
  try {
    const file = '.env.voice'
    if (!lstatSync(file).isFile()) throw Error()
    const env = parseEnv(readFileSync(file, 'utf8'))
    const read = (key: string) => {
      const ref = env[key + '_REF']
      if (!ref?.startsWith('op://') || !ref.endsWith('/' + key) || /[\r\n]/.test(ref)) throw Error()
      return execFileSync('op', ['read', '--no-newline', ref], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60_000,
      }).trim()
    }
    const projectId = env.VOICE_OPENAI_PROJECT_ID || read('VOICE_OPENAI_PROJECT_ID')
    const apiKey = read('VOICE_OPENAI_API_KEY')
    if (!projectId || !apiKey) throw Error()
    return { projectId, apiKey }
  } catch { throw Error('Check the dedicated Voice project and API key in 1Password and .env.voice references.') }
}

function recordSample() {
  if (process.platform !== 'darwin') throw Error('Use --wav for prerecorded test audio on this platform.')
  console.log('Recording the default microphone for 6 seconds. Use synthetic test details only.')
  try {
    return execFileSync('ffmpeg', [
      '-nostdin', '-loglevel', 'error', '-f', 'avfoundation', '-i', 'none:default',
      '-t', '6', '-ac', '1', '-ar', '24000', '-f', 's16le', 'pipe:1',
    ], { timeout: 15_000, maxBuffer: byteRate * 8, stdio: ['ignore', 'pipe', 'ignore'] })
  } catch { throw Error('Recording failed. Check FFmpeg and microphone permission or use --wav.') }
}

export async function direct(args: string[]) {
  const { values } = parseArgs({ args, options: {
    text: { type: 'boolean' }, wav: { type: 'string' }, mic: { type: 'boolean' },
    live: { type: 'boolean' }, help: { type: 'boolean' },
  } })
  if (values.help) {
    console.log(usage)
    console.log('Default: offline demo. --text reads stdin. --mic captures 6 seconds on macOS.')
    console.log('Only --live sends one test input to OpenAI and incurs API charges. Use synthetic data.')
    return
  }
  if ([values.text, values.wav !== undefined, values.mic].filter(Boolean).length > 1) throw Error(usage)
  console.log(directGreeting)
  let input: { pcm: Buffer } | { text: string }
  if (values.wav !== undefined) {
    const info = lstatSync(values.wav)
    if (!info.isFile() || info.size > 512 * 1024) throw Error(invalidWave)
    input = { pcm: readWave(readFileSync(values.wav)) }
  } else if (values.mic) {
    input = { pcm: recordSample() }
    if (input.pcm.length < byteRate / 10 || input.pcm.length % 2) throw Error('No usable microphone sample.')
  } else {
    const text = values.text ? readFileSync(0, 'utf8').trim() : demo
    if (!text || Buffer.byteLength(text) > 300) throw Error('Provide 1–300 UTF-8 bytes on stdin.')
    input = { text }
  }
  console.log('pcm' in input ? 'PCM16 mono 24 kHz, ' + (input.pcm.length / byteRate).toFixed(2) + ' s' : 'Text input ready')
  if (!values.live) return console.log('Offline input check only. No credentials read or API requests made.')
  const auth = credentials()
  mkdirSync('tmp', { recursive: true, mode: 0o700 })
  const path = join(mkdtempSync('tmp/voice-'), 'reply.wav')
  const result = await runDirectRealtime({ ...auth, input })
  writeFileSync(path, writeWave(result.pcm), { mode: 0o600, flag: 'wx' })
  console.log('Audio saved to ' + path)
  console.log('Tokens in/out ' + result.inputTokens + '/' + result.outputTokens +
    ', conservative estimate USD ' + (result.costMicros / 1e6).toFixed(6))
}

if (require.main === module) {
  direct(process.argv.slice(2)).catch(error => {
    // Never print paths, argv, provider frames, subprocess output or stack traces.
    const reason = error instanceof Error && !('code' in error) ? error.message : usage
    console.error(reason)
    process.exitCode = 1
  })
}
