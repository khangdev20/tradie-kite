// Contrast gate for all curated theme schemas (light + dark). Run: npm run check:contrast
// Reads the real theme sources via Node's type stripping (Node >= 22.6).
import { createRequire, registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import path from 'node:path'

// Allow extensionless relative TS imports (e.g. './palette') when loaded directly by Node.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !path.extname(specifier) && context.parentURL) {
      const candidate = path.resolve(path.dirname(fileURLToPath(context.parentURL)), `${specifier}.ts`)
      if (existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  },
})

const { THEME_PRESETS } = await import('../src/theme/themes.ts')
const require = createRequire(import.meta.url)
const { checkPalette } = require('./contrast.js')

let failed = false
let checkedCount = 0

for (const preset of THEME_PRESETS) {
  for (const scheme of ['light', 'dark']) {
    checkedCount += 1
    const palette = preset.palettes[scheme]
    const { failures, rows, exempt } = checkPalette(palette, scheme, preset.id)
    console.log(`\n${preset.id} (${scheme}) — WCAG 2.x contrast`)
    for (const r of rows) {
      const ok = r.ratio >= r.min
      if (!ok) failed = true
      if (!ok || preset.id === 'forest') {
        console.log(
          `  ${ok ? 'PASS' : 'FAIL'}  ${r.kind.padEnd(8)} ${r.fg} on ${r.bg}: ${r.ratio.toFixed(2)} (min ${r.min})`,
        )
      }
    }
    if (preset.id === 'forest') {
      for (const e of exempt) {
        console.log(`  WARN  exempt   ${e.fg} on ${e.bg}: ${e.ratio.toFixed(2)} — ${e.reason}`)
      }
    }
    if (failures.length) {
      failed = true
      for (const f of failures) console.error(`  [${preset.id}] ${f}`)
    } else if (preset.id !== 'forest') {
      console.log(`  PASS  all ${rows.length} text & non-text pairs`)
    }
  }
}

if (failed) {
  console.error('\nContrast check failed.')
  process.exit(1)
}
console.log(`\nContrast check passed across all ${checkedCount} palettes (${THEME_PRESETS.length} themes × light/dark).`)
