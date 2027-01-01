import type { LicenceStatus } from '@tradiemate/contracts/panel'
import type {
  Overview, QuoteListItem, QuotesSummary, ReportsSummary, ReviewListItem, ScheduleResponse,
} from '../api/facade'
import { businessDay, formatAUD, formatDay, relativeTime } from '../format'

// —— Comparison notes (ADR-0042 B4) ——
/**
 * Percentage change between two returned values, worded for a screen reader ("Up 14% on last month").
 * Comparing two figures the API returned is allowed; this is not money arithmetic.
 * Returns `null` when there is no comparable previous value.
 */
export function changeNote(current: number, previous: number | null | undefined, period: string): string | null {
  if (previous == null || previous === 0) return null
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100)
  if (pct === 0) return `Level with ${period}`
  return `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% on ${period}`
}

export type ChangeTone = 'positive' | 'warning'
export function changeTone(current: number, previous: number | null | undefined): ChangeTone {
  return previous != null && current < previous ? 'warning' : 'positive'
}

// —— Overview ——
export type OverviewTile = { label: string; value: string; sub?: string; subTone?: 'positive' | 'warning' }
/** Money tiles; none when the role may not see money (`money: null`, ADR-0042 D11). */
export function overviewTiles(o: Overview): OverviewTile[] {
  if (!o.money) return []
  const m = o.money
  const paidNote = changeNote(m.paidThisMonthCents, m.paidPreviousMonthToDateCents, 'the same period last month')
  const tiles: OverviewTile[] = [
    {
      label: 'Paid this month',
      value: formatAUD(m.paidThisMonthCents),
      sub: paidNote ?? undefined,
      subTone: paidNote ? changeTone(m.paidThisMonthCents, m.paidPreviousMonthToDateCents) : undefined,
    },
    {
      label: 'Owed to you', value: formatAUD(m.owedCents),
      sub: m.overdueCents > 0 ? `${formatAUD(m.overdueCents)} overdue` : 'Nothing overdue',
      subTone: m.overdueCents > 0 ? 'warning' : undefined,
    },
    { label: 'Keep for BAS', value: formatAUD(m.keepForBasCents), sub: 'This month’s GST estimate' },
  ]
  // Forecast: money in only (ADR-0042 B2, decision 5). Nothing about money going out.
  if (m.expectedNext30Cents != null) {
    const count = m.expectedNext30Count
    tiles.push({
      label: 'Expected next 30 days',
      value: formatAUD(m.expectedNext30Cents),
      sub: m.overdueCents > 0
        ? 'Includes overdue invoices'
        : count != null ? `${count} invoice${count === 1 ? '' : 's'} due` : 'Expected payments',
    })
  }
  return tiles
}
export type OverviewJob = { id: string; href: string; time: string; work: string; suburb: string; person: string; status: string; tone: 'positive' | 'warning' | 'neutral' }
export function overviewToday(o: Overview, timeZone: string): OverviewJob[] {
  return o.today.map((j) => ({
    id: j.jobId,
    href: j.scheduledAt
      ? `/dashboard/schedule?day=${businessDay(0, new Date(j.scheduledAt), timeZone)}#job-${j.jobId}`
      : '/dashboard/schedule',
    time: j.scheduledAt ? new Date(j.scheduledAt).toLocaleTimeString('en-AU', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true }) : '—',
    work: j.title,
    suburb: j.suburb ?? '',
    person: j.profileName ?? (j.profileId ? 'Assigned' : 'Unassigned'),
    status: j.status.charAt(0).toUpperCase() + j.status.slice(1).toLowerCase().replaceAll('_', ' '),
    tone: /IN_PROGRESS|COMMUTING/i.test(j.status) ? 'positive'
      : !j.profileId && !/COMPLETED|DONE|INVOICED/i.test(j.status) ? 'warning' : 'neutral',
  }))
}
export type OverviewTask = { id: string; title: string; detail: string | null; href: string; action: string; icon: 'message' | 'card' | 'star'; chip: 'neutral' | 'red' | 'amber' }
/** One entry per kind Core sends (ADR-0042 D3). */
const TASK_META: Record<Overview['needsAttention'][number]['kind'], Omit<OverviewTask, 'id' | 'title' | 'detail'>> = {
  invoice_overdue: { href: '/dashboard/payments', action: 'View invoice', icon: 'card', chip: 'red' },
  review_reply: { href: '/dashboard/reviews', action: 'View reviews', icon: 'star', chip: 'neutral' },
  quote_stale: { href: '/dashboard/quotes', action: 'View quotes', icon: 'message', chip: 'amber' },
}
export function overviewTasks(o: Overview): OverviewTask[] {
  return o.needsAttention.filter(t => t.kind !== 'invoice_overdue' || o.money != null).map(t => {
    const meta = TASK_META[t.kind]
    const href = t.kind === 'invoice_overdue' ? `${meta.href}?invoice=${encodeURIComponent(t.id)}` : meta.href
    return { ...meta, href, id: `${t.kind}:${t.id}`, title: t.label, detail: t.detail ?? null }
  })
}
export type OverviewPayment = { id: string; name: string; amount: string; when: string; meta: string | null }
const PAYMENT_METHOD_LABEL: Record<string, string> = {
  card: 'Card', cash: 'Cash', bank_transfer: 'Bank transfer', other: 'Other',
}
export function overviewPayments(o: Overview): OverviewPayment[] {
  return o.recentPayments.map((p) => {
    // Payment line detail: invoice number and how it was paid (ADR-0042 B1).
    const parts = [p.invoiceNumber, p.method ? PAYMENT_METHOD_LABEL[p.method] : null].filter(Boolean) as string[]
    return {
      id: p.invoiceId,
      name: p.customerName ?? 'Customer',
      amount: formatAUD(p.amountCents),
      when: relativeTime(p.paidAt),
      meta: parts.length ? parts.join(' · ') : null,
    }
  })
}

// —— Overview website group (ADR-0042 B3) ——
export type WebsiteStat = { label: string; value: string }
/** "Your website" group; `null` when the native payload has no website figures (no website plan). */
export function overviewWebsite(native: {
  viewsThisMonth?: number
  requestsThisMonth?: number
  lastPublishedAt?: string | null
}, timeZone?: string): WebsiteStat[] | null {
  if (native.viewsThisMonth == null && native.requestsThisMonth == null && native.lastPublishedAt === undefined) {
    return null
  }
  const stats: WebsiteStat[] = []
  if (native.viewsThisMonth != null) stats.push({ label: 'Visits this month', value: native.viewsThisMonth.toLocaleString('en-AU') })
  if (native.requestsThisMonth != null) stats.push({ label: 'Requests this month', value: native.requestsThisMonth.toLocaleString('en-AU') })
  if (native.lastPublishedAt) stats.push({ label: 'Last published', value: formatDay(native.lastPublishedAt, timeZone) })
  return stats
}

// —— Reports ——
export type ReportMetric = { label: string; value: string; note?: string | null; noteTone?: ChangeTone }
export function reportMetrics(r: ReportsSummary): ReportMetric[] {
  const prev = r.previous ?? null
  const repeatPct = r.repeatRate == null ? null : Math.round(r.repeatRate * 100)
  const prevRepeatPct = prev?.repeatRate == null ? null : Math.round(prev.repeatRate * 100)
  const metrics: ReportMetric[] = [
    {
      label: 'Revenue', value: formatAUD(r.revenueCents),
      note: changeNote(r.revenueCents, prev?.revenueCents, 'last period'),
      noteTone: changeTone(r.revenueCents, prev?.revenueCents),
    },
    {
      label: 'Jobs completed', value: String(r.jobsCount),
      note: changeNote(r.jobsCount, prev?.jobsCount, 'last period'),
      noteTone: changeTone(r.jobsCount, prev?.jobsCount),
    },
  ]
  if (r.jobsCount > 0) {
    metrics.push({
      label: 'Revenue per completed job', value: formatAUD(r.averageJobCents),
      note: changeNote(r.averageJobCents, prev?.averageJobCents, 'last period'),
      noteTone: changeTone(r.averageJobCents, prev?.averageJobCents),
    })
  }
  if (repeatPct != null) {
    metrics.push({
      label: 'Repeat customers', value: `${repeatPct}%`,
      note: changeNote(repeatPct, prevRepeatPct, 'last period'),
      noteTone: changeTone(repeatPct, prevRepeatPct),
    })
  }
  return metrics
}

/** Revenue by person for the "By person" region (ADR-0042 B5). Owner only; empty until a quote/invoice writer exists. */
export type ReportPersonRow = { id: string; name: string; amount: string }
export function reportByProfile(r: ReportsSummary): ReportPersonRow[] {
  return (r.byProfile ?? []).map((p, i) => ({
    id: p.profileId ?? `none-${i}`,
    name: p.name ?? 'No one assigned',
    amount: formatAUD(p.revenueCents),
  }))
}

// —— Quotes ——
export type QuoteMetric = { label: string; value: string; note?: string | null; noteTone?: ChangeTone }
export function quoteMetrics(s: QuotesSummary): QuoteMetric[] {
  const prev = s.previous ?? null
  const winPct = s.winRate == null ? null : Math.round(s.winRate * 100)
  const prevWinPct = prev?.winRate == null ? null : Math.round(prev.winRate * 100)
  const metrics: QuoteMetric[] = []
  if (s.waitingCount || s.waitingCents) {
    metrics.push({
      label: 'Open quote value', value: formatAUD(s.waitingCents),
      note: s.waitingCount == null ? 'All open quotes' : `${s.waitingCount} open quote${s.waitingCount === 1 ? '' : 's'}`,
    })
  }
  if (winPct != null) {
    metrics.push({
      label: 'Win rate', value: `${winPct}%`,
      note: changeNote(winPct, prevWinPct, 'last month') ?? 'Of decided quotes',
      noteTone: changeTone(winPct, prevWinPct),
    })
  }
  // Time customers take to accept or decline, not the tradie's reply time (ADR-0042 D6b).
  if (s.averageReplyHours != null) {
    metrics.push({
      label: 'Customers answer in', value: `${s.averageReplyHours}h`,
      note: 'Average response time',
    })
  }
  // Average won quote (ADR-0042 B4). Only when the period had a won quote.
  if (s.averageWonCents != null) {
    metrics.push({
      label: 'Average won quote', value: formatAUD(s.averageWonCents),
      note: changeNote(s.averageWonCents, prev?.averageWonCents, 'last month'),
      noteTone: changeTone(s.averageWonCents, prev?.averageWonCents),
    })
  }
  return metrics
}

/** Quotes won this month to date (ADR-0042 B5). `null` on older Core; empty until a quote writer exists. */
export type QuoteWon = { count: number; total: string; items: { id: string; name: string; jobTitle: string | null; amount: string }[] }
export function quoteWon(s: QuotesSummary): QuoteWon | null {
  if (!s.won) return null
  return {
    count: s.won.count,
    total: formatAUD(s.won.totalCents),
    items: s.won.items.map((w) => ({
      id: w.quoteId,
      name: w.customerName ?? 'Customer',
      jobTitle: w.jobTitle,
      amount: formatAUD(w.totalCents),
    })),
  }
}

export type QuoteCard = { id: string; sendConfirmed: boolean; name: string; customerId: string | null; jobTitle: string | null; suburb: string | null; amount: string; age: string; ageTone: 'warning' | 'neutral' | 'positive'; status: string; statusTone: 'warning' | 'neutral' | 'positive'; state: QuoteListItem['state'] }
const QUOTE_STATE: Record<QuoteListItem['state'], { status: string; tone: 'warning' | 'neutral' | 'positive' }> = {
  draft: { status: 'Draft', tone: 'neutral' },
  notOpened: { status: 'Awaiting response', tone: 'warning' },
  opened: { status: 'Awaiting response', tone: 'warning' },
  accepted: { status: 'Accepted', tone: 'positive' },
  declined: { status: 'Declined', tone: 'neutral' },
  expired: { status: 'Expired', tone: 'neutral' },
}
export function toQuoteCard(q: QuoteListItem): QuoteCard {
  const s = QUOTE_STATE[q.state]
  const days = q.sentAt ? Math.max(0, Math.floor((Date.now() - new Date(q.sentAt).getTime()) / 86400000)) : 0
  return {
    id: q.id, sendConfirmed: !!q.sentAt,
    name: q.customerName ?? 'Customer',
    customerId: q.customerId ?? null,
    jobTitle: q.jobTitle ?? null,
    suburb: q.suburb ?? null,
    amount: (q.startingPrice ? 'From ' : '') + formatAUD(q.totalCents),
    age: q.sentAt ? (days === 0 ? 'Sent less than a day ago' : `Sent ${days} day${days === 1 ? '' : 's'} ago`)
      : '',
    ageTone: days > 5 && (q.state === 'opened' || q.state === 'notOpened') ? 'warning' : 'neutral',
    status: s.status,
    statusTone: s.tone,
    state: q.state,
  }
}

// —— Reviews ——
export type ReviewCard = { id: string; name: string; date: string; rating: number; quote: string; reply: string; tradie: string | null; suburb: string | null; jobTitle: string | null; profileId: string | null }
export function toReviewCard(r: ReviewListItem): ReviewCard {
  return {
    id: r.id,
    name: r.customerName ?? 'Customer',
    date: formatDay(r.createdAt),
    rating: r.rating,
    quote: r.body ?? '',
    reply: r.reply ?? '',
    tradie: r.profileName ?? null,
    suburb: r.suburb ?? null,
    jobTitle: r.jobTitle ?? null,
    profileId: r.profileId,
  }
}
/** Rating distribution [n5,n4,n3,n2,n1] over the loaded cards; only a fallback when the summary omits it. */
export function reviewDistribution(items: ReviewCard[]): number[] {
  const counts = [0, 0, 0, 0, 0]
  for (const r of items) counts[5 - r.rating] = (counts[5 - r.rating] ?? 0) + 1
  return counts
}

// —— Schedule ——
export type ScheduleCellJob = {
  version?: number; durationMinutes?: number; travel?: ScheduleResponse['unassigned'][number]['travel']
  id: string; time: string; scheduledAt: string | null; work: string; suburb: string; status: 'ok' | 'waiting'; customerName: string | null; customerPhone: string | null; notes: string | null }
export type SchedulePerson = {
  id: string
  name: string
  /** Role and licence state, from the new `people` array (ADR-0042 B1). Null for a person only seen on a job. */
  role: 'owner' | 'manager' | 'tradie' | null
  licenceStatus: LicenceStatus | null
  /** Short status text, never only a colour (ADR-0042 §3.1). */
  licenceText: string | null
  /** Stripe tone for the cell border, paired with the text. */
  licenceTone: 'ok' | 'expiring' | 'blocked' | 'none'
}



function licenceText(status: LicenceStatus, expiresAt: string | null): string {
  if (status === 'ok') return expiresAt ? `Licence to ${formatDay(expiresAt)}` : 'Licence OK'
  if (status === 'expiring') return expiresAt ? `Expires ${formatDay(expiresAt)}` : 'Expiring soon'
  if (status === 'blocked') return 'Licence expired'
  return 'No licence on file'
}

/**
 * People for the board, from the `people` array when Core sends it (includes people with no jobs),
 * falling back to the people seen on day assignments (ADR-0042 B1).
 */
export function schedulePeople(s: ScheduleResponse): SchedulePerson[] {
  if (s.people && s.people.length) {
    return s.people.map((p) => ({
      id: p.profileId,
      name: p.name,
      role: p.role,
      licenceStatus: p.licenceStatus,
      licenceText: licenceText(p.licenceStatus, p.licenceExpiresAt),
      licenceTone: p.licenceStatus === 'none_on_file' ? 'none' : p.licenceStatus,
    }))
  }
  const map = new Map<string, string>()
  for (const day of s.days) for (const p of day.people) map.set(p.profileId, p.name)
  return [...map.entries()].map(([id, name]) => ({ id, name, role: null, licenceStatus: null, licenceText: null, licenceTone: 'ok' as const }))
}

function toCellJob(j: ScheduleResponse['unassigned'][number], assigned: boolean, timeZone?: string): ScheduleCellJob {
  return {
    id: j.jobId,
    version: j.version, durationMinutes: j.durationMinutes, travel: j.travel,
    scheduledAt: j.scheduledAt,
    time: j.scheduledAt ? new Date(j.scheduledAt).toLocaleTimeString('en-AU', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '',
    work: j.title,
    suburb: j.suburb ?? '',
    status: assigned && /CONFIRMED|UPCOMING|COMMUTING|ARRIVED|COMPLETED|IN_PROGRESS/i.test(j.status) ? 'ok' : 'waiting',
    customerName: j.customerName ?? null,
    customerPhone: j.customerPhone ?? null,
    notes: j.notes ?? null,
  }
}

export function scheduleJobsFor(s: ScheduleResponse, personId: string, day: string, timeZone?: string): ScheduleCellJob[] {
  const d = s.days.find((x) => x.day === day)
  const p = d?.people.find((x) => x.profileId === personId)
  return (p?.jobs ?? []).map((j) => toCellJob(j, true, timeZone))
}
export function scheduleUnassigned(s: ScheduleResponse, timeZone?: string): ScheduleCellJob[] {
  return s.unassigned.map((j) => toCellJob(j, false, timeZone))
}
