'use client'

import { CardHeading, MetricCards } from "../../../components/ui/card";
import { Segmented } from "../../../components/ui/radio-group";
import { Button, TextLink } from "../../../components/ui/button";
import { useState } from "react";
import { DashboardPage, cn } from "@tradiemate/ui";
import { useQuotes, useQuotesSummary } from "../../../lib/queries/facade";
import { quoteMetrics, quoteWon, toQuoteCard, type QuoteCard } from "../../../lib/adapters/wave23";
import { QuoteDraft } from "./QuoteDraft";
import { QuoteDetails } from "./QuoteDetails";
import { NudgeQuotes } from "./NudgeQuotes";
import { ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";

/** Revenue-style deltas: decrease is bad → danger. Words stay in the note. */
const NOTE_TONE = { positive: "text-tm-cta", warning: "text-tm-danger-text" } as const;

export default function QuotesPage() {
  const [tab, setTab] = useState<"issued" | "draft">("issued");
  const [open, setOpen] = useState<string | null>(null);
  const summary = useQuotesSummary();
  const quotes = useQuotes(tab === "draft" ? "draft" : undefined);
  const cards = quotes.items.map(toQuoteCard);
  const won = summary.data ? quoteWon(summary.data) : null;
  const waiting = cards.filter((card) => card.state === "opened" || card.state === "notOpened");
  const decided = cards.filter((card) => card.state === "accepted" || card.state === "declined" || card.state === "expired");
  const drafts = cards.filter((card) => card.state === "draft");
  const renderCard = (quote: QuoteCard) => <QuoteCardView key={quote.id} quote={quote} onOpen={() => setOpen(quote.id)} />;

  return (
    <DashboardPage currentHref="/dashboard/quotes" title="Quotes"
      actions={<Button icon="plus" className="min-h-12!" onClick={() => setOpen("new")}>New quote</Button>}>
      {open === "new" ? (
        <QuoteDraft onCancel={() => setOpen(null)} gstRegistered={summary.data?.gstRegistered}
          onSaved={(id) => { setTab("draft"); setOpen(id); }} />
      ) : open ? <QuoteDetails id={open} onClose={() => setOpen(null)} /> : null}
      {summary.isLoading && <LoadingState label="Loading quotes" rows={2} />}
      {summary.error && <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />}
      {summary.data && (
        <div>
          <MetricCards items={quoteMetrics(summary.data).map(({ label, value, note, noteTone }) => ({
            label,
            value,
            note: noteTone && note ? <span className={NOTE_TONE[noteTone]}>{note}</span> : note ?? null,
          }))} />
        </div>
      )}
      <div className="my-4 flex flex-wrap items-start justify-between gap-2">
        <Segmented label="Quote status" value={tab} onChange={setTab}
          className="mb-0! [&_button]:min-h-11!"
          options={[{ value: "issued", label: "Issued" }, { value: "draft", label: "Drafts" }]} />
        {tab === "issued" && <NudgeQuotes summary={summary.error ? undefined : summary.data} />}
      </div>
      {quotes.isLoading && <LoadingState label="Loading quote list" />}
      {quotes.error && <ErrorState message={quotes.error.message} onRetry={() => quotes.refetch()} />}
      {tab === "draft" ? (quotes.data && (
        <section>
          <CardHeading>Drafts</CardHeading>
          <div className="mt-2.5 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {drafts.map(renderCard)}
            {!drafts.length && <p className="text-[13px] text-tm-muted">No drafts yet. Create a quote to get started.</p>}
          </div>
        </section>
      )) : (
        <div className={cn("grid items-start gap-5 lg:grid-cols-2", won && won.count > 0 && "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_280px]")}>
          {quotes.data && <section className="min-w-0">
            <CardHeading>Awaiting response</CardHeading>
            <div className="mt-2.5 space-y-2.5">
              {waiting.map(renderCard)}
              {!waiting.length && <p className="text-[13px] text-tm-muted">No quotes awaiting a response.</p>}
            </div>
          </section>}
          {quotes.data && <section className="min-w-0">
            <CardHeading>Decisions and expiries</CardHeading>
            <div className="mt-2.5 space-y-2.5">
              {decided.map(renderCard)}
              {!decided.length && <p className="text-[13px] text-tm-muted">No decisions or expiries yet.</p>}
            </div>
          </section>}
          {won && won.count > 0 ? (
            <div className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]" aria-labelledby="won-this-month">
              <h2 id="won-this-month" className="text-[13px]! font-semibold">Won this month</h2>
              <p className="mt-0.5 text-[13px] text-tm-muted">{won.count} quotes · {won.total}</p>
              <div className="mt-2">
                {won.items.map((w) => (
                  <div key={w.id} className="border-b border-dashed border-tm-hairline py-1.5 text-[13px]">
                    <div className="flex min-h-9 items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{w.name}</span>
                      <span className="shrink-0 tabular-nums">{w.amount}</span>
                    </div>
                    {w.jobTitle ? <p className="truncate text-[12px] text-tm-muted">{w.jobTitle}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
      {quotes.data ? (
        <LoadMore loaded={cards.length} noun="quotes" hasMore={!!quotes.hasNextPage}
          loading={quotes.isFetchingNextPage} onLoadMore={() => { void quotes.fetchNextPage(); }} />
      ) : null}
    </DashboardPage>
  );
}

function QuoteTag({ tone, children }: { tone: "warning" | "neutral" | "positive"; children: string }) {
  const toneClass = {
    warning: "bg-tm-warn-tint text-tm-os-tag-amber-text",
    neutral: "bg-tm-fill-soft text-tm-os-tag-neutral-text",
    positive: "bg-tm-os-tag-green-bg text-tm-forest",
  }[tone];
  return <span className={cn("inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2 text-[12px] font-medium", toneClass)}>{children}</span>;
}

function QuoteCardView({ quote, onOpen }: { quote: QuoteCard; onOpen: () => void }) {
  const jobLine = [quote.jobTitle, quote.suburb].filter(Boolean).join(" · ");
  return (
    <div className="rounded-tm-card border border-tm-hairline bg-tm-surface px-4 py-3.5">
      <div className="flex flex-wrap justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="break-words text-[13px]! font-medium">{quote.name}</h3>
          {jobLine ? <p className="mt-0.5 break-words text-[12px] text-tm-muted">{jobLine}</p> : null}
        </div>
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">{quote.amount}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {quote.age && <QuoteTag tone={quote.ageTone}>{quote.age}</QuoteTag>}
        <QuoteTag tone={quote.statusTone}>{quote.status}</QuoteTag>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" className="min-h-11!" aria-label={`Open quote for ${quote.name}`} onClick={onOpen}>Open quote</Button>
        {quote.customerId ? (
          <span className="ml-auto [&_a]:min-h-11!">
            <TextLink href={`/dashboard/customers?customer=${quote.customerId}`}>
              View customer<span className="sr-only"> {quote.name}</span>
            </TextLink>
          </span>
        ) : null}
      </div>
    </div>
  );
}
