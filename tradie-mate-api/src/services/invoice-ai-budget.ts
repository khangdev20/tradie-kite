import { createHash } from 'node:crypto'
import type Redis from 'ioredis'
import { AppError } from '../utils/errors'

// One persistent ledger for the entire ADR-0125 pilot, including both API prefixes.
// An operator must initialise it once. No expiry, initialisation or reset on startup.
export const invoiceLedgerKey = 'tradiemate:ai:invoice:adr-0125'
export const reservationMicros = 2500
const callLimit = 40
const budgetMicros = 100000
export const unavailable = () => new AppError('Suggestions unavailable. Enter items manually.', 503, 'AI_UNAVAILABLE')

// Keep counters, one-use keys and locks in the same hash. A missing ledger or an
// inconsistent counter is a stop condition, including after Redis eviction.
const reserve = [
  "local ledger = KEYS[1]",
  "local count = tonumber(redis.call('HGET', ledger, 'calls'))",
  "local spent = tonumber(redis.call('HGET', ledger, 'reservedMicros'))",
  "local price = tonumber(ARGV[4])",
  "if not count or not spent or count < 0 or count ~= math.floor(count) or spent ~= count * price or redis.call('TTL', ledger) ~= -1 then return -1 end",
  "local requests = 0",
  "for _, field in ipairs(redis.call('HKEYS',ledger)) do if string.sub(field,1,8) == 'request:' then requests = requests + 1 end end",
  "if requests ~= count then return -1 end",
  // Applying a reviewed result must still work after the final allowed call.
  "if ARGV[7] == 'review' then",
  "  if redis.call('HGET', ledger, ARGV[1]) == ARGV[2] .. ':' .. ARGV[3] then return 0 end",
  "  return -1",
  "end",
  "if redis.call('HEXISTS', ledger, ARGV[1]) == 1 or redis.call('HEXISTS', ledger, 'busy:' .. ARGV[3]) == 1 then return -2 end",
  "if count >= tonumber(ARGV[5]) or spent + price > tonumber(ARGV[6]) then return -3 end",
  "if ARGV[7] == 'check' then return 0 end",
  "redis.call('HINCRBY', ledger, 'calls', 1)",
  "redis.call('HINCRBY', ledger, 'reservedMicros', price)",
  "redis.call('HINCRBY', ledger, ARGV[2], 1)",
  "redis.call('HINCRBY', ledger, ARGV[3], 1)",
  "redis.call('HSET', ledger, ARGV[1], ARGV[2] .. ':' .. ARGV[3], 'busy:' .. ARGV[3], ARGV[1])",
  "return count + 1",
].join('\n')

const release = [
  "if redis.call('HGET', KEYS[1], 'busy:' .. ARGV[1]) == ARGV[2] then",
  "  return redis.call('HDEL', KEYS[1], 'busy:' .. ARGV[1])",
  "end",
  "return 0",
].join('\n')

export async function reserveInvoiceAttempt(
  redis: Redis, orgId: string, profileId: string, attempt?: string | { review: string },
) {
  if (redis.status !== 'ready') throw unavailable()
  const mode = !attempt ? 'check' : typeof attempt === 'string' ? 'reserve' : 'review'
  const requestKey = typeof attempt === 'string' ? attempt : attempt?.review
  const profile = 'profile:' + profileId
  const claim = 'request:' + createHash('sha256').update(requestKey ?? '').digest('hex')
  const result = await redis.eval(reserve, 1, invoiceLedgerKey, claim, 'org:' + orgId,
    profile, reservationMicros, callLimit, budgetMicros, mode)
    .catch(() => { throw unavailable() })
  if (result === -2) throw new AppError('Request already used or busy.', 409, 'AI_ALREADY_REQUESTED')
  if (result === -3) throw new AppError('Trial limit reached.', 429, 'AI_LIMIT')
  if (typeof result !== 'number' || result < 0) throw unavailable()
  return async () => {
    // Never refund a reservation, even if the client disconnected or usage was unavailable.
    if (mode === 'reserve') await redis.eval(release, 1, invoiceLedgerKey, profile, claim).catch(() => undefined)
  }
}
