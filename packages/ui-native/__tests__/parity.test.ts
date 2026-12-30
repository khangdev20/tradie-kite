import { forestLight } from '../src'
// Test-only import of the web tokens (plain constants). The package src itself
// must never import @tradiemate/ui — enforced by eslint.config.boundaries.mjs.
import { colors as web } from '../../ui/src/tokens'

// Shared keys between the web and native design systems (spec §5).
const SHARED: Array<[string, string, string]> = [
  ['canvas', forestLight.bg, web.base],
  ['canvas alias', forestLight.bg, web.background],
  ['ink', forestLight.text, web.textPrimary],
  ['muted', forestLight.textMuted, web.textMuted],
  ['subtle', forestLight.textSubtle, web.textSubtle],
  ['CTA', forestLight.accent, web.cta],
  ['on CTA', forestLight.onAccent, web.onCta],
  ['CTA tint text', forestLight.ctaTintText, web.ctaDark],
  ['warning text', forestLight.warnText, web.warningText],
  ['danger dot', forestLight.dangerDot, web.danger],
  ['danger tint', forestLight.dangerTint, web.dangerPale],
  ['hairline', forestLight.hairline, web.border],
]

describe('Forest web parity (packages/ui/src/tokens.ts shared keys)', () => {
  it.each(SHARED)('%s matches', (_name, native, webValue) => {
    expect(native.toUpperCase()).toBe(webValue.toUpperCase())
  })
})