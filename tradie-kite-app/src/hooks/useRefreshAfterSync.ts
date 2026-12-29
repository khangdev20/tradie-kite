import { useEffect, useRef } from 'react'

// A successful replay replaces temporary rows with server IDs. If a list
// request was already in flight, it may still have read the pre-sync data.
export function useRefreshAfterSync(count: number, read: { pending: boolean; retry: () => void }) {
  const previous = useRef(count)
  const dirty = useRef(false)
  useEffect(() => {
    if (count < previous.current) dirty.current = true
    previous.current = count
    if (dirty.current && !read.pending) {
      dirty.current = false
      read.retry()
    }
  }, [count, read])
}
