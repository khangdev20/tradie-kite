import { calculateFromSubtotal } from './gst'

export const quoteGroups = ['good', 'better', 'best'] as const
export type QuoteGroup = typeof quoteGroups[number]
export const quoteGroupNames = { good: 'Good', better: 'Better', best: 'Best' } as const

export type QuoteOption = { optionGroup?: QuoteGroup; isOptional?: boolean }
export type QuoteSelection = { optionGroup?: QuoteGroup; optionalIndexes: number[] }
type PricedLine = QuoteOption & { lineTotalCents: number }

export function offeredGroups(items: readonly QuoteOption[]) {
  return quoteGroups.filter(group => items.some(item => item.optionGroup === group))
}

export function includedInQuote(line: QuoteOption, index: number, selection: QuoteSelection) {
  if (line.isOptional) return selection.optionalIndexes.includes(index)
  return !line.optionGroup || line.optionGroup === selection.optionGroup
}

/** Optional indexes are positions in the immutable, ordered offer, never database IDs. */
export function validSelection(items: readonly QuoteOption[], selection: QuoteSelection) {
  const groups = offeredGroups(items)
  const { optionGroup, optionalIndexes } = selection
  return (optionGroup ? groups.includes(optionGroup) : groups.length === 0)
    && new Set(optionalIndexes).size === optionalIndexes.length
    && optionalIndexes.every(index => Number.isInteger(index) && items[index]?.isOptional === true)
}

/** Sum selected net cents before rounding GST once, as for a fixed-price invoice. */
export function quoteSelectionTotals(items: readonly PricedLine[], gstRegistered: boolean, selection: QuoteSelection) {
  const net = items.reduce((sum, item, index) =>
    sum + (includedInQuote(item, index, selection) ? item.lineTotalCents : 0), 0)
  const { total, gst } = calculateFromSubtotal(net, gstRegistered)
  return { totalCents: total, gstCents: gst }
}

export function quoteAlternatives(items: readonly PricedLine[], gstRegistered: boolean, optionalIndexes: number[] = []) {
  return offeredGroups(items).map(optionGroup => ({
    optionGroup, ...quoteSelectionTotals(items, gstRegistered, { optionGroup, optionalIndexes }),
  }))
}

/** Percentage terms are basis points of the GST-inclusive, accepted price. */
export function quoteDeposit(totalCents: number, fixedCents = 0, percentBps?: number | null) {
  return percentBps == null ? fixedCents : Math.round(totalCents * percentBps / 10_000)
}
