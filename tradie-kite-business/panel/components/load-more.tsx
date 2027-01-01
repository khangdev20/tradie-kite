'use client'

import { useEffect, useRef } from 'react'
import { Button } from './ui/button'

/**
 * "Load more" for cursor lists (ADR-0039, ADR-0042 D14, ADR-0045).
 * Announces via role="status". Focus moves to the count when the last page arrives.
 */
export function LoadMore({
  loaded,
  noun,
  singular = noun.replace(/s$/, ''),
  total,
  hasMore,
  loading,
  onLoadMore,
}: {
  loaded: number
  noun: string
  singular?: string
  total?: number
  hasMore: boolean
  loading: boolean
  onLoadMore: () => void
}) {
  const statusRef = useRef<HTMLParagraphElement>(null)
  const requested = useRef(false)

  useEffect(() => {
    if (requested.current && !loading && !hasMore) {
      requested.current = false
      statusRef.current?.focus()
    }
  }, [loading, hasMore])

  if (!loaded && !hasMore && !loading) return null

  const unit = loaded === 1 ? singular : noun
  const totalUnit = total === 1 ? singular : noun
  let countText: string
  if (total != null) {
    countText = `Showing ${loaded} of ${total} ${totalUnit}.`
  } else if (hasMore) {
    countText = `Showing ${loaded} so far.`
  } else {
    countText = `Showing ${loaded} ${unit}.`
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p ref={statusRef} role="status" tabIndex={-1} className="outline-none">
        {countText}
      </p>
      {hasMore && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => { requested.current = true; onLoadMore() }}
        >
          {loading ? 'Loading…' : `Load more ${noun}`}
        </Button>
      )}
    </div>
  )
}
