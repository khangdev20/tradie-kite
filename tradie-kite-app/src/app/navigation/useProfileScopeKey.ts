import { useAuthStore } from '../../store/auth.store'

// Today and Profile stay mounted across account changes. Discard their private detail routes.
export function useProfileScopeKey() {
  return useAuthStore(state => {
    const profile = state.profileContext?.activeProfile
    return JSON.stringify([state.tradieId, profile?.orgId, profile?.id, profile?.role])
  })
}
