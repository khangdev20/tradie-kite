import { lineAmountCents, parseQuantity } from '../../utils/gst'

export type ManualItem = { description: string; qty: string; priceCents: number; unit?: string }
export type ReviewLine = {
  description: string
  qty: string
  unit: string
  price: string
  source: string
  reasons: string[]
  confirmed: boolean
  selected: boolean
}

type Suggested = {
  sourceIndex: number; description: string; quantity: number | null; unit: string | null
  unitPriceCents: number | null; reviewReasons: string[]
}

export function readSuggestions(lines: Suggested[], excerpts: string[]): ReviewLine[] {
  if (!Array.isArray(lines) || lines.length > 8) throw new Error('Invalid draft')
  return lines.map(line => {
    const source = excerpts[line.sourceIndex]
    const cents = line.unitPriceCents
    if (!source || !line.description?.trim() || !Array.isArray(line.reviewReasons) ||
      (cents !== null && (!Number.isSafeInteger(cents) || cents <= 0))) throw new Error('Invalid suggestion')
    return {
      source, description: line.description, qty: line.quantity === null ? '' : String(line.quantity),
      unit: line.unit ?? '', price: cents === null ? '' : (cents / 100).toFixed(2),
      reasons: line.reviewReasons, confirmed: false, selected: false,
    }
  })
}

export function manualItem(line: ReviewLine): ManualItem | null {
  const qty = parseQuantity(line.qty)
  const price = line.price.trim().replace(',', '.')
  const cents = Math.round(Number(price) * 100)
  if (!line.description.trim() || !line.unit.trim() || line.unit.trim().length > 32 || !qty ||
      !/^\d+(?:\.\d{1,2})?$/.test(price) || !Number.isSafeInteger(cents) || cents <= 0 ||
      cents > 2147483647 || lineAmountCents(qty, cents) > 2147483647) return null
  return { description: line.description.trim(), qty: String(qty), priceCents: cents, unit: line.unit.trim() }
}

function words(text: string) {
  return text.toLowerCase().replace(/labor\b/g, 'labour').replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter(s => s.length > 2 && !['the', 'and', 'for', 'per', 'job', 'with', 'fee'].includes(s))
}

export function possibleDuplicate(line: ReviewLine, others: { description: string }[]) {
  const current = words(line.description)
  return line.reasons.includes('POSSIBLE_DUPLICATE') || others.some(other => {
    const match = words(other.description)
    return line.description.trim().toLowerCase() === other.description.trim().toLowerCase() ||
      current.some(word => match.includes(word))
  })
}
