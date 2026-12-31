import { z } from 'zod'
import { strictAppUrlSchema } from '../server/config/url-guard'

const isLocal = process.env.NODE_ENV !== 'production'
const requiredInProd = <T extends z.ZodTypeAny>(schema: T) => (isLocal ? schema.optional() : schema)

const envSchema = z.object({
  CORE_AUTH_URL: strictAppUrlSchema({ local: isLocal, requiredPath: '/api/auth' }),
  NEXT_PUBLIC_WEB_URL: requiredInProd(strictAppUrlSchema({ local: isLocal, requiredPath: '' })),
  // Public panel URL allowlisted by the official web sign-in.
  PANEL_URL: requiredInProd(strictAppUrlSchema({ local: isLocal, requiredPath: '' })),
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  throw new Error(`Invalid Panel environment variables: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`)
}

export const env = result.data
