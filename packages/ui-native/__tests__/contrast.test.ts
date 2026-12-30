import { lightPalette, darkPalette, forestDark } from '../src'
import { checkPalette, contrast, EXEMPTIONS } from '../scripts/contrast.js'

describe.each([
  ['light', lightPalette],
  ['dark', darkPalette],
])('%s palette contrast (WCAG AA)', (scheme, palette) => {
  it('text pairs >= 4.5:1 and meaning-carrying non-text pairs >= 3:1', () => {
    const { failures } = checkPalette(palette, scheme, 'blue')
    expect(contrast(palette.accent, palette.bg)).toBeGreaterThanOrEqual(3)
    expect(failures).toEqual([])
  })
})

describe('contrast exemptions', () => {
  it('limits the dark button exception to the documented Forest colours', () => {
    expect(checkPalette(forestDark, 'dark', 'forest').failures).toEqual([])
    expect(checkPalette(forestDark, 'dark', 'blue').failures).toContainEqual(expect.stringContaining('accent on bg'))
    const identical = { ...forestDark, accent: forestDark.bg }
    expect(checkPalette(identical, 'dark', 'forest').failures).toContainEqual(expect.stringContaining('accent on bg'))
  })

  it('rejects malformed colours instead of accepting a non-numeric ratio', () => {
    expect(() => checkPalette({ ...darkPalette, text: '#XXXXXX' }, 'dark', 'blue')).toThrow('Invalid palette colour')
  })

  it('are documented with reasons (never silent)', () => {
    for (const e of EXEMPTIONS) {
      expect(e.reason.length).toBeGreaterThan(10)
    }
  })
})
