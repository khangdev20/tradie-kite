import { useReducedMotion } from '@tradiemate/ui-native'

const standard = { headerShown: false } as const
const reduced = { ...standard, animation: 'none' } as const

/** Keep native transitions unless the user requests reduced motion. */
export function useStackOptions() {
  return useReducedMotion() ? reduced : standard
}
