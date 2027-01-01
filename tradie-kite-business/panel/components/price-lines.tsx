'use client'

import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { quoteGroups, quoteGroupNames, type QuoteGroup } from '@tradiemate/contracts/panel'
import { Plus, Trash2 } from 'lucide-react'
import { formatAUD } from '../lib/format'
import { EntryField, type FormIssues } from './form-dialog'
import { Button } from './ui/button'
import { Label } from './ui/label'
import { NativeSelect, NativeSelectOption } from './ui/native-select'

const kinds = { labour: 'Labour', material: 'Material', call_out: 'Call-out' } as const

type PriceLine = {
  description: string
  quantity: number
  unitPriceCents: number
  kind: keyof typeof kinds
}

export type EditableLine = {
  key: number
  description: string
  quantity: string
  unitPrice: string
  kind: PriceLine['kind']
  scope?: QuoteGroup | 'optional'
}

export function editableLine(item?: PriceLine & { optionGroup?: QuoteGroup; isOptional?: boolean }, key = 0): EditableLine {
  return {
    ...(item?.isOptional ? { scope: 'optional' as const } : item?.optionGroup ? { scope: item.optionGroup } : {}),
    key, description: item?.description ?? '', quantity: String(item?.quantity ?? 1),
    unitPrice: item ? (item.unitPriceCents / 100).toFixed(2) : '', kind: item?.kind ?? 'labour',
  }
}

/** Parse whole cents from digits. Leave rounding and the calculation of GST to Core. */
export function unitPriceCents(value: string) {
  const price = value.trim()
  const [dollars, fraction = ''] = price.split('.')
  return /^(?:\d+|\d*\.\d{1,2})$/.test(price) ? Number(dollars + fraction.padEnd(2, '0')) : NaN
}

export function priceInput(line: EditableLine): PriceLine {
  const quantity = line.quantity.trim()
  return {
    kind: line.kind, description: line.description.trim(),
    quantity: /^(?:\d+|\d*\.\d{1,3})$/.test(quantity) ? Number(quantity) : NaN,
    unitPriceCents: unitPriceCents(line.unitPrice),
  }
}

export function lineIssue(field: string) {
  if (field === 'unitPriceCents') return 'Enter a price in Australian dollars with up to two decimal places.'
  if (field === 'quantity') return 'Enter a positive quantity with up to three decimal places.'
  return 'Enter a description.'
}

export function PriceLines({ lines, setLines, issues, max = 50, min = 1, showKind = true, kit = false, quote = false }: {
  lines: EditableLine[]
  setLines: Dispatch<SetStateAction<EditableLine[]>>
  issues: FormIssues
  max?: number
  min?: number
  showKind?: boolean
  kit?: boolean
  quote?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const focusIndex = useRef<number | null>(null)
  const nextKey = Math.max(0, ...lines.map(line => line.key + 1))

  useEffect(() => {
    if (focusIndex.current === null) return
    const fields = container.current?.querySelectorAll<HTMLInputElement>('input[name="description"]')
    const target = fields?.[focusIndex.current] ?? container.current?.querySelector<HTMLButtonElement>('[data-add]')
    target?.focus()
    focusIndex.current = null
  }, [lines])

  function edit(index: number, patch: Partial<EditableLine>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line))
  }

  function removeButton(line: EditableLine, index: number) {
    if (lines.length <= min) return null
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Remove line ${index + 1}`}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => {
          focusIndex.current = Math.max(0, Math.min(lines.length - 2, index))
          setLines(current => current.filter(item => item.key !== line.key))
        }}
      >
        <Trash2 className="size-4" aria-hidden="true" />
        Remove line
      </Button>
    )
  }

  return (
    <div ref={container} className="space-y-4">
      {lines.map((line, index) => (
        <fieldset key={line.key} className="min-w-0 space-y-3 border-t pt-3">
          <legend className="pr-2 text-xs font-semibold text-muted-foreground">Line {index + 1}</legend>
          <div className="flex flex-wrap items-center justify-between gap-2 empty:hidden">
            {quote && (
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor={`scope-${line.key}`}>Include in</Label>
                <NativeSelect
                  id={`scope-${line.key}`}
                  aria-invalid={!!issues.items}
                  aria-describedby={issues.items ? 'quote-scope-error' : undefined}
                  value={line.scope ?? ''}
                  onChange={event => edit(index, { scope: (event.target.value || undefined) as EditableLine['scope'] })}
                >
                  <NativeSelectOption value="">Required work</NativeSelectOption>
                  {quoteGroups.map(group => (
                    <NativeSelectOption key={group} value={group}>{quoteGroupNames[group]}</NativeSelectOption>
                  ))}
                  <NativeSelectOption value="optional">Optional extra</NativeSelectOption>
                </NativeSelect>
              </div>
            )}
            {quote && removeButton(line, index)}
          </div>
          <div className={kit || quote ? 'grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)_15rem]' : 'space-y-3'}>
            {showKind && (
              <div className={kit || quote ? 'space-y-1.5' : 'flex flex-wrap items-center justify-between gap-2'}>
                <Label htmlFor={`line-kind-${line.key}`} className="text-sm font-medium text-foreground">
                  Type
                </Label>
                <NativeSelect
                  id={`line-kind-${line.key}`}
                  className={kit || quote ? 'w-32' : 'w-40 max-w-full'}
                  value={line.kind}
                  onChange={event => edit(index, { kind: event.target.value as PriceLine['kind'] })}
                >
                  {Object.entries(kinds).filter(([kind]) => !kit || kind !== 'call_out').map(([key, label]) => (
                    <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
            <EntryField
              label="Description"
              name="description"
              maxLength={250}
              required
              value={line.description}
              onChange={event => edit(index, { description: event.target.value })}
              error={issues[`items.${index}.description`]}
            />
            <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <EntryField
                label="Quantity"
                inputMode="decimal"
                required
                value={line.quantity}
                onChange={event => edit(index, { quantity: event.target.value })}
                error={issues[`items.${index}.quantity`]}
              />
              <EntryField
                label="Unit price (AUD)"
                inputMode="decimal"
                required
                value={line.unitPrice}
                onChange={event => edit(index, { unitPrice: event.target.value })}
                error={issues[`items.${index}.unitPriceCents`]}
              />
            </div>
          </div>
          {!quote && removeButton(line, index)}
        </fieldset>
      ))}
      <Button
        type="button"
        variant="outline"
        data-add=""
        disabled={lines.length >= max}
        onClick={() => {
          focusIndex.current = lines.length
          const item = editableLine(undefined, nextKey)
          setLines(current => [...current, item])
        }}
      >
        <Plus className="size-4" aria-hidden="true" />
        Add line
      </Button>
      {lines.length >= max && (
        <p role="status" className="text-xs text-muted-foreground">Limit of {max} lines reached.</p>
      )}
    </div>
  )
}

export function SavedLines({ items }: { items: Array<Omit<PriceLine, 'kind'> & { kind?: PriceLine['kind'] | null; lineTotalCents?: number }> }) {
  return (
    <ol aria-label="Line items" className="divide-y border-y">
      {items.map((item, index) => (
        <li key={index} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
          <div className="min-w-0 flex-1 basis-40 break-words">
            <p className="font-medium text-foreground">{item.description}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {item.kind && `${kinds[item.kind]} · `}{item.quantity} × {formatAUD(item.unitPriceCents)}
            </p>
          </div>
          {item.lineTotalCents != null && (
            <span className="font-medium tabular-nums text-foreground">{formatAUD(item.lineTotalCents)}</span>
          )}
        </li>
      ))}
    </ol>
  )
}
