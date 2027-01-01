import type { InternalQuotesSummary } from '@tradiemate/contracts'

/** A win rate uses decided quotes, never pending work or a customer's response time. */
export function replyBuckets(
  outcomes: NonNullable<InternalQuotesSummary['replyOutcomes']>,
  enquiries: { id: string | null; created: Date; replied: Date | null }[],
  timeZone: string,
) {
  const day = new Intl.DateTimeFormat('en-AU', { timeZone, dateStyle: 'short' })
  const decisions = new Map(outcomes.map(row => [row.id, row]))
  const buckets = { underHour: { decided: 0, won: 0 }, sameDay: { decided: 0, won: 0 }, later: { decided: 0, won: 0 } }
  let samples = 0
  for (const { id, created, replied } of enquiries) {
    if (!id || !replied) continue
    const outcome = decisions.get(id)
    if (!outcome || replied < created || replied > new Date(outcome.decidedAt)) continue
    decisions.delete(id)
    const key = replied.getTime() - created.getTime() < 3_600_000 ? 'underHour'
      : day.format(created) === day.format(replied) ? 'sameDay' : 'later'
    buckets[key].decided++
    if (outcome.won) buckets[key].won++
    samples++
  }
  return samples >= 5 ? buckets : undefined
}
