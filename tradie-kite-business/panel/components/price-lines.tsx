'use client'

import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { Button, cn, focusRing } from '@tradiemate/ui'
import { formatAUD } from '../lib/format'
import { EntryField, type FormIssues } from './form-dialog'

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
}

export function editableLine(item?: PriceLine, key = 0): EditableLine {
  return {
    key, description: item?.description ?? '', quantity: String(item?.quantity ?? 1),
    unitPrice: item ? (item.unitPriceCents / 100).toFixed(2) : '', kind: item?.kind ?? 'labour',
  }
}

/** Parse whole cents from digits. Leave rounding and the calculation of GST to Core. */
export function priceInput(line: EditableLine): PriceLine {
  const price = line.unitPrice.trim()
  const [dollars, fraction = ''] = price.split('.')
  const quantity = line.quantity.trim()
  return {
    kind: line.kind, description: line.description.trim(),
    quantity: /^(?:\d+|\d*\.\d{1,3})$/.test(quantity) ? Number(quantity) : NaN,
    unitPriceCents: /^(?:\d+|\d*\.\d{1,2})$/.test(price) ? Number(dollars + fraction.padEnd(2, '0')) : NaN,
  }
}

export function lineIssue(field: string) {
  if (field === 'unitPriceCents') return 'Enter a price in Australian dollars with up to two decimal places.'
  if (field === 'quantity') return 'Enter a positive quantity with up to three decimal places.'
  return 'Enter a description.'
}

export function PriceLines({ lines, setLines, issues, max = 50, min = 1, showKind = true }: {
  lines: EditableLine[]
  setLines: Dispatch<SetStateAction<EditableLine[]>>
  issues: FormIssues
  max?: number
  min?: number
  showKind?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const focusIndex = useRef<number | null>(null)
  // Editing again after review can remount this list with gaps in the keys.
  const nextKey = useRef(Math.max(0, ...lines.map(line => line.key + 1)))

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

  return (
    <div ref={container} className="space-y-4">
      {lines.map((line, index) => (
        <fieldset key={line.key} className="min-w-0 space-y-3 border-t border-tm-os-line pt-2">
          <legend className="pr-2 text-[13px] font-semibold">Line {index + 1}</legend>
          {showKind && (
            <label className="flex min-h-11 flex-wrap items-center justify-between gap-1 text-[13px] font-medium text-tm-os-muted">
              Type
              <select className={cn('min-h-11 w-40 max-w-full rounded-tm-os-control border border-tm-os-control-line bg-tm-surface px-2 text-base text-tm-ink sm:text-sm', focusRing)}
                value={line.kind} onChange={event => edit(index, { kind: event.target.value as PriceLine['kind'] })}>
                {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          )}
          <EntryField label="Description" name="description" maxLength={250} required value={line.description}
            onChange={event => edit(index, { description: event.target.value })} error={issues[`items.${index}.description`]} />
          <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <EntryField label="Quantity" inputMode="decimal" required value={line.quantity}
              onChange={event => edit(index, { quantity: event.target.value })} error={issues[`items.${index}.quantity`]} />
            <EntryField label="Unit price (AUD)" inputMode="decimal" required value={line.unitPrice}
              onChange={event => edit(index, { unitPrice: event.target.value })} error={issues[`items.${index}.unitPriceCents`]} />
          </div>
          {lines.length > min && (
            <Button variant="text" aria-label={`Remove line ${index + 1}`} className="min-h-11! text-tm-danger-text!"
              onClick={() => {
                focusIndex.current = Math.max(0, Math.min(lines.length - 2, index))
                setLines(current => current.filter(item => item.key !== line.key))
              }}>
              Remove line
            </Button>
          )}
        </fieldset>
      ))}
      <Button variant="secondary" icon="plus" data-add disabled={lines.length >= max} className="min-h-11!"
        onClick={() => {
          focusIndex.current = lines.length
          const item = editableLine(undefined, nextKey.current++)
          setLines(current => [...current, item])
        }}>Add line</Button>
      {lines.length >= max && <p role="status" className="text-[13px] text-tm-os-muted">Limit of {max} lines reached.</p>}
    </div>
  )
}

export function SavedLines({ items }: { items: Array<Omit<PriceLine, 'kind'> & { kind?: PriceLine['kind'] | null; lineTotalCents?: number }> }) {
  return (
    <ol aria-label="Line items" className="divide-y divide-tm-os-line border-y border-tm-os-line">
      {items.map((item, index) => (
        <li key={index} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-[13px]">
          <div className="min-w-0 flex-1 basis-40 break-words">
            <p className="font-medium">{item.description}</p>
            <p className="mt-1 text-tm-os-muted">{item.kind && `${kinds[item.kind]} · `}{item.quantity} × {formatAUD(item.unitPriceCents)}</p>
          </div>
          {item.lineTotalCents != null && <span className="tabular-nums">{formatAUD(item.lineTotalCents)}</span>}
        </li>
      ))}
    </ol>
  )
}
