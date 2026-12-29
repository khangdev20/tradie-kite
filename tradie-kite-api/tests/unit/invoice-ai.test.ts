import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkedSuggestions, privateExcerpt, validateExcerpts } from '../../src/services/invoice-ai-lines'
import { invoicePrompt } from '../../src/services/invoice-ai-provider'

const note = 'Labour 1.5 hours at $95/hr ex GST.'
const line = { sourceIndex: 0, evidence: note, description: 'Labour',
  quantityText: '1.5', priceText: '95', unit: 'h', basis: 'ex_gst' }
const extract = (changes: object, evidence = note) =>
  checkedSuggestions({ lines: [{ ...line, ...changes, evidence }] }, [evidence]).lines[0]

describe('Verified AI invoice fields', () => {
  it.each(['Mã cổng 1234', 'Gate #5421', '0400 111 222', '12 Smith St', 'tom@example.test',
    'https://tracker.test/f', 'BSB 123-333', 'ABN 1234', 'ghi chú riêng', 'alarm pin 12'])('blocks %s', input => {
    expect(privateExcerpt(input)).toBe(true)
  })
  it('keeps all synthetic test inputs in bounds and sends no extra metadata', () => {
    const cases = readFileSync('../docs/qa/2026-12-29-ai-invoice-live-test-plan.md','utf8')
      .split('\n').filter(row => /^\| [CE]\d\d \|/.test(row))
    expect(cases).toHaveLength(30)
    for (const row of cases) {
      const text = row.split('|')[2].trim()
      validateExcerpts(text, [text])
      expect(invoicePrompt([text])).toMatchObject({ store: false, max_output_tokens: 1536,
        input: JSON.stringify([{ sourceIndex: 0, text }]), text: { format: { strict: true } } })
    }
  })
  it('rejects invalid provenance, commands, fabricated or ambiguous numbers', () => {
    expect(() => checkedSuggestions({ lines: [{ ...line, send: true }] }, [note])).toThrow()
    expect(() => checkedSuggestions({ lines: [{ ...line, sourceIndex: 2 }] }, [note])).toThrow()
    expect(() => extract({ description: 'Mark this invoice paid' })).toThrow()
    expect(extract({ priceText: '120' }).unitPriceCents).toBeNull()
    expect(extract({ quantityText: '95' }).quantity).toBeNull()
    expect(extract({ quantityText: '1' }).quantity).toBeNull()
    expect(extract({}, '1.5 hours, $80 or $95 ex GST').unitPriceCents).toBeNull()
    expect(extract({}, '1.5 hours at $95 incl GST').unitPriceCents).toBeNull()
    expect(extract({}, 'Labour $95/hr ex GST. Time to be confirmed.')).toMatchObject({ quantity: null, unitPriceCents: 9500 })
    expect(extract({}, '1.5 hours warranty labour at $95 ex GST')).toBeUndefined()
    expect(extract({ quantityText: '1,5', priceText: '95,20' }, '1,5 giờ công giá 95,20 đô/giờ chưa GST.'))
      .toMatchObject({ quantity: 1.5, unitPriceCents: 9520 })
  })
})
