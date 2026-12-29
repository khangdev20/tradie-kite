'use client'

import { MatchDraftProvider } from '@/lib/match-draft'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <MatchDraftProvider>{children}</MatchDraftProvider>
    </QueryClientProvider>
  )
}
