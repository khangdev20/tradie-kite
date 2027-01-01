'use client'

import Link from 'next/link'
import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { quoteReference } from '@tradiemate/contracts/panel'
import { Plus } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { LoadMore } from '../../../components/load-more'
import { PriceBookButton } from '../../../components/price-book'
import { PanelPage } from '../../../components/panel-page'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { Button } from '../../../components/ui/button'
import { Card, CardContent } from '../../../components/ui/card'
import { useQuotes, useQuotesSummary } from '../../../lib/queries/facade'
import { quoteMetrics, quoteWon, toQuoteCard, type QuoteCard, type QuoteWon } from '../../../lib/adapters/wave23'
import { formatDate } from '../../../lib/format'
import { QuoteDraft } from './QuoteDraft'
import { QuoteDetails } from './QuoteDetails'
import { NudgeQuotes } from './NudgeQuotes'

export default function QuotesPage() {
  return <Suspense><LinkedQuotes /></Suspense>
}

function LinkedQuotes() {
  const id = useSearchParams()?.get('quote')
  const linked = id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : null
  return <QuotesContent key={linked} linked={linked} />
}

function QuotesContent({ linked }: { linked: string | null }) {
  const [tab, setTab] = useState<'issued' | 'draft'>(linked ? 'draft' : 'issued')
  const [open, setOpen] = useState<string | null>(linked)
  const summary = useQuotesSummary()
  const quotes = useQuotes(tab === 'draft' ? 'draft' : undefined)
  const cards = quotes.items.map(toQuoteCard)
  const issued = tab === 'issued'
  const data = issued && !summary.error ? summary.data : undefined
  const won = data ? quoteWon(data) : null
  const waiting = cards.filter(card => card.state === 'opened' || card.state === 'notOpened')
  const pendingSend = waiting.filter(card => !card.sendConfirmed)
  const awaiting = waiting.filter(card => card.sendConfirmed)
  const decided = cards.filter(card => card.state === 'accepted' || card.state === 'declined' || card.state === 'expired')
  const drafts = cards.filter(card => card.state === 'draft')
  const empty = issued ? !waiting.length && !decided.length : !drafts.length
  const metrics = data && (!empty || data.won?.count || data.waitingCount || data.waitingCents) ? quoteMetrics(data) : []

  return (
    <PanelPage
      title="Quotes"
      actions={
        <>
          <PriceBookButton />
          <Button type="button" onClick={() => setOpen('new')}>
            <Plus className="size-4" aria-hidden="true" />
            New quote
          </Button>
        </>
      }
    >
      {open === 'new' ? (
        <QuoteDraft
          onCancel={() => setOpen(null)}
          gstRegistered={summary.data?.gstRegistered}
          depositsAvailable={summary.data?.depositsAvailable}
          onSaved={id => { setTab('draft'); setOpen(id) }}
        />
      ) : open ? (
        <QuoteDetails id={open} onClose={() => setOpen(null)} />
      ) : null}

      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SegmentedControl
            label="Quote status"
            value={tab}
            onChange={setTab}
            options={[{ value: 'issued', label: 'Issued' }, { value: 'draft', label: 'Drafts' }]}
          />
          {issued && <NudgeQuotes summary={data} hasOpenQuotes={waiting.length > 0 || !!data?.waitingCount} />}
        </div>

        {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}

        {data && metrics.length > 0 && (
          <div className="space-y-2">
            <SummaryMetrics label="Issued quotes in AUD" items={metrics} />
            <p className="text-xs text-muted-foreground">
              Expired quotes count from midnight after the last valid day, in business time. {data.periodFrom && data.periodTo
                ? `Win rate and averages cover decisions from ${formatDate(data.periodFrom, 'UTC')} to ${formatDate(data.periodTo, 'UTC')}.`
                : 'Win rate and averages cover all decisions.'}
            </p>
          </div>
        )}

        {data?.fastReplies && (
          <Card>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-base font-semibold">Fast replies win</h2>
                <p className="text-sm text-muted-foreground">Win rate by your first reply to an enquiry · Up to 500 decided quotes in the last 90 days</p>
              </div>
              <dl className="grid gap-3 sm:grid-cols-3">
                {([['underHour', 'Under 1 hour'], ['sameDay', 'Same day · 1 hour or more'], ['later', 'Next day or later']] as const)
                  .map(([key, label]) => {
                    const { won, decided } = data.fastReplies![key]
                    return <div key={key} className="space-y-1 border-l-2 border-primary/40 pl-3">
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                        <strong className="text-xl font-semibold">{decided ? Math.round(won * 100 / decided) + '%' : '—'}</strong>
                        <span className="text-sm">{decided ? `${won} of ${decided} won` : 'No decisions'}</span>
                      </dd>
                    </div>
                  })}
              </dl>
            </CardContent>
          </Card>
        )}
        {quotes.isLoading && <LoadingState label="Loading quotes" />}
        {quotes.error && <ErrorState message={quotes.error.message} onRetry={() => quotes.refetch()} />}
        {quotes.data && !quotes.error && empty && (
          issued ? (
            <EmptyState
              title="No issued quotes yet"
              message="Start a new quote or open a draft. Create a private link, then send it to your customer."
            />
          ) : (
            <EmptyState
              title="No drafts yet"
              message="Choose New quote to save a draft you can edit before sharing."
            />
          )
        )}

        <div className={cn('grid items-start gap-6 empty:hidden', !!won?.count && !empty && 'xl:grid-cols-[minmax(0,1fr)_320px]')}>
          {!empty && (
            <div className="min-w-0 space-y-6">
              {issued ? (
                <>
                  <QuoteList title="Send not confirmed" quotes={pendingSend} onOpen={setOpen} />
                  <QuoteList title="Awaiting response" quotes={awaiting} onOpen={setOpen} />
                  <QuoteList title="Decisions and expiries" quotes={decided} onOpen={setOpen} />
                </>
              ) : (
                <QuoteList title="Drafts" quotes={drafts} onOpen={setOpen} />
              )}
              <LoadMore
                loaded={cards.length}
                noun="quotes"
                hasMore={!!quotes.hasNextPage}
                loading={quotes.isFetchingNextPage}
                onLoadMore={() => { void quotes.fetchNextPage() }}
              />
            </div>
          )}
          {won && won.count > 0 && <WonQuotes won={won} />}
        </div>
      </div>
    </PanelPage>
  )
}

function QuoteList({ title, quotes, onOpen }: { title: string; quotes: QuoteCard[]; onOpen: (id: string) => void }) {
  if (!quotes.length) return null
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      <Card className="overflow-hidden py-0">
        <CardContent className="p-0">
          <ul className="divide-y">
            {quotes.map(quote => {
              const jobLine = [quote.jobTitle, quote.suburb].filter(Boolean).join(' · ')
              const hasDecision = ['accepted', 'declined', 'expired'].includes(quote.state)
              return (
                <li key={quote.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                  <div className="min-w-0 flex-1 basis-40 break-words">
                    <h3 className="text-sm font-semibold text-foreground">{quote.name}</h3>
                    <p className="text-xs tabular-nums text-muted-foreground">{quoteReference(quote.id)}</p>
                    {jobLine && <p className="mt-0.5 text-xs text-muted-foreground">{jobLine}</p>}
                  </div>
                  <div className="flex w-full flex-wrap items-baseline justify-between gap-x-3 sm:block sm:w-auto sm:text-right">
                    <p className="text-sm font-semibold tabular-nums text-foreground">{quote.amount}</p>
                    {hasDecision ? (
                      <div className="mt-1"><StatusBadge tone={quote.statusTone}>{quote.status}</StatusBadge></div>
                    ) : quote.age ? (
                      <p className={cn('text-xs', quote.ageTone === 'warning' ? 'font-medium text-amber-800' : 'text-muted-foreground')}>
                        {quote.age}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Open quote for ${quote.name}`}
                      onClick={() => onOpen(quote.id)}
                    >
                      Open quote
                    </Button>
                    {quote.customerId && (
                      <Button variant="link" size="sm" asChild className="px-1">
                        <Link href={`/dashboard/customers?customer=${quote.customerId}`}>
                          View customer<span className="sr-only"> {quote.name}</span>
                        </Link>
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}

function WonQuotes({ won }: { won: QuoteWon }) {
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-base font-semibold tracking-tight text-foreground">Won this month</h2>
      <Card className="overflow-hidden py-0">
        <CardContent className="px-5 py-0 text-sm">
          <p className="flex flex-wrap justify-between gap-2 py-3.5 font-semibold text-foreground">
            <span>{won.count} {won.count === 1 ? 'quote' : 'quotes'} accepted</span>
            <span className="tabular-nums">{won.total}</span>
          </p>
          {won.count > won.items.length && won.items.length > 0 && (
            <p className="pb-2.5 text-xs text-muted-foreground">Largest {won.items.length} by value</p>
          )}
          <ul className="divide-y border-t">
            {won.items.map(item => (
              <li key={item.id} className="flex flex-wrap justify-between gap-x-3 py-3">
                <div className="min-w-0 flex-1 basis-28 break-words">
                  <p className="font-medium text-foreground">{item.name}</p>
                  {item.jobTitle && <p className="text-xs text-muted-foreground">{item.jobTitle}</p>}
                </div>
                <span className="font-medium tabular-nums text-foreground">{item.amount}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  )
}
