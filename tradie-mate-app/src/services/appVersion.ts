import { TurboModuleRegistry } from 'react-native'
import type { Spec } from '@sentry/react-native/dist/js/NativeRNSentry'

// Read CFBundleShortVersionString / versionName from the installed binary.
// This native getter does not require enabling crash reporting.
export async function getAppVersion(): Promise<string | undefined> {
  try {
    const release = await TurboModuleRegistry.get<Spec>('RNSentry')?.fetchNativeRelease()
    return release?.version?.trim() || undefined
  } catch {
    return undefined
  }
}
