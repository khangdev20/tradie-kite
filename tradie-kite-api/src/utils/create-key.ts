import { AppError } from './errors'

// Older mobile builds omit the header. Never turn a malformed key into an unprotected create.
export function optionalCreateKey(value: unknown) {
  if (value === undefined) return
  const key = typeof value === 'string' ? value.trim() : ''
  if (!key || key.length > 128) {
    throw new AppError('A valid Idempotency-Key is required.', 422, 'IDEMPOTENCY_KEY_REQUIRED')
  }
  return key
}
