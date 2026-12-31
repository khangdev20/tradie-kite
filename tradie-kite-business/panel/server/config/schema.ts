import { z } from 'zod'

/**
 * Business Panel configuration schema (ADR-0173).
 *
 * By default (`ENABLE_WEBSITE_ADDON` unset or `'false'`), the Business Panel runs
 * completely independently: it requires only PostgreSQL, Core API, service token,
 * and `PANEL_URL`. Website Add-on variables (`STOREFRONT_RATE_SECRET`, `R2_*`,
 * `BUSINESS_PLATFORM_SUFFIX`, `BUSINESS_REDIS_URL`, `OUTBOX_WEBHOOK_SECRET`) are
 * optional unless `ENABLE_WEBSITE_ADDON=true`, while still validated when provided.
 */
export function businessEnvSchema(local: boolean) {
  const httpUrl = z.string().url().regex(
    local ? /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/ : /^https:\/\//,
    'Expected HTTPS or a local development URL',
  )
  const redisUrl = z.string().url().regex(
    local ? /^rediss:\/\/|^redis:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/ : /^rediss:\/\//,
    'Expected TLS Redis or a local development URL',
  )
  const optionalNonEmpty = z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().min(1).optional(),
  )

  return z.object({
    BUSINESS_DATABASE_URL: z.string().url().regex(/^postgres(?:ql)?:\/\//),
    ENABLE_WEBSITE_ADDON: z.enum(['true', 'false']).default('false'),
    BUSINESS_PLATFORM_SUFFIX: z.string().toLowerCase().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/).default('tradiemate.site'),
    BUSINESS_TRUSTED_PROXIES: z.string().default('').transform((value) => value.split(',').map((entry) => entry.trim()).filter(Boolean)),
    STOREFRONT_RATE_SECRET: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    PANEL_INTAKE_RATE_SECRET: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    BUSINESS_REDIS_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      redisUrl.optional(),
    ),
    CORE_API_URL: httpUrl,
    OUTBOX_WEBHOOK_SECRET: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().min(32).optional(),
    ),
    INTERNAL_SERVICE_TOKEN: z.string().min(32),
    R2_ACCOUNT_ID: optionalNonEmpty,
    R2_ACCESS_KEY_ID: optionalNonEmpty,
    R2_SECRET_ACCESS_KEY: optionalNonEmpty,
    R2_BUCKET: optionalNonEmpty,
    PANEL_URL: httpUrl,
    NEXT_PUBLIC_WEB_URL: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      httpUrl.optional(),
    ),
  }).superRefine((value, ctx) => {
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
