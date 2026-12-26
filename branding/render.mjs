// Legacy TradieFlow SVG rasterizer — retained for historical reference only.
// Canonical TradieKite 01A (Lift) brand exports live in branding/tradiekite/01a/
// and MUST NOT be overwritten by this script (ADR-0075).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

const infile = process.argv[2]
if (!infile) {
  console.error(
    'Deprecated legacy script. Canonical brand assets live in branding/tradiekite/01a/ (see branding/tradiekite/INVENTORY.md). Pass an explicit legacy SVG path if needed.',
  )
  process.exit(1)
}

const resolved = resolve(infile)
const protectedDir = resolve('branding/tradiekite/01a')
if (resolved.startsWith(protectedDir)) {
  console.error('Refusing to overwrite canonical Brand Pack 01A assets in branding/tradiekite/01a/.')
  process.exit(1)
}

const sizes = (process.argv[3] || '128,256,512').split(',').map(Number)
const svg = readFileSync(resolved)
for (const s of sizes) {
  const out = resolved.replace(/\.svg$/, `.${s}.png`)
  await sharp(svg).resize({ width: s, height: s }).png().toFile(out)
  console.log('wrote', out)
}
