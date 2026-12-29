import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'

const args = process.argv.slice(2)
const separator = args.indexOf('--')
const options = args.slice(0, separator)
const [command, ...commandArgs] = args.slice(separator + 1)

if (separator < 0 || !command || options.some(option =>
  option !== '--native-env' && !option.startsWith('--dotenv='))) {
  console.error('Usage: node scripts/with-1password.mjs [--dotenv=FILE ... | --native-env] -- COMMAND [ARGS]')
  process.exit(1)
}

const native = options.includes('--native-env')
const configuredFiles = options.filter(option => option.startsWith('--dotenv=')).map(option => option.slice('--dotenv='.length))
if (native && configuredFiles.length > 0) {
  console.error('Select a native configuration with ENVFILE.')
  process.exit(1)
}
const defaults = [native ? (process.env.ENVFILE ?? '.env') : '.env']
const files = (configuredFiles.length > 0 ? configuredFiles : defaults)
  .map(file => resolve(file)).filter(existsSync)
const env = { ...process.env }
const values = Object.assign({}, ...files.map(file => parseEnv(readFileSync(file, 'utf8'))))
// Explicit overlays use the same precedence for plain values and secret references.
// Never import developer credentials into an isolated test process.
if (configuredFiles.length && env.NODE_ENV !== 'test') {
  for (const [key, value] of Object.entries(values)) {
    if (!value.startsWith('op://')) env[key] ??= value
  }
}
const references = Object.entries(values).filter(([, value]) => value.startsWith('op://'))
const unresolved = references.filter(([key]) => env[key] === undefined || env[key].startsWith('op://'))

let directory
try {
  let program = command
  let parameters = commandArgs
  if (native && references.length > 0) {
    directory = mkdtempSync(join(tmpdir(), 'tradiemate-native-env-'))
    const output = join(directory, 'env')
    execFileSync('op', ['inject', '--in-file', files[0], '--out-file', output], { stdio: ['ignore', 'ignore', 'inherit'] })
    chmodSync(output, 0o600)
    env.ENVFILE = output
  } else if (env.NODE_ENV !== 'test' && unresolved.length > 0) {
    for (const [key, reference] of unresolved) env[key] = reference
    program = 'op'
    parameters = ['run', '--', command, ...commandArgs]
  }

  const child = spawn(program, parameters, { env, stdio: 'inherit' })
  const handlers = new Map()
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    const forward = () => child.kill(signal)
    handlers.set(signal, forward)
    process.on(signal, forward)
  }

  try {
    process.exitCode = await new Promise((resolveExit, reject) => {
      child.once('error', reject)
      child.once('exit', (code, signal) => resolveExit(code ?? 128 + (constants.signals[signal] ?? 1)))
    })
  } finally {
    for (const [signal, forward] of handlers) process.off(signal, forward)
  }
} catch (error) {
  if (error.code === 'ENOENT' && error.path === 'op') {
    console.error('Install and sign in to 1Password CLI to resolve this environment.')
  } else {
    console.error('Unable to run the command with the selected environment.')
  }
  process.exitCode = 1
} finally {
  if (directory) rmSync(directory, { recursive: true, force: true })
}
