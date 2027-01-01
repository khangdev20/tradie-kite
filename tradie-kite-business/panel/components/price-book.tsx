'use client'

import { useId, useRef, useState, type ComponentProps } from 'react'
import { Archive, BookOpen, Boxes, Package, Pencil, Plus, Wrench, X } from 'lucide-react'
import { quoteGroupNames, priceBookLines, priceBookTotal, type KitLine, type PriceBookEntry } from '@tradiemate/contracts/panel'
import { formatAUD } from '../lib/format'
import { usePriceBook } from '../lib/queries/facade'
import { useDebouncedSearch } from '../lib/use-debounced-search'
import { SearchField } from './form-controls'
import { LoadMore } from './load-more'
import { itemKinds, PriceBookEditor, type EditorAction } from './price-book-editor'
import { editableLine, PriceLines } from './price-lines'
import { ErrorState, LoadingState } from './states'
import { Button } from './ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'

type Picker = {
  remaining: number
  gstRegistered?: boolean
  insert: (name: string, lines: KitLine[]) => void
}

const icons = { LABOUR: Wrench, MATERIAL: Package, KIT: Boxes }

function PriceRow({ entry, picker, onEdit, onArchive, gstRegistered }: {
  entry: PriceBookEntry
  picker?: Picker
  onEdit: () => void
  onArchive: () => void
  gstRegistered: boolean
}) {
  const { item } = entry
  const Icon = icons[item.itemKind]
  const count = item.itemKind === 'KIT' ? item.kitLines.length : 1
  const full = picker && count > picker.remaining
  return (
    <li className="flex min-w-0 items-center gap-1 border-b last:border-0">
      <button type="button" disabled={full}
        className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-2 py-3 text-left text-sm outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() => picker ? picker.insert(item.name, priceBookLines(item, gstRegistered)) : onEdit()}>
        <span className="flex min-w-0 flex-1 basis-48 items-start gap-3">
          <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-muted sm:flex">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <span className="block font-medium">{item.name}</span>
            <span className="block text-xs text-muted-foreground">
              {itemKinds[item.itemKind]}{item.itemKind === 'KIT' && ` · ${count} lines`}
            </span>
            {item.itemKind === 'KIT' && (
              <span className="block text-xs leading-5 text-muted-foreground">
                {item.kitLines.map(line => `${line.quantity} × ${line.description}`).join(' · ')}
              </span>
            )}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-3 sm:ml-auto sm:text-right">
          <span>
            <span className="block font-medium tabular-nums">AUD {formatAUD(priceBookTotal(item))}</span>
            <span className="block text-xs text-muted-foreground">{item.gstIncluded ? 'GST included' : 'Ex GST'}</span>
          </span>
          {full ? <span className="text-xs">Only {picker.remaining} lines left</span> : picker ? (
            <span className="flex items-center gap-1 font-medium"><Plus className="size-4" aria-hidden="true" />Add</span>
          ) : (
            <><Pencil className="size-4" aria-hidden="true" /><span className="sr-only">Edit</span></>
          )}
        </span>
      </button>
      {!picker && (
        <Button type="button" size="icon" variant="ghost" aria-label={`Archive ${item.name}`} title="Archive item" onClick={onArchive}>
          <Archive aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

function PriceBookList({ picker }: { picker?: Picker }) {
  const heading = useId()
  const { query, setQuery, search, searching } = useDebouncedSearch()
  const [action, setAction] = useState<EditorAction>()
  const [notice, setNotice] = useState('')
  const book = usePriceBook(search)
  const mismatch = picker?.gstRegistered !== undefined && book.gstRegistered !== undefined &&
    picker.gstRegistered !== book.gstRegistered

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <SearchField label="Search Price Book" placeholder="Search items or kit lines" maxLength={100}
          wrapperClassName="flex-1 basis-56" value={query} className="min-h-11"
          onChange={event => { setQuery(event.target.value); setNotice('') }}
          onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} />
        {!picker && (
          <Button type="button" disabled={book.gstRegistered === undefined} onClick={() => setAction({ type: 'new' })}>
            <Plus aria-hidden="true" />New item
          </Button>
        )}
      </div>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      <section aria-labelledby={heading} className="min-w-0">
        <h3 id={heading} className="sr-only">Price Book results</h3>
        {searching || book.isLoading || (book.isFetching && !book.isFetchingNextPage) ? (
          <LoadingState label="Searching Price Book" rows={2} />
        ) : book.error ? (
          <ErrorState message={book.error.message} onRetry={() => book.refetch()} />
        ) : mismatch ? (
          <p role="alert" className="text-sm">Your GST registration changed. Reopen this draft before adding prices.</p>
        ) : !book.items.length ? (
          <p role="status" className="py-6 text-center text-sm text-muted-foreground">
            {search ? 'No matching items. Try a different name.' : picker
              ? 'No saved items yet. Open Price Book on Quotes to add your first item.'
              : 'Save labour, materials or a kit of items to reuse across quotes and invoices.'}
          </p>
        ) : (
          <>
            {picker && <p className="mb-2 text-xs leading-5 text-muted-foreground">
              {book.gstRegistered
                ? 'Prices are added ex GST. GST-inclusive unit prices are converted to the nearest cent.'
                : 'Prices are added as entered. Your business doesn’t charge GST.'}
            </p>}
            <ul>
              {book.items.map(entry => <PriceRow key={entry.id} entry={entry} picker={picker}
                gstRegistered={!!book.gstRegistered} onEdit={() => setAction({ type: 'edit', entry })}
                onArchive={() => setAction({ type: 'archive', entry })} />)}
            </ul>
            {book.hasNextPage && <LoadMore loaded={book.items.length} noun="items" hasMore
              loading={book.isFetchingNextPage} onLoadMore={() => { void book.fetchNextPage() }} />}
          </>
        )}
      </section>
      {action && <PriceBookEditor action={action} gstRegistered={!!book.gstRegistered}
        onCancel={() => setAction(undefined)} onSaved={message => { setAction(undefined); setNotice(message) }} />}
    </>
  )
}

export function PriceBookButton({ picker }: { picker?: Picker }) {
  const [open, setOpen] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const title = picker ? 'Add from Price Book' : 'Price Book'
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={picker?.remaining === 0}>
          <BookOpen aria-hidden="true" />{title}
        </Button>
      </DialogTrigger>
      <DialogContent ref={content} showCloseButton={false}
        onOpenAutoFocus={event => {
          event.preventDefault()
          content.current?.querySelector('input')?.focus()
        }}
        className="max-h-[90dvh] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader className="text-left">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle>{title}</DialogTitle>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Close Price Book"><X aria-hidden="true" /></Button>
            </DialogClose>
          </div>
          <DialogDescription>{picker
            ? 'Choose an item to add editable lines to this draft.'
            : 'Manage labour, materials and kits for quotes and invoices.'}</DialogDescription>
        </DialogHeader>
        <PriceBookList picker={picker && { ...picker, insert(name, lines) { picker.insert(name, lines); setOpen(false) } }} />
      </DialogContent>
    </Dialog>
  )
}

export function DocumentLines({ gstRegistered, onInserted, ...props }: ComponentProps<typeof PriceLines> & {
  gstRegistered?: boolean
  onInserted: () => void
}) {
  const { lines, max = 50, setLines } = props
  const [notice, setNotice] = useState('')
  // Fill an untouched package placeholder as a unit, preserving every partially entered line.
  const target = lines.findIndex(line => (lines.length === 1 || (props.quote && line.scope)) &&
    !line.description && !line.unitPrice && line.quantity === '1' && line.kind === 'labour')
  const scope = lines[target]?.scope
  const remaining = max - lines.length + (target === -1 ? 0 : 1)
  function insert(name: string, items: KitLine[]) {
    const next = Math.max(0, ...lines.map(line => line.key + 1))
    const updated = [...lines]
    updated.splice(target === -1 ? lines.length : target, target === -1 ? 0 : 1,
      ...items.map((item, i) => ({ ...editableLine(item, next + i), scope })))
    setLines(updated)
    onInserted()
    setNotice(`Added ${name} · ${items.length} ${items.length === 1 ? 'line' : 'lines'}. Edits here only affect this draft.`)
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <PriceBookButton picker={{ remaining: Math.max(0, remaining), gstRegistered, insert }} />
        {scope && <span className="text-sm text-muted-foreground">Adding to {scope === 'optional' ? 'optional extras' : quoteGroupNames[scope]}</span>}
      </div>
      <p role="status" className="break-words text-xs text-muted-foreground empty:hidden">{notice}</p>
      <PriceLines {...props} />
    </div>
  )
}
