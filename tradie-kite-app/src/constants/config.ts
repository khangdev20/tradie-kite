// src/constants/config.ts
import Config from 'react-native-config'

export const AppConfig = {
  apiUrl:              Config.API_URL || 'http://localhost:3032',
  stripePublishableKey: Config.STRIPE_PUBLISHABLE_KEY || '',
  mapboxAccessToken:   Config.MAPBOX_ACCESS_TOKEN?.startsWith('pk.') ? Config.MAPBOX_ACCESS_TOKEN : '',
  sentryDsn:           Config.SENTRY_DSN || '',
  webUrl:              (Config.WEB_APP_URL || 'https://tradiemate.com.au').replace(/\/+$/, ''),
  environment:         Config.NODE_ENV ?? 'development',
}
