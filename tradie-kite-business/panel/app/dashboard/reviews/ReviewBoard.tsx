"use client";

import { Button, FilterChipCount } from "../../../components/ui/button";
import { Group } from "../../../components/ui/card";
import { FieldLabel } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
import { useRef, useState } from "react";
import { cn, focusRing } from "@tradiemate/ui";
import { useReviews, useReviewsSummary, useReplyToReview } from "../../../lib/queries/facade";
import { toReviewCard, reviewDistribution, type ReviewCard } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { LoadMore } from "../../../components/load-more";

const filters = ["All", "Needs a reply"] as const;
type Filter = (typeof filters)[number];

/** Chip without a count — used when the API does not return filter totals (ADR-0045). */
function FilterChip({ children, selected, onSelect }: { children: string; selected: boolean; onSelect: () => void }) {
  return (
    <Button unstyled
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-on={selected}
      className={cn(
        "tm-chip inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[13px]! font-medium whitespace-nowrap transition-colors",
        selected ? "bg-tm-ink text-white" : "bg-tm-fill-button text-tm-ink hover:bg-tm-hairline",
        focusRing,
      )}
    >
      {children}
    </Button>
  );
}

export function ReviewBoard() {
  const summary = useReviewsSummary();
  const [tradieFilter, setTradieFilter] = useState<string | null>(null);
  const reviews = useReviews(tradieFilter ?? undefined);
  const [filter, setFilter] = useState<Filter>("All");
  const cards = reviews.items.map(toReviewCard);
  const visible = filter === "All" ? cards : cards.filter((review) => !review.reply);
  const filtered = filter !== "All" || tradieFilter !== null;
  const showSummary = summary.isLoading || !!summary.error || !!summary.data?.count;
  const allFilter = useRef<HTMLDivElement>(null);

  function clearFilters() {
    setFilter("All");
    setTradieFilter(null);
    allFilter.current?.querySelector("button")?.focus();
  }
  // Distribution over all reviews when Core sends it (ADR-0042 B1); else the loaded fallback.
  const distribution = summary.data?.distribution ? [...summary.data.distribution] : reviewDistribution(cards);
  const distributionTotal = summary.data?.distribution ? distribution.reduce((a, b) => a + b, 0) : cards.length;
  const byProfile = summary.data?.byProfile ?? [];

  return (
    <div className={cn("grid items-start gap-4", showSummary && "xl:grid-cols-[minmax(0,1fr)_300px]")}>
      <section className="min-w-0 space-y-3" aria-labelledby="customer-reviews">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="customer-reviews" className="text-[16px]! font-semibold">Customer reviews</h2>
          <div ref={allFilter} className="flex flex-wrap gap-2" role="group" aria-label="Review filters">
            {filters.map((label) => (
              <FilterChip key={label} selected={label === filter} onSelect={() => setFilter(label)}>{label}</FilterChip>
            ))}
          </div>
        </div>
        {summary.data && byProfile.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 [&_button]:max-w-full [&_button]:whitespace-normal! [&_button]:wrap-anywhere [&_button]:h-auto! [&_button]:text-[13px]! [&_button_span]:text-tm-os-seg-text!"
            role="group" aria-label="Filter reviews by tradie">
            <h3 className="mr-1 text-[13px]! font-medium text-tm-os-muted">By tradie</h3>
            <FilterChipCount count={summary.data.count} selected={tradieFilter === null} onSelect={() => setTradieFilter(null)}>Everyone</FilterChipCount>
            {byProfile.map((p) => (
              <FilterChipCount key={p.profileId} count={p.count} selected={tradieFilter === p.profileId} onSelect={() => setTradieFilter(p.profileId)}>{p.name}</FilterChipCount>
            ))}
          </div>
        )}
        {reviews.isLoading && <LoadingState label="Loading reviews" />}
        {reviews.error && <ErrorState message={reviews.error.message} onRetry={() => reviews.refetch()} />}
        {visible.length > 0 && (
          <Group as="div" className="divide-y divide-tm-os-row-line">
            {visible.map((review) => <ReviewItem key={review.id} review={review} />)}
          </Group>
        )}
        {reviews.data && !reviews.error && !visible.length && (
          filtered ? (
            <EmptyState
              title={reviews.hasNextPage ? "No matches in the reviews loaded so far" : "No reviews match these filters"}
              message={reviews.hasNextPage ? "Load more reviews to check earlier feedback." : undefined}
              action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <EmptyState title="No reviews yet" message="Customer ratings and comments will appear here. You can post a public reply to each review." />
          )
        )}
        {reviews.data && (visible.length > 0 || reviews.hasNextPage) ? (
          <>
            {reviews.hasNextPage && visible.length > 0 && filter !== "All" && (
              <p className="text-[13px] text-tm-os-muted">Only loaded reviews are checked for replies. Load more to check earlier feedback.</p>
            )}
            <LoadMore loaded={visible.length} noun="reviews" hasMore={!!reviews.hasNextPage}
              loading={reviews.isFetchingNextPage} onLoadMore={() => { void reviews.fetchNextPage(); }} />
          </>
        ) : null}
      </section>
      {showSummary && (
        <aside aria-label="Business rating">
          {summary.isLoading ? <LoadingState label="Loading business rating" rows={2} /> : summary.error ? (
            <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />
          ) : summary.data ? (
            <Group as="div" className="p-4">
              <h2 className="mb-3 text-[15px]! font-semibold">Business rating</h2>
              <div className="flex flex-wrap items-baseline gap-2.5">
                {summary.data.averageRating != null && (
                  <strong className="text-[24px]! font-semibold leading-none tracking-[-0.4px]">
                    {summary.data.averageRating.toFixed(1)} <span className="text-[14px] font-normal text-tm-muted">out of 5</span>
                  </strong>
                )}
                <span className="text-[13px] text-tm-muted">{summary.data.count} {summary.data.count === 1 ? "review" : "reviews"}</span>
              </div>
              {distributionTotal > 0 && <ol aria-label={summary.data.distribution ? "Review ratings (all reviews)" : "Review ratings (loaded reviews)"} className="mt-4">
                {distribution.map((count, index) => (
                  <li key={index} className="grid min-h-6 grid-cols-[22px_1fr_auto] items-center gap-2.5 text-[13px] text-tm-muted">
                    <span>{5 - index}<span className="sr-only">{index === 4 ? " star" : " stars"}</span></span>
                    <span aria-hidden className="h-2 overflow-hidden rounded bg-tm-os-photo">
                      <span className="block h-full bg-tm-cta" style={{ width: `${(count / distributionTotal) * 100}%` }} />
                    </span>
                    <span className="text-right">{count}</span>
                  </li>
                ))}
              </ol>}
              {!summary.data.distribution && distributionTotal > 0 && (
                <p className="mt-2 text-[13px] text-tm-muted">The bars show loaded reviews only.</p>
              )}
            </Group>
          ) : null}
        </aside>
      )}
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="text-[13px] tracking-[2px] text-tm-os-tag-amber-text">
      <span aria-hidden>{"★".repeat(value)}<span className="text-tm-os-muted">{"☆".repeat(5 - value)}</span></span>
    </span>
  );
}

function ReviewItem({ review }: { review: ReviewCard }) {
  const reply = useReplyToReview();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const intentKey = useRef("");
  return (
    <article className="wrap-anywhere p-4 text-[14px] leading-5">
      <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
        <h3 className="text-[15px]! font-semibold">{review.name}</h3>
        <span className="text-tm-muted">{review.date}</span>
      </div>
      {(review.jobTitle || review.suburb || review.tradie) ? (
        <p className="mt-0.5 text-[13px] text-tm-muted">
          {[review.jobTitle, review.suburb].filter(Boolean).join(" · ")}
          {review.tradie ? `${review.jobTitle || review.suburb ? " · " : ""}Tradie: ${review.tradie}` : ""}
        </p>
      ) : null}
      <div className="mt-1"><Stars value={review.rating} /></div>
      {review.quote && <blockquote className="mt-1.5 max-w-prose whitespace-pre-line">{review.quote}</blockquote>}
      {review.reply ? (
        <p className="mt-2.5 whitespace-pre-line border-l-[3px] border-tm-cta py-0.5 pl-3.5 text-[13px] leading-[21px]">
          <strong className="block font-semibold">Your reply</strong> {review.reply}
        </p>
      ) : (
        <Button size="sm" variant="secondary" className="mt-2.5 text-[13px]!" aria-label={`Reply to ${review.name}`}
          onClick={() => { reply.reset(); intentKey.current = crypto.randomUUID(); setDraft(""); setWriting(true); }}>Reply</Button>
      )}
      <ConfirmDialog
        open={writing}
        title="Post this reply?"
        confirmLabel="Post reply"
        pending={reply.isPending}
        disabled={!draft.trim()}
        onCancel={() => { if (!draft.trim() || window.confirm("Discard this reply?")) setWriting(false); }}
        onConfirm={() => reply.mutate({ id: review.id, reply: draft.trim(), idempotencyKey: intentKey.current }, { onSuccess: () => setWriting(false) })}
      >
        <FieldLabel unstyled className="block">
          <span className="sr-only">Reply to {review.name}</span>
          <Textarea unstyled
            aria-label={`Reply to ${review.name}`}
            placeholder="Write a short, friendly reply"
            rows={3}
            maxLength={2000}
            readOnly={reply.isPending}
            value={draft}
            onChange={(event) => {
              if (reply.error) {
                reply.reset();
                intentKey.current = crypto.randomUUID();
              }
              setDraft(event.target.value);
            }}
            className={cn("tm-input tm-textarea min-h-[72px] w-full", focusRing)}
          />
        </FieldLabel>
        Your reply will appear publicly next to {review.name}&apos;s review.
        {reply.error && <p role="alert" className="mt-2 text-tm-danger-text">{reply.error.message}</p>}
      </ConfirmDialog>
    </article>
  );
}