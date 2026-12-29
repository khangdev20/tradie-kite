import {
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectPayouts,
  loadConnectAndInitialize,
  type StripeConnectInstance,
} from '@stripe/stripe-react-native'
import type { Palette } from '@tradiemate/ui-native'
import { AppConfig } from '../constants/config'

export type ConnectAppearance = NonNullable<
  Parameters<typeof loadConnectAndInitialize>[0]['appearance']
>

const PLACEHOLDER_KEYS = new Set(['', 'pk_test_sample', 'pk_test_placeholder'])

export function isConfiguredStripePublishableKey(key: string | undefined | null): key is string {
  if (!key) return false
  const trimmed = key.trim()
  if (PLACEHOLDER_KEYS.has(trimmed)) return false
  return /^pk_(test|live)_[A-Za-z0-9]+/.test(trimmed)
}

/** True when a real Stripe publishable key is present and the native Connect onboarding SDK exports are available. */
export function canUseEmbeddedConnect(): boolean {
  return (
    isConfiguredStripePublishableKey(AppConfig.stripePublishableKey) &&
    typeof loadConnectAndInitialize === 'function' &&
    typeof ConnectComponentsProvider === 'function' &&
    typeof ConnectAccountOnboarding === 'function'
  )
}

/** True when a real Stripe publishable key is present and the native ConnectPayouts SDK export is available. */
export function canUseEmbeddedPayouts(): boolean {
  return (
    isConfiguredStripePublishableKey(AppConfig.stripePublishableKey) &&
    typeof loadConnectAndInitialize === 'function' &&
    typeof ConnectComponentsProvider === 'function' &&
    typeof ConnectPayouts === 'function'
  )
}

/** Maps TradieKite Brand Pack 01A Light/Dark palette tokens to Stripe Connect AppearanceOptions. */
export function buildConnectAppearance(colors: Palette): ConnectAppearance {
  return {
    overlays: 'dialog',
    variables: {
      colorPrimary: colors.accent,
      colorBackground: colors.bg,
      colorText: colors.text,
      colorSecondaryText: colors.textMuted,
      colorDanger: colors.dangerText,
      colorBorder: colors.hairline,
      formBackgroundColor: colors.surface,
      formHighlightColorBorder: colors.accent,
      formAccentColor: colors.accent,
      offsetBackgroundColor: colors.fill,
      buttonPrimaryColorBackground: colors.accent,
      buttonPrimaryColorBorder: colors.accent,
      buttonPrimaryColorText: colors.onAccent,
      buttonSecondaryColorBackground: colors.fill,
      buttonSecondaryColorBorder: colors.hairline,
      buttonSecondaryColorText: colors.text,
      borderRadius: '12px',
      buttonBorderRadius: '12px',
      formBorderRadius: '12px',
    },
  }
}

export function createEmbeddedConnectInstance(
  colors: Palette,
  fetchClientSecret: () => Promise<string>,
): StripeConnectInstance {
  return loadConnectAndInitialize({
    publishableKey: AppConfig.stripePublishableKey.trim(),
    fetchClientSecret,
    appearance: buildConnectAppearance(colors),
    locale: 'en-AU',
  })
}

export { ConnectAccountOnboarding, ConnectComponentsProvider, ConnectPayouts }
