import { lstatSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { voicePreflight } from '../src/services/missed-call/preflight'

function run(args: string[]) {
  let env: Record<string, string | undefined> = process.env
  if (args.length) {
    if (args.length !== 2 || args[0] !== '--file' || args[1] !== '.env.voice') {
      console.error('Usage: npm run voice:preflight [-- --file .env.voice]')
      return 2
    }
    try {
      if (!lstatSync('.env.voice').isFile()) throw new Error()
      env = parseEnv(readFileSync('.env.voice', 'utf8'))
    } catch {
      console.error('Cannot read the dedicated Voice configuration file.')
      return 2
    }
  }
  const report = voicePreflight(env)
  for (const { ok, label } of report.checks) console.log(ok ? 'PASS' : 'MISSING OR INVALID', label)
  console.log(report.complete ? 'CONFIG COMPLETE' : 'CONFIG INCOMPLETE')
  console.log('Offline inventory only. Services and approvals remain unverified. Live calls stay disabled.')
  return report.complete ? 0 : 1
}

process.exitCode = run(process.argv.slice(2))
