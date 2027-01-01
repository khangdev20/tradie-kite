'use client'

import { useEffect, useRef, useState } from 'react'
import type { CustomerDetail } from '../lib/api/facade'
import { useCustomers } from '../lib/queries/facade'
import { EntryField } from './form-dialog'
import { LoadMore } from './load-more'
import { ErrorState, LoadingState } from './states'
import { Button } from './ui/button'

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
      {value ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
          <div className="min-w-0 break-words" role="status">
            <h3 className="text-xs font-medium text-muted-foreground">Customer</h3>
            <p className="font-semibold text-foreground">{value.name}</p>
            <p className="text-xs text-muted-foreground">
              {value.phone}{value.suburb && ` · ${value.suburb}`}
            </p>
          </div>
          {!locked && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
              Change customer
            </Button>
          )}
        </div>
      ) : (
        <CustomerResults error={error} onSelect={onChange} />
      )}
    </div>
  )
}

function CustomerResults({ error, onSelect }: { error?: string; onSelect: (customer: PickedCustomer) => void }) {
  const { query, setQuery, search, searching } = useCustomerSearch()
  const customers = useCustomers(false, search)
  return (
    <div className="space-y-2">
      <EntryField
        type="search"
        label="Find a customer"
        placeholder="Name, suburb or phone"
        maxLength={200}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        error={error}
      />
      {searching || customers.isLoading ? (
        <LoadingState label="Finding customers" rows={2} />
      ) : customers.error ? (
        <ErrorState message={customers.error.message} onRetry={() => customers.refetch()} />
      ) : !customers.items.length ? (
        <p role="status" className="text-sm text-muted-foreground">No customers found.</p>
      ) : (
        <div className="max-h-48 overflow-y-auto divide-y rounded-md border bg-background">
          {customers.items.map((customer) => (
            <button
              type="button"
              key={customer.id}
              onClick={() => onSelect(customer)}
              className="block min-h-12 w-full px-3 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className="block break-words text-sm font-medium text-foreground">{customer.name}</span>
              <span className="block text-xs text-muted-foreground">
                {customer.phone}{customer.suburb && ` · ${customer.suburb}`}
              </span>
            </button>
          ))}
        </div>
      )}
      {!searching && customers.hasNextPage && (
        <LoadMore
          loaded={customers.items.length}
          noun="customers"
          hasMore
          loading={customers.isFetchingNextPage}
          onLoadMore={() => { void customers.fetchNextPage() }}
        />
      )}
    </div>
  )
}
