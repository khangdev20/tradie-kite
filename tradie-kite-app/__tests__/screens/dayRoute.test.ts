import { decodeLeg, routeLegs, type Point } from '../../src/components/maps/dayRoute'

const a: Point = [153, -27.46]
const b: Point = [153.03, -27.47]
const c: Point = [153.02, -27.43]
const pin = (point: Point, ...stops: number[]) => ({ point, stops })
const ab = { origin: a, destination: b }
const bc = { origin: b, destination: c }

describe('ADR-0146 · stops in schedule order', () => {
  it('uses full schedule order even when the second stop is shown first', () => {
    const pins = [pin(b, 2), pin(a, 1), pin(c, 3)]
    expect(routeLegs(pins, [])).toEqual([])
    expect(routeLegs(pins, [2])).toEqual([])
    expect(routeLegs(pins, [2, 1, 3])).toEqual([ab, bc])
  })

  it('keeps a gap for a missing or edited location, but skips a completed visit', () => {
    const pins = [pin(a, 1), pin(b, 3), pin(c, 4)]
    expect(routeLegs(pins, [1, 2, 3, 4])).toEqual([bc])
    expect(routeLegs(pins, [1, 3, 4])).toEqual([ab, bc])
  })

  it('does not bypass a coordinate rejected by the route API', () => {
    for (const location of [[109, -27], [156, -27], [153, -46], [153, -8], [NaN, -27]] as Point[]) {
      expect(routeLegs([pin(a, 1), pin(location, 2), pin(c, 3)], [1, 2, 3])).toEqual([])
    }
  })

  it('omits same-site legs and requests each direction once for a return visit', () => {
    const pins = [pin(a, 1, 2, 4), pin(b, 3, 5)]
    expect(routeLegs(pins, [1, 2, 3, 4, 5])).toEqual([ab, { origin: b, destination: a }])
  })
})

describe('ADR-0146 · road geometry', () => {
  // Precision-5 encodings of synthetic points near Brisbane.
  const valid = '~grfD_yyd\\o}@o}@~{B_|B'
  it('retains bends in GeoJSON order and accepts a snapped street entrance', () => {
    const bend = [153.01, -27.45]
    expect(decodeLeg(ab, valid)).toEqual([a, bend, b])
    expect(decodeLeg(ab, 'dhrfDo{yd\\u}@_{@~{B_|B')).toEqual([[153.0004, -27.46003], bend, b])
  })

  it('distinguishes directions even when both ends are within snapping distance', () => {
    const near: Point = [153.001, -27.46]
    const short = { origin: a, destination: near }
    expect(decodeLeg(short, '~grfD_yyd\\?gE')).toEqual([a, near])
    expect(decodeLeg(short, '~grfDg_zd\\?fE')).toBeNull()
    expect(decodeLeg(short, '~grfD_yyd\\o}@o}@n}@n}@')).toBeNull()
  })

  it('rejects mismatched endpoints and out-of-range bends', () => {
    expect(decodeLeg(ab, 'nllfD_v}d\\~{Bn}@~{B_|B')).toBeNull()
    expect(decodeLeg(ab, '~grfD_yyd\\o}@o}@_|Bo}@')).toBeNull()
    expect(decodeLeg(ab, '~grfD_yyd\\_hrfD~xyd\\nftfDot_e\\')).toBeNull()
  })

  it('rejects malformed and incomplete responses instead of drawing a partial line', () => {
    for (const value of [null, 1, {}, '', '~grfD_yyd\\', valid.slice(0, -1), valid + '?', valid + '!!', valid + '______??']) {
      expect(decodeLeg(ab, value)).toBeNull()
    }
  })
})
