// src/utils/gst.ts — CRITICAL: integer cents only. Keep aligned with packages/domain + Core GSTService.
export const GST_RATE = 10 // AU law — immutable

/** Invoice and quote quantities use numeric(10,3). Round each extended price once, in cents. */
export function parseQuantity(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(text)) return null
  const amount = Number(text)
  return amount > 0 && amount <= 9999999.999 ? amount : null
}

export function lineAmountCents(quantity: number, unitPriceCents: number) {
  return Math.round(Math.round(quantity * 1000) * unitPriceCents / 1000)
}

export function calculateGST(subtotalCents: number, gstRegistered = true) {
  if (!Number.isInteger(subtotalCents)) {
    throw new Error('subtotalCents must be integer — no floats')
  }
  if (!gstRegistered) {
    return { subtotal: subtotalCents, gst: 0, total: subtotalCents }
  }
  const gst = Math.round(subtotalCents * GST_RATE / 100)
  return { subtotal: subtotalCents, gst, total: subtotalCents + gst }
}

export function formatAUD(cents: number): string {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(cents / 100)
}

/** GST inside a GST-inclusive total. Display only ("guide only") — Core computes the stored value. */
export function estimateGstFromTotal(totalCents: number): number {
  return Math.round((totalCents * GST_RATE) / (100 + GST_RATE))
}

/** "45", "45.5", "$1,234.50" → 4550 cents; null when it is not a money amount. */
export function parseAmountToCents(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}
