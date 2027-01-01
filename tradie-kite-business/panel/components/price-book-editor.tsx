'use client'

import { useId, useState } from 'react'
import { priceBookItemSchema, priceBookTotal, type PriceBookEntry, type PriceBookItem } from '@tradiemate/contracts/panel'
import type { PriceBookChange } from '../lib/api/facade'
import { formatAUD } from '../lib/format'
import { useChangePriceBook } from '../lib/queries/facade'
import { EntryField, FormDialog, useIntentKey, type FormIssues } from './form-dialog'
import { editableLine, lineIssue, priceInput, PriceLines, unitPriceCents } from './price-lines'
import { Label } from './ui/label'
import { NativeSelect, NativeSelectOption } from './ui/native-select'

export const itemKinds = { LABOUR: 'Labour', MATERIAL: 'Material', KIT: 'Kit' } as const

export type EditorAction = { type: 'new' } | { type: 'edit' | 'archive'; entry: PriceBookEntry }

export function PriceBookEditor({ action, gstRegistered, onCancel, onSaved }: {
  action: EditorAction
  gstRegistered: boolean
  onCancel: () => void
  onSaved: (message: string) => void
}) {
  const entry = action.type === 'new' ? undefined : action.entry
  const item = entry?.item
  const [name, setName] = useState(item?.name ?? '')
  const [kind, setKind] = useState<PriceBookItem['itemKind']>(item?.itemKind ?? 'LABOUR')
  const [included, setIncluded] = useState(item?.gstIncluded ?? false)
  const [unitPrice, setUnitPrice] = useState(item && item.itemKind !== 'KIT' ? (item.unitPriceCents / 100).toFixed(2) : '')
  const [lines, setLines] = useState(() => item?.itemKind === 'KIT' ? item.kitLines.map(editableLine)
    : [editableLine(), { ...editableLine(undefined, 1), kind: 'material' as const }])
  const [issues, setIssues] = useState<FormIssues>({})
  const intent = useIntentKey()
  const save = useChangePriceBook()
  const typeId = useId()
  const taxId = useId()

  function submit(change: PriceBookChange) {
    save.mutate({ change, key: intent(change) }, {
      onSuccess: () => onSaved(change.method === 'DELETE' ? 'Item archived.' : 'Saved to Price Book.'),
    })
  }

  if (action.type === 'archive') {
    const { id, revision, item } = action.entry
    return (
      <FormDialog title="Archive item?" submitLabel="Archive item" pending={save.isPending} dirty={false}
        onCancel={onCancel} error={save.error?.message} onSubmit={() => submit({ method: 'DELETE', id, revision })}>
        <p className="break-words text-sm">
          <strong>{item.name}</strong> will no longer appear in Price Book. Existing quotes and invoices will stay the same.
        </p>
      </FormDialog>
    )
  }

  const result = priceBookItemSchema.safeParse({
    name, itemKind: kind, gstIncluded: included,
    ...(kind === 'KIT' ? { kitLines: lines.map(priceInput) }
      : { unitPriceCents: unitPriceCents(unitPrice) }),
  })

  function write() {
    if (!result.success) {
      const errors: FormIssues = {}
      for (const { path } of result.error.issues) {
        if (path[0] === 'kitLines') errors[['items', ...path.slice(1)].join('.')] = lineIssue(String(path[2]))
        else if (path[0] === 'name') errors.name = 'Enter an item name.'
        else if (path[0] === 'unitPriceCents') errors.price = lineIssue('unitPriceCents')
        else errors.total = 'Reduce the kit price or quantities.'
      }
      setIssues(errors)
      return
    }
    setIssues({})
    submit(entry
      ? { method: 'PUT', id: entry.id, body: { revision: entry.revision, item: result.data } }
      : { method: 'POST', body: result.data })
  }

  return (
    <FormDialog wide={kind === 'KIT'} title={entry ? 'Edit Price Book item' : 'New Price Book item'} submitLabel="Save item"
      onSubmit={write} pending={save.isPending} error={save.error?.message ?? issues.total}
      issues={issues} onCancel={onCancel}
      dirty={item?.itemKind === 'KIT' && lines.length !== item.kitLines.length ? true : undefined}>
      <EntryField label="Item name" name="name" required maxLength={250} value={name}
        onChange={event => setName(event.target.value)} error={issues.name} />
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1.5">
          <Label htmlFor={typeId}>Item type</Label>
          <NativeSelect id={typeId} value={kind} onChange={event => {
            setKind(event.target.value as PriceBookItem['itemKind'])
            setIssues({})
          }}>
            {Object.entries(itemKinds).map(([key, label]) =>
              <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={taxId}>Prices in AUD</Label>
          <NativeSelect id={taxId} value={included ? 'incl' : 'ex'} onChange={event => setIncluded(event.target.value === 'incl')}>
            <NativeSelectOption value="ex">Ex GST</NativeSelectOption>
            <NativeSelectOption value="incl">GST included</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      {!gstRegistered && <p className="text-sm text-muted-foreground">Your business doesn’t charge GST. Prices are copied as entered.</p>}
      {kind === 'KIT' ? (
        <>
          <p className="text-sm text-muted-foreground">Use 2 to 50 lines. You can edit them again in each draft.</p>
          <PriceLines lines={lines} setLines={setLines} issues={issues} min={2} kit />
          {result.success && <p role="status" className="text-sm font-semibold tabular-nums">
            Kit total · AUD {formatAUD(priceBookTotal(result.data))} {included ? 'GST included' : 'ex GST'}
          </p>}
        </>
      ) : (
        <EntryField label="Unit price (AUD)" inputMode="decimal" required value={unitPrice}
          onChange={event => setUnitPrice(event.target.value)} error={issues.price} />
      )}
      {entry && <p className="text-sm text-muted-foreground">Changes apply to future insertions only.</p>}
    </FormDialog>
  )
}
