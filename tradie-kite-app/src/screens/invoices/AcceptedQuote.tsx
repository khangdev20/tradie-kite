import React from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { AppText, makeStyles } from '@tradiemate/ui-native'
import { calculateGST, formatAUD, lineAmountCents, parseQuantity } from '../../utils/gst'
import type { Quote } from './quotes'

export type InvoiceQuote = Pick<Quote, 'id' | 'items' | 'gstCents' | 'totalCents' | 'createdAt'>

export function readInvoiceQuotes(value: unknown): InvoiceQuote[] {
  if (value === undefined) return [] // Existing Core versions and local jobs.
  if (!Array.isArray(value) || !value.every((quote: InvoiceQuote) => {
    if (!quote?.id || !Number.isSafeInteger(quote.totalCents) || !Number.isSafeInteger(quote.gstCents) ||
        !Array.isArray(quote.items) || !quote.items.length) return false
    return quote.items.every(line => line?.description?.trim() && parseQuantity(String(line.quantity)) === line.quantity &&
      Number.isSafeInteger(line.unitPriceCents) && line.unitPriceCents >= 0 &&
      line.lineTotalCents === lineAmountCents(line.quantity, line.unitPriceCents)) &&
      quote.items.reduce((sum, line) => sum + line.lineTotalCents, 0) + quote.gstCents === quote.totalCents
  })) throw new Error('Check the accepted quote before invoicing.')
  return value
}

type Props = {
  choices: InvoiceQuote[]
  selected?: InvoiceQuote
  onSelect: (id: string) => void
  gstRegistered: boolean
}

export function AcceptedQuote({ choices, selected, onSelect, gstRegistered }: Props) {
  const styles = useStyles()
  const { width, fontScale } = useWindowDimensions()
  const stacked = width < 320 * fontScale
  const current = selected && calculateGST(selected.totalCents - selected.gstCents, gstRegistered)
  return (
    <View style={styles.group}>
      <View style={styles.row}>
        <AppText accessibilityRole="header" variant="navTitle">
          {selected ? 'Accepted quote' : 'Choose an accepted quote'}
        </AppText>
        {selected && (
          <View style={styles.price}>
            <AppText variant="navTitle" align="right" tabular>{formatAUD(selected.totalCents)}</AppText>
            <AppText variant="label" tone="muted" align="right">
              {selected.gstCents ? `Incl. ${formatAUD(selected.gstCents)} GST` : 'No GST'}
            </AppText>
          </View>
        )}
      </View>
      {choices.length > 1 && choices.map((choice, i) => (
        <Pressable
          key={choice.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected?.id === choice.id }}
          onPress={() => onSelect(choice.id)}
          style={[styles.row, styles.choice, selected?.id === choice.id && styles.active]}
        >
          <View style={[styles.description, stacked && styles.fullWidth]}>
            <AppText variant="bodyStrong">{i + 1}. {choice.items[0].description}</AppText>
            <AppText variant="label" tone="muted">
              {selected?.id === choice.id ? 'Selected · ' : ''}
              {new Date(choice.createdAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}
              {' · '}{choice.items.length === 1 ? '1 item' : `${choice.items.length} items`}
            </AppText>
          </View>
          <AppText variant="bodyStrong" style={styles.price} tabular>{formatAUD(choice.totalCents)}</AppText>
        </Pressable>
      ))}
      {selected?.items.map((line, index) => (
        <View key={index} style={[styles.row, styles.line]} accessible>
          <View style={[styles.description, stacked && styles.fullWidth]}>
            <AppText variant="bodyStrong">{line.description}</AppText>
            <AppText variant="label" tone="muted">
              {line.kind === 'labour' ? 'Labour' : line.kind === 'material' ? 'Material' : 'Call-out'}
              {' · '}{line.quantity} × {formatAUD(line.unitPriceCents)}
            </AppText>
          </View>
          <AppText variant="bodyStrong" style={styles.price} align="right" tabular>{formatAUD(line.lineTotalCents)}</AppText>
        </View>
      ))}
      {selected && current && current.gst !== selected.gstCents && (
        <AppText variant="bodyStrong" accessibilityRole="alert">
          GST has changed since approval. These items now total {formatAUD(current.total)}. Review with your customer.
        </AppText>
      )}
    </View>
  )
}

const useStyles = makeStyles(t => ({
  group: { gap: t.space.sm, paddingBottom: t.space.sm, borderBottomWidth: 1, borderBottomColor: t.colors.hairline },
  price: { marginLeft: 'auto', maxWidth: '100%' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space.s },
  line: { borderTopWidth: 1, borderTopColor: t.colors.hairline, paddingTop: t.space.s },
  description: { flexGrow: 1, flexBasis: '55%', gap: t.space.xs },
  fullWidth: { flexBasis: '100%' },
  choice: { minHeight: 48, padding: t.space.s, borderRadius: t.radius.control, borderWidth: 1, borderColor: t.colors.hairline },
  active: { borderColor: t.colors.accentText, borderWidth: 2 },
}))
