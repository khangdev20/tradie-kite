'use client'

import { useState } from 'react'
import { DashboardPage, cn } from '@tradiemate/ui'
import { CardHeading, Group } from '../../../components/ui/card'
import { Tag } from '../../../components/ui/badge'
import { Segmented } from '../../../components/ui/radio-group'
import { Button, TextLink } from '../../../components/ui/button'
import { SummaryMetrics } from '../../../components/summary-metrics'
import { useQuotes, useQuotesSummary } from '../../../lib/queries/facade'
import { quoteMetrics, quoteWon, toQuoteCard, type QuoteCard, type QuoteWon } from '../../../lib/adapters/wave23'
import { formatDate } from '../../../lib/format'
import { QuoteDraft } from './QuoteDraft'
import { QuoteDetails } from './QuoteDetails'
import { NudgeQuotes } from './NudgeQuotes'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { LoadMore } from '../../../components/load-more'

export default function QuotesPage() {
  const [tab, setTab] = useState<'issued' | 'draft'>('issued')
  const [open, setOpen] = useState<string | null>(null)
  const summary = useQuotesSummary()
  const quotes = useQuotes(tab === 'draft' ? 'draft' : undefined)
  const cards = quotes.items.map(toQuoteCard)
  const issued = tab === 'issued'
  const data = issued && !summary.error ? summary.data : undefined
  const won = data ? quoteWon(data) : null
  const waiting = cards.filter(card => card.state === 'opened' || card.state === 'notOpened')
  const decided = cards.filter(card => card.state === 'accepted' || card.state === 'declined' || card.state === 'expired')
  const drafts = cards.filter(card => card.state === 'draft')
  const empty = issued ? !waiting.length && !decided.length : !drafts.length
  const metrics = data && (!empty || data.won?.count || data.waitingCount || data.waitingCents) ? quoteMetrics(data) : []

  return (
    <DashboardPage currentHref="/dashboard/quotes" title="Quotes"
      actions={<Button icon="plus" className="min-h-12!" onClick={() => setOpen('new')}>New quote</Button>}>
      {open === 'new' ? (
        <QuoteDraft onCancel={() => setOpen(null)} gstRegistered={summary.data?.gstRegistered}
          onSaved={id => { setTab('draft'); setOpen(id) }} />
      ) : open ? <QuoteDetails id={open} onClose={() => setOpen(null)} /> : null}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Segmented label="Quote status" value={tab} onChange={setTab}
            className="mb-0! [&_button]:min-h-11!"
            options={[{ value: 'issued', label: 'Issued' }, { value: 'draft', label: 'Drafts' }]} />
          {issued && <NudgeQuotes summary={data} hasOpenQuotes={waiting.length > 0 || !!data?.waitingCount} />}
        </div>
        {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
        {data && metrics.length > 0 && (
          <div>
            <SummaryMetrics label="Issued quotes in AUD" items={metrics} />
            <p className="mt-2 text-[13px] text-tm-os-muted">
              Quote amounts in AUD. {data.periodFrom && data.periodTo
                ? `Win rate and averages cover decisions from ${formatDate(data.periodFrom, 'UTC')} to ${formatDate(data.periodTo, 'UTC')}.`
                : 'Win rate and averages cover all decisions.'}
            </p>
          </div>
        )}
        {quotes.isLoading && <LoadingState label="Loading quotes" />}
        {quotes.error && <ErrorState message={quotes.error.message} onRetry={() => quotes.refetch()} />}
        {quotes.data && !quotes.error && empty && (issued
          ? <EmptyState title="No issued quotes yet" message="Start a new quote or open a draft. Create a private link, then send it to your customer." />
          : <EmptyState title="No drafts yet" message="Choose New quote to save a draft you can edit before sharing." />
        )}
        <div className={cn('grid items-start gap-5 empty:hidden', !!won?.count && !empty && 'xl:grid-cols-[minmax(0,1fr)_290px]')}>
          {!empty && (
            <div className="min-w-0 space-y-5">
              {issued ? (
                <>
                  <QuoteList title="Awaiting response" quotes={waiting} onOpen={setOpen} />
                  <QuoteList title="Decisions and expiries" quotes={decided} onOpen={setOpen} />
                </>
              ) : <QuoteList title="Drafts" quotes={drafts} onOpen={setOpen} />}
              <LoadMore loaded={cards.length} noun="quotes" hasMore={!!quotes.hasNextPage}
                loading={quotes.isFetchingNextPage} onLoadMore={() => { void quotes.fetchNextPage() }} />
            </div>
          )}
          {won && won.count > 0 && <WonQuotes won={won} />}
        </div>
      </div>
    </DashboardPage>
  )
}

function QuoteList({ title, quotes, onOpen }: { title: string; quotes: QuoteCard[]; onOpen: (id: string) => void }) {
  if (!quotes.length) return null
  return (
    <section>
      <CardHeading className="mb-2">{title}</CardHeading>
      <Group as="div" className="@container">
        <ul className="divide-y divide-tm-os-row-line">
          {quotes.map(quote => {
            const jobLine = [quote.jobTitle, quote.suburb].filter(Boolean).join(' · ')
            const hasDecision = ['accepted', 'declined', 'expired'].includes(quote.state)
            return (
              <li key={quote.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                  <h3 className="font-semibold">{quote.name}</h3>
                  {jobLine && <p className="mt-0.5 text-[13px] text-tm-os-muted">{jobLine}</p>}
                </div>
                <div className="flex w-full flex-wrap items-baseline justify-between gap-x-2 @min-[320px]:block @min-[320px]:w-auto @min-[320px]:text-right">
                  <p className="text-sm font-semibold tabular-nums">{quote.amount}</p>
                  {hasDecision ? <Tag tone={quote.statusTone}>{quote.status}</Tag>
                    : quote.age && <p className={cn('text-[13px]', quote.ageTone === 'warning' ? 'text-tm-warn-text' : 'text-tm-os-muted')}>{quote.age}</p>}
                </div>
                <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[13px] @min-[600px]:w-auto @min-[600px]:gap-4">
                  <Button variant="secondary" size="sm" className="min-h-11!" aria-label={`Open quote for ${quote.name}`} onClick={() => onOpen(quote.id)}>Open quote</Button>
                  {quote.customerId && (
                    <TextLink href={`/dashboard/customers?customer=${quote.customerId}`}>
                      View customer<span className="sr-only"> {quote.name}</span>
                    </TextLink>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </Group>
    </section>
  )
}

function WonQuotes({ won }: { won: QuoteWon }) {
  return (
    <section className="min-w-0">
      <CardHeading className="mb-2">Won this month</CardHeading>
      <Group as="div" className="px-4 text-[13px]">
        <p className="flex flex-wrap justify-between gap-2 py-3 font-semibold">
          <span>{won.count} {won.count === 1 ? 'quote' : 'quotes'} accepted</span>
          <span className="tabular-nums">{won.total}</span>
        </p>
        {won.count > won.items.length && won.items.length > 0 && (
          <p className="pb-2 text-tm-os-muted">Largest {won.items.length} by value</p>
        )}
        <ul>
          {won.items.map(item => (
            <li key={item.id} className="flex flex-wrap justify-between gap-x-3 border-t border-tm-os-row-line py-2.5">
              <div className="min-w-0 flex-1 basis-24 wrap-anywhere">
                <p className="font-medium">{item.name}</p>
                {item.jobTitle && <p className="text-tm-os-muted">{item.jobTitle}</p>}
              </div>
              <span className="tabular-nums">{item.amount}</span>
            </li>
          ))}
        </ul>
      </Group>
    </section>
  )
}
