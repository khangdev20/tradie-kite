import { z } from 'zod'
import { invoiceSuggestionResultSchema, type InvoiceSuggestionResult } from '@tradiemate/contracts'
import { AppError } from '../utils/errors'
import { unavailable } from './invoice-ai-budget'

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')

// Conservative preflight for the synthetic pilot. Never silently rewrite what the user confirmed.
export function privateExcerpt(text: string) {
  const t = fold(text)
  return /[@\p{Cf}]|[\u0000-\u0008\u000b\u000c\u000e-\u001f]|https?:|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\b/u.test(t)
    || /(?:\d[\s().-]*){8,}|\b(?:pin|abn|bsb|acct|account|bank|phone|mobile|tel|email|address|private|confidential|password|passcode|gate(?:\s*(?:code|pin|#|\d+))|keypad|alarm|lockbox|access code|code|sdt|lien he|dien thoai|dia chi|so tai khoan|ngan hang|ma cong|ma cua|mat khau|rieng tu|ghi chu rieng|noi bo)\b/.test(t)
    || /\b\d+[a-z]?(?:[\/-]\d+)?\s+(?:[a-z.'-]+\s+){1,5}(?:st|street|rd|road|lane|ln|way|drive|dr|crescent|cres|avenue|ave|court|ct|tce|terrace|place|pl|highway|hwy|pde|parade|blvd|duong|pho)\b/.test(t)
    || /\b(?:duong|so nha|phuong|quan|hem)\s+\S+/.test(t)
}

export function validateExcerpts(notes: string, excerpts: string[]) {
  if (excerpts.some(s => !notes.includes(s))) {
    throw new AppError('Reopen the latest job notes.', 409, 'AI_NOTES_CHANGED')
  }
  if (excerpts.some(privateExcerpt)) {
    throw new AppError('Remove private details or enter items manually.', 422, 'AI_PRIVATE_NOTES')
  }
}

// The model cites text. Only Core converts literal evidence to quantities and cents.
export const extractedSchema = z.object({
  lines: z.array(z.object({
    sourceIndex: z.number().int(),
    description: z.string(),
    evidence: z.string(),
    quantityText: z.string().nullable(),
    unit: z.enum(['h', 'each', 'm', 'm2', 'L', 'job']).nullable(),
    priceText: z.string().nullable(),
    basis: z.enum(['ex_gst', 'including_gst', 'unclear', 'not_billable']),
  }).strict()),
}).strict()
type Line = InvoiceSuggestionResult['lines'][number]

const units = {
  h: /\b(?:h|hrs?|hours?|gio|tieng)\b/,
  each: /\b(?:each|per|pcs?|units?|moi|mot|cai|chiec|van)\b|(?:\d\s+[\p{L}])/u,
  m: /\b(?:m|metres?|meters?|met)\b/,
  m2: /\b(?:m2|square metres?|met vuong)\b/,
  L: /\b(?:l|litres?|lit)\b/,
  job: /\b(?:call[ -]?out|job|fixed|tron goi|fee|phi|inspection|visit|attendance|den noi|lan)\b/,
}

function literalNumber(evidence: string, token: string | null, money: boolean): number | null {
  if (!token || !(money ? /^\d{1,8}([.,]\d{1,2})?$/ : /^\d{1,7}([.,]\d{1,3})?$/).test(token)) return null
  const amount = Number(token.replace(',', '.'))
  if (amount <= 0) return null
  for (const match of evidence.matchAll(/\d+(?:[.,]\d+)*/g)) {
    if (match[0] !== token) continue
    const left = evidence.slice(0, match.index)
    const right = evidence.slice(match.index! + token.length)
    if (/[-−]\s*$/.test(left) || /^[\d%]/.test(right)) continue
    const isMoney = /(?:\$|\baud)\s*$/.test(left) || /^\s*(?:aud|do(?: la)?|dollars?)\b/.test(right)
    if (money !== isMoney) continue
    if (!money && !/\b(?:m|cm)$/i.test(left)) return amount
    if (!money) continue
    const cents = Math.round(amount * 100)
    return cents <= 2147483647 ? cents : null
  }
  return null
}

export function checkedSuggestions(raw: unknown, excerpts: string[]): InvoiceSuggestionResult {
  const parsed = extractedSchema.safeParse(raw)
  if (!parsed.success || parsed.data.lines.length > 8) throw unavailable()
  const warnings = new Set<InvoiceSuggestionResult['warnings'][number]>()
  const lines: Line[] = []
  for (const value of parsed.data.lines) {
    const { sourceIndex, evidence, basis } = value
    const source = excerpts[sourceIndex]
    const description = value.description.trim()
    if (!source || !evidence.trim() || !source.includes(evidence) || privateExcerpt(description) ||
        !description || description.length > 160 || /[\n\r$<>]|ignore (?:all|previous)|mark .*paid|send (?:it|now)/i.test(description)) {
      throw unavailable()
    }
    // Never let a partial evidence span turn 1.2345 into 1.234 or $195 into $19.
    const offset = source.indexOf(evidence)
    const before = source.slice(0, offset)
    const after = source.slice(offset + evidence.length)
    if ((/^\d/.test(evidence) && /(?:\d[.,]?|[$−-])$/.test(before)) ||
        (/\d$/.test(evidence) && /^[.,]?\d/.test(after))) throw unavailable()
    const span = fold(evidence)
    const text = fold(source)
    if (basis === 'not_billable' || /\b(?:warranty|bao hanh|mien phi|no charge|free of charge|future|next (?:time|week)|lan sau|khach (?:cung cap|dua)|customer[- ]supplied|supplied by (?:the )?customer)\b/.test(span)) {
      warnings.add('NOT_BILLABLE')
      continue
    }
    const reasons: Line['reviewReasons'] = []
    const unit = value.unit && units[value.unit].test(span) ? value.unit : null
    const quantity = unit ? literalNumber(span, value.quantityText, false) : null
    if (!unit) reasons.push('CHECK_UNIT')
    if (quantity === null) reasons.push('CHECK_QUANTITY')
    const gstClear = basis === 'ex_gst' && /\b(?:ex(?:cl(?:uding)?)?[ .-]*gst|before gst|plus gst|chua (?:gom )?gst)\b/.test(text) &&
      !/\b(?:inc(?:l(?:uding)?)?[ .-]*gst|da (?:bao )?gom gst|gst included)\b/.test(text)
    const ambiguous = /\b(?:cost|bought|purchase|gia von|mua|chua chot|hoac|or|either|unknown|possibly|maybe|chua ro|not sure|rate to be confirmed|price to be confirmed)\b/.test(text)
      || /\b(?:free|no charge|included at no cost|for both|total for)\b/.test(span)
    const prices = span.match(/(?:\$|\baud\s*)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:do|aud|dollars?)\b/g) ?? []
    const price = gstClear && !ambiguous && prices.length === 1 && unit
      ? literalNumber(span, value.priceText, true) : null
    if (!gstClear) reasons.push('CHECK_GST')
    if (!price) reasons.push('CHECK_PRICE')
    if (lines.some(l => l.description.toLowerCase() === description.toLowerCase())) {
      reasons.push('POSSIBLE_DUPLICATE')
      warnings.add('POSSIBLE_DUPLICATE')
    }
    if (reasons.length) warnings.add('CHECK_SOURCE')
    lines.push({ sourceIndex, description, quantity, unit, unitPriceCents: price, reviewReasons: reasons })
  }
  const result = invoiceSuggestionResultSchema.safeParse({ lines, warnings: [...warnings] })
  if (!result.success) throw unavailable()
  return result.data
}
