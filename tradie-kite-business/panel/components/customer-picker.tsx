'use client'

import { Button } from './ui/button'
import { useEffect, useRef, useState } from 'react'
import { cn, focusRing } from '@tradiemate/ui'
import type { CustomerDetail } from '../lib/api/facade'
import { useCustomers } from '../lib/queries/facade'
import { EntryField } from './form-dialog'
import { LoadMore } from './load-more'
import { ErrorState, LoadingState } from './states'

export type PickedCustomer = Pick<CustomerDetail, 'id' | 'name' | 'phone' | 'suburb' | 'address'>

export function useCustomerSearch() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])
  return { query, setQuery, search, searching: query.trim() !== search }
}

export function CustomerPicker({ value, onChange, error, locked = false }: {
  value: PickedCustomer | null
  onChange: (customer: PickedCustomer | null) => void
  error?: string
  locked?: boolean
}) {
  const previousId = useRef(value?.id)
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (previousId.current !== value?.id) {
      container.current?.querySelector<HTMLElement>(value ? 'button' : 'input')?.focus()
      previousId.current = value?.id
    }
  }, [value])
  return (
    <div ref={container}>
      {value ? <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tm-os-line pb-3">
        <div className="min-w-0 break-words" role="status">
          <h3 className="text-[13px]! font-medium text-tm-os-muted">Customer</h3>
          <p className="font-semibold">{value.name}</p>
          <p className="text-[13px] text-tm-os-muted">{value.phone}{value.suburb && ` · ${value.suburb}`}</p>
        </div>
        {!locked && <Button type="button" variant="secondary" className="min-h-11!" onClick={() => onChange(null)}>Change customer</Button>}
      </div> : <CustomerResults error={error} onSelect={onChange} />}
    </div>
  )
}

function CustomerResults({ error, onSelect }: { error?: string; onSelect: (customer: PickedCustomer) => void }) {
  const { query, setQuery, search, searching } = useCustomerSearch()
  const customers = useCustomers(false, search)
  return (
    <div>
      <EntryField type="search" label="Find a customer" placeholder="Name, suburb or phone" maxLength={200}
        value={query} onChange={(event) => setQuery(event.target.value)} error={error} />
      {searching || customers.isLoading ? <LoadingState label="Finding customers" rows={2} />
        : customers.error ? <ErrorState message={customers.error.message} onRetry={() => customers.refetch()} />
          : !customers.items.length ? <p role="status" className="mt-2 text-[13px] text-tm-os-muted">No customers found.</p>
            : <div className="mt-2 max-h-44 overflow-y-auto rounded-tm-os-control border border-tm-os-line">
              {customers.items.map((customer) => (
                <Button unstyled type="button" key={customer.id} onClick={() => onSelect(customer)}
                  className={cn('block min-h-12 w-full border-b border-tm-os-row-line px-3 py-2 text-left last:border-0 hover:bg-tm-os-row-hover focus-visible:outline-offset-[-3px]!', focusRing)}>
                  <span className="block break-words font-medium">{customer.name}</span>
                  <span className="block text-[13px] text-tm-os-muted">{customer.phone}{customer.suburb && ` · ${customer.suburb}`}</span>
                </Button>
              ))}
            </div>}
      {!searching && customers.hasNextPage && <LoadMore loaded={customers.items.length} noun="customers" hasMore
        loading={customers.isFetchingNextPage} onLoadMore={() => { void customers.fetchNextPage() }} />}
    </div>
  )
}
