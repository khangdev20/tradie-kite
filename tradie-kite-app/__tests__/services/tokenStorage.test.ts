import { MMKV } from 'react-native-mmkv'
import * as Keychain from 'react-native-keychain'
import { offlineStorage } from '../../src/offline/storage'
import { TokenStorage } from '../../src/services/tokenStorage'

const storage = jest.mocked(MMKV).mock
const legacy = storage.results[storage.calls.findIndex(([config]) => config?.id === 'auth-tokens')].value
const credential = { token: 'test-session', tradieId: 'tradie-a' }
const keychainOptions = { service: 'com.tradiemate.session' }

beforeEach(async () => {
  await TokenStorage.clearSession()
  legacy.clearAll()
  jest.clearAllMocks()
})

function seedLegacyCredential() {
  legacy.set('access_token', credential.token)
  legacy.set('refresh_token', 'test-refresh-only')
  legacy.set('tradie_id', credential.tradieId)
}

it('moves only the access token into secure storage and removes both legacy copies', async () => {
  seedLegacyCredential()

  await expect(TokenStorage.loadSession()).resolves.toEqual(credential)
  expect(TokenStorage.getAccessToken()).toBeNull()
  expect(await Keychain.getGenericPassword(keychainOptions)).toMatchObject({
    username: credential.tradieId,
    password: credential.token,
  })
  expect(legacy.getString('access_token')).toBeUndefined()
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('does not promote a lone refresh token to a session', async () => {
  legacy.set('refresh_token', 'test-refresh-only')
  legacy.set('tradie_id', credential.tradieId)

  await expect(TokenStorage.loadSession()).resolves.toBeNull()
  expect(Keychain.setGenericPassword).not.toHaveBeenCalled()
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('keeps a failed migration resumable without using the legacy token for requests', async () => {
  seedLegacyCredential()
  jest.mocked(Keychain.setGenericPassword).mockRejectedValueOnce(new Error('Device locked'))

  await expect(TokenStorage.loadSession()).rejects.toThrow('Device locked')
  expect(TokenStorage.getAccessToken()).toBeNull()
  expect(legacy.getString('access_token')).toBe(credential.token)

  await expect(TokenStorage.loadSession()).resolves.toEqual(credential)
  expect(legacy.getString('access_token')).toBeUndefined()
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('prefers the secure credential after a partially completed migration', async () => {
  seedLegacyCredential()
  await Keychain.setGenericPassword('tradie-b', 'new-session', keychainOptions)

  await expect(TokenStorage.loadSession()).resolves.toEqual({ token: 'new-session', tradieId: 'tradie-b' })
  expect(legacy.getString('refresh_token')).toBeUndefined()
})

it('keeps unconfirmed creates through expiry but clears them on explicit sign-out', async () => {
  const owner = 'snapshot:tradie-a:org-a:profile-a:'
  const pending = owner + 'pending-create:job'
  await TokenStorage.saveSession(credential, 'Sam')
  offlineStorage.set(pending, 'pending')
  offlineStorage.set(owner + 'jobs', 'cached')

  await TokenStorage.clearSession(credential.token)
  expect(offlineStorage.getString(owner + 'jobs')).toBeUndefined()
  expect(offlineStorage.getString(pending)).toBe('pending')

  await TokenStorage.saveSession(credential, 'Sam')
  await TokenStorage.clearSession()
  expect(offlineStorage.getString(pending)).toBeUndefined()
})

it('retries a failed secure reset before restoring a credential', async () => {
  await TokenStorage.saveSession(credential, 'Sam')
  jest.mocked(Keychain.resetGenericPassword).mockRejectedValueOnce(new Error('Device locked'))

  await expect(TokenStorage.clearSession()).rejects.toThrow('Device locked')
  expect(TokenStorage.getAccessToken()).toBeNull()
  await expect(TokenStorage.loadSession()).resolves.toBeNull()
})
