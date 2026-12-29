import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

function gitShow(ref, path) {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], {
      cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return null
  }
}

// A base revision from before the folder rename still contains the same migrations.
export function readBaseMigration(ref, path) {
  const current = path.replaceAll('\\', '/')
  const previous = current.replace(/^tradie-kite-(api|business)\//, 'tradie-mate-$1/')
  return gitShow(ref, current) ?? (previous === current ? null : gitShow(ref, previous))
}
