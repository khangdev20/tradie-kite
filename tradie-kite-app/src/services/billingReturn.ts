import { AppState, Linking } from 'react-native'
import type { QueryClient } from '@tanstack/react-query'

// A return link can be opened by anyone. Only Core decides which plan is active.
export function watchBillingReturns(client: QueryClient, tradieId: string, profileId: string) {
  const queryKey = ['subscription', tradieId, profileId]
  const refresh = () => {
    client.invalidateQueries({ queryKey, exact: true }, { cancelRefetch: false })
  }
  let retries: ReturnType<typeof setTimeout>[] = []
  let initialPending = true
  const handleReturn = (url: string | null) => {
    const outcome = url?.match(/^tradiemate:\/\/billing\/(success|cancel|portal)\/?$/)?.[1]
    if (!outcome) return
    retries.forEach(clearTimeout)
    refresh()
    // The browser can return before the signed subscription webhook is processed.
    retries = outcome === 'cancel' ? [] : [1500, 5000].map(delay => setTimeout(refresh, delay))
  }
  const links = Linking.addEventListener('url', ({ url }) => {
    initialPending = false
    handleReturn(url)
  })
  Linking.getInitialURL().then(url => {
    if (initialPending) handleReturn(url)
  }).catch(() => {})
  const foreground = AppState.addEventListener('change', state => {
    if (state === 'active') refresh()
  })
  return () => {
    initialPending = false
    links.remove()
    foreground.remove()
    retries.forEach(clearTimeout)
  }
}
