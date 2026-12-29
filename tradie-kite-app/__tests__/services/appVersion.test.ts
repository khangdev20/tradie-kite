import { TurboModuleRegistry } from 'react-native'
import { getAppVersion } from '../../src/services/appVersion'

afterEach(() => jest.restoreAllMocks())

it('reads the native release, not the bundle identifier or the JS package version', async () => {
  const native = { getConstants: () => ({}), fetchNativeRelease: jest.fn().mockResolvedValue({ version: '2.4.1', build: '103' }) }
  const get = jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(native)
  await expect(getAppVersion()).resolves.toBe('2.4.1')
  expect(get).toHaveBeenCalledWith('RNSentry')
})

it('omits the version when the native module or its data is unavailable', async () => {
  const get = jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null)
  await expect(getAppVersion()).resolves.toBeUndefined()
  const missing = { getConstants: () => ({}), fetchNativeRelease: jest.fn().mockRejectedValue(new Error('Unavailable')) }
  get.mockReturnValue(missing)
  await expect(getAppVersion()).resolves.toBeUndefined()
})
