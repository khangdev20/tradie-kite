import { z } from 'zod'
import { config as loadDotenv } from 'dotenv'
import { loadServiceEnv } from '@tradiemate/contracts/test-env'

// Under NODE_ENV=test: never read .env, and exit unless every database/Redis URL is loopback (ADR-0042 B0).
loadServiceEnv(() => loadDotenv())

const httpUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^https:\/\// : /^https:\/\/|^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected HTTPS or a local development URL',
)

const redisUrl = z.string().url().regex(
  process.env.NODE_ENV === 'production' ? /^rediss:\/\// : /^rediss:\/\/|^redis:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/,
  'Expected TLS Redis or a local development URL',
)

const optionalNonEmpty = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
)

/**
 * Worker configuration (ADR-0173).
 * `BUSINESS_WORKER_MODE=panel` (default) runs only Panel operational queues
 * without requiring R2 credentials, `SITE_BASE_DOMAIN`, or the Astro site builder.
 * `BUSINESS_WORKER_MODE=all` enables legacy Website Add-on site builds too.
 */
const envSchema = z.object({
  BUSINESS_WORKER_MODE: z.enum(['panel', 'all']).default('panel'),
  BUSINESS_DATABASE_URL: z.string().url().regex(/^postgres(?:ql)?:\/\//),
  BUSINESS_REDIS_URL: redisUrl,
  CORE_API_URL: httpUrl,
  INTERNAL_SERVICE_TOKEN: z.string().min(32),
  R2_ACCOUNT_ID: optionalNonEmpty,
  R2_ACCESS_KEY_ID: optionalNonEmpty,
  R2_SECRET_ACCESS_KEY: optionalNonEmpty,
  R2_BUCKET: optionalNonEmpty,
  SITE_BASE_DOMAIN: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().max(253).regex(
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i,
    ).optional(),
  ),
}).superRefine((value, ctx) => {
  if (value.BUSINESS_WORKER_MODE === 'all') {
    const requiredForSiteBuilds: Array<keyof typeof value> = [
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET',
      'SITE_BASE_DOMAIN',
    ]
    for (const field of requiredForSiteBuilds) {
      if (!value[field]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: `${field} is required when BUSINESS_WORKER_MODE=all`,
        })
      }
    }
  }
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  console.error('Invalid environment variables:', result.error.format())
  process.exit(1)
}

export const env = result.data
