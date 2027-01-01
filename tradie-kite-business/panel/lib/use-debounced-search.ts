'use client'

import { useEffect, useState } from 'react'

export function useDebouncedSearch() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])
  return { query, setQuery, search, searching: query.trim() !== search }
}
