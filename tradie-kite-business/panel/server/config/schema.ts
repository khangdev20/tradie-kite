import { z } from 'zod'
import { strictAppUrlSchema } from './url-guard'

/**
 * Business Panel configuration schema (ADR-0173 / ADR-0177).
 *
 * By default (`ENABLE_WEBSITE_ADDON` unset or `'false'`), the Business Panel runs
 * completely independently: it requires only PostgreSQL, Core API, service token,
 * and `PANEL_URL` (plus `NEXT_PUBLIC_WEB_URL` and `CORE_AUTH_URL` in production).
 * Website Add-on variables (`STOREFRONT_RATE_SECRET`, `R2_*`,
 * `BUSINESS_PLATFORM_SUFFIX`, `BUSINESS_REDIS_URL`, `OUTBOX_WEBHOOK_SECRET`) are
 * optional unless `ENABLE_WEBSITE_ADDON=true`, while still validated when provided.
 */
export function businessEnvSchema(local: boolean) {
  const redisUrl = z.string().url().regex(
    local ? /^rediss:\/\/|^redis:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/ : /^rediss:\/\//,
    'Expected TLS Redis or a local development URL',
  )
  const optionalNonEmpty = z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().min(1).optional(),
  )
  const optionalSecret32 = z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().min(32).optional(),
  )
  const coreApiUrl = strictAppUrlSchema({ local, requiredPath: '' })
  const panelUrl = strictAppUrlSchema({ local, requiredPath: '' })
  const webUrl = strictAppUrlSchema({ local, requiredPath: '' })
  const coreAuthUrl = strictAppUrlSchema({ local, requiredPath: '/api/auth' })

  return z.object({
    BUSINESS_DATABASE_URL: z.string().url().regex(/^postgres(?:ql)?:\/\//),
    ENABLE_WEBSITE_ADDON: z.enum(['true', 'false']).default('false'),
    BUSINESS_PLATFORM_SUFFIX: z.string().toLowerCase().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/).default('tradiemate.site'),
    BUSINESS_TRUSTED_PROXIES: z.string().default('').transform((value) => value.split(',').map((entry) => entry.trim()).filter(Boolean)),
    STOREFRONT_RATE_SECRET: optionalSecret32,
    PANEL_INTAKE_RATE_SECRET: optionalSecret32,
    PANEL_ORIGIN_SECRET: optionalSecret32,
    BUSINESS_REDIS_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      redisUrl.optional(),
    ),
    CORE_API_URL: coreApiUrl,
    CORE_AUTH_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      local ? coreAuthUrl.optional() : coreAuthUrl,
    ),
    OUTBOX_WEBHOOK_SECRET: optionalSecret32,
    INTERNAL_SERVICE_TOKEN: z.string().min(32),
    R2_ACCOUNT_ID: optionalNonEmpty,
    R2_ACCESS_KEY_ID: optionalNonEmpty,
    R2_SECRET_ACCESS_KEY: optionalNonEmpty,
    R2_BUCKET: optionalNonEmpty,
    PANEL_PHOTO_BUCKET: optionalNonEmpty,
    PANEL_URL: panelUrl,
    NEXT_PUBLIC_WEB_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      local ? webUrl.optional() : webUrl,
    ),
  }).superRefine((value, ctx) => {
    if (value.PANEL_ORIGIN_SECRET && value.PANEL_ORIGIN_SECRET === value.INTERNAL_SERVICE_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PANEL_ORIGIN_SECRET'],
        message: 'PANEL_ORIGIN_SECRET must be distinct from INTERNAL_SERVICE_TOKEN',
      })
    }
    if (value.PANEL_INTAKE_RATE_SECRET && value.PANEL_INTAKE_RATE_SECRET === value.INTERNAL_SERVICE_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PANEL_INTAKE_RATE_SECRET'],
        message: 'PANEL_INTAKE_RATE_SECRET must be distinct from INTERNAL_SERVICE_TOKEN',
      })
    }
    if (value.CORE_AUTH_URL) {
      try {
        if (new URL(value.CORE_AUTH_URL).origin !== new URL(value.CORE_API_URL).origin) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORE_AUTH_URL'],
            message: 'CORE_AUTH_URL must share the same origin as CORE_API_URL',
          })
        }
      } catch {
        // Individual URL errors are already reported.
      }
    }
    if (value.ENABLE_WEBSITE_ADDON === 'true') {
      const requiredForWebsite: Array<keyof typeof value> = [
        'STOREFRONT_RATE_SECRET',
        'BUSINESS_REDIS_URL',
        'OUTBOX_WEBHOOK_SECRET',
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_BUCKET',
      ]
      for (const field of requiredForWebsite) {
        if (!value[field]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when ENABLE_WEBSITE_ADDON=true`,
          })
        }
      }
    }
  })
}
