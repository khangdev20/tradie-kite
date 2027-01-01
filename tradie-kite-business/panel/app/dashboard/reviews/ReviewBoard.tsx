"use client";

import { useRef, useState } from "react";
import { cn } from "../../../lib/utils";
import { useReviews, useReviewsSummary, useReplyToReview } from "../../../lib/queries/facade";
import { toReviewCard, reviewDistribution, type ReviewCard } from "../../../lib/adapters/wave23";
import { ConfirmDialog } from "../../../components/confirm";
import { LoadMore } from "../../../components/load-more";
import { EmptyState, ErrorState, LoadingState } from "../../../components/states";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardContent, CardHeader } from "../../../components/ui/card";
import { Label } from "../../../components/ui/label";
import { Textarea } from "../../../components/ui/textarea";

const filters = ["All", "Needs a reply"] as const;
type Filter = (typeof filters)[number];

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

  const distribution = summary.data?.distribution ? [...summary.data.distribution] : reviewDistribution(cards);
  const distributionTotal = summary.data?.distribution ? distribution.reduce((a, b) => a + b, 0) : cards.length;
  const byProfile = summary.data?.byProfile ?? [];

  return (
    <div className={cn("grid items-start gap-6", showSummary && "xl:grid-cols-[minmax(0,1fr)_320px]")}>
      <section className="min-w-0 space-y-4" aria-labelledby="customer-reviews">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="customer-reviews" className="text-base font-semibold tracking-tight text-foreground">
            Customer reviews
          </h2>
          <div ref={allFilter} className="flex flex-wrap gap-1.5" role="group" aria-label="Review filters">
            {filters.map((label) => {
              const active = label === filter;
              return (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  data-on={active || undefined}
                  onClick={() => setFilter(label)}
                >
                  {label}
                </Button>
              );
            })}
          </div>
        </div>

        {summary.data && byProfile.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter reviews by tradie">
            <h3 className="mr-1 text-xs font-medium text-muted-foreground">By tradie</h3>
            <Button
              type="button"
              size="sm"
              variant={tradieFilter === null ? "default" : "outline"}
              aria-pressed={tradieFilter === null}
              onClick={() => setTradieFilter(null)}
            >
              Everyone
              <Badge variant={tradieFilter === null ? "secondary" : "outline"} className="ml-1">
                {summary.data.count}
              </Badge>
            </Button>
            {byProfile.map((p) => {
              const active = tradieFilter === p.profileId;
              return (
                <Button
                  key={p.profileId}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  className="h-auto max-w-full whitespace-normal break-words py-2"
                  onClick={() => setTradieFilter(p.profileId)}
                >
                  {p.name}
                  <Badge variant={active ? "secondary" : "outline"} className="ml-1">
                    {p.count}
                  </Badge>
                </Button>
              );
            })}
          </div>
        )}

        {reviews.isLoading && <LoadingState label="Loading reviews" />}
        {reviews.error && <ErrorState message={reviews.error.message} onRetry={() => reviews.refetch()} />}

        {visible.length > 0 && (
          <Card className="divide-y overflow-hidden py-0">
            {visible.map((review) => <ReviewItem key={review.id} review={review} />)}
          </Card>
        )}

        {reviews.data && !reviews.error && !visible.length && (
          filtered ? (
            <EmptyState
              title={reviews.hasNextPage ? "No matches in the reviews loaded so far" : "No reviews match these filters"}
              message={reviews.hasNextPage ? "Load more reviews to check earlier feedback." : undefined}
              action={<Button type="button" variant="outline" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              title="No reviews yet"
              message="Customer ratings and comments will appear here. You can post a public reply to each review."
            />
          )
        )}

        {reviews.data && (visible.length > 0 || reviews.hasNextPage) && (
          <div className="space-y-2">
            {reviews.hasNextPage && visible.length > 0 && filter !== "All" && (
              <p className="text-xs text-muted-foreground">
                Only loaded reviews are checked for replies. Load more to check earlier feedback.
              </p>
            )}
            <LoadMore
              loaded={visible.length}
              noun="reviews"
              hasMore={!!reviews.hasNextPage}
              loading={reviews.isFetchingNextPage}
              onLoadMore={() => { void reviews.fetchNextPage(); }}
            />
          </div>
        )}
      </section>

      {showSummary && (
        <aside aria-label="Business rating">
          {summary.isLoading ? (
            <LoadingState label="Loading business rating" rows={2} />
          ) : summary.error ? (
            <ErrorState message={summary.error.message} onRetry={() => summary.refetch()} />
          ) : summary.data ? (
            <Card>
              <CardHeader className="pb-3">
                <h2 className="text-sm font-semibold text-foreground">Business rating</h2>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  {summary.data.averageRating != null && (
                    <strong className="text-2xl font-semibold leading-none tracking-tight tabular-nums text-foreground">
                      {summary.data.averageRating.toFixed(1)}{" "}
                      <span className="text-sm font-normal text-muted-foreground">out of 5</span>
                    </strong>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {summary.data.count} {summary.data.count === 1 ? "review" : "reviews"}
                  </span>
                </div>

                {distributionTotal > 0 && (
                  <ol
                    aria-label={summary.data.distribution ? "Review ratings (all reviews)" : "Review ratings (loaded reviews)"}
                    className="space-y-2"
                  >
                    {distribution.map((count, index) => (
                      <li key={index} className="grid grid-cols-[24px_1fr_auto] items-center gap-2.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {5 - index}
                          <span className="sr-only">{index === 4 ? " star" : " stars"}</span>
                        </span>
                        <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{ width: `${(count / distributionTotal) * 100}%` }}
                          />
                        </span>
                        <span className="text-right tabular-nums">{count}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {!summary.data.distribution && distributionTotal > 0 && (
                  <p className="text-xs text-muted-foreground">The bars show loaded reviews only.</p>
                )}
              </CardContent>
            </Card>
          ) : null}
        </aside>
      )}
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="text-sm tracking-widest text-amber-600">
      <span aria-hidden="true">
        {"★".repeat(value)}
        <span className="text-muted-foreground/40">{"☆".repeat(5 - value)}</span>
      </span>
    </span>
  );
}

function ReviewItem({ review }: { review: ReviewCard }) {
  const reply = useReplyToReview();
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const intentKey = useRef("");

  return (
    <article className="space-y-2 break-words p-5 text-sm">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="font-semibold text-foreground">{review.name}</h3>
        <span className="text-xs text-muted-foreground">{review.date}</span>
      </div>
      {(review.jobTitle || review.suburb || review.tradie) && (
        <p className="text-xs text-muted-foreground">
          {[review.jobTitle, review.suburb].filter(Boolean).join(" · ")}
          {review.tradie ? `${review.jobTitle || review.suburb ? " · " : ""}Tradie: ${review.tradie}` : ""}
        </p>
      )}
      <div><Stars value={review.rating} /></div>
      {review.quote && <blockquote className="max-w-prose whitespace-pre-line text-foreground">{review.quote}</blockquote>}
      {review.reply ? (
        <div className="mt-2 border-l-2 border-primary pl-3.5 text-sm">
          <p className="font-semibold text-foreground">Your reply</p>
          <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{review.reply}</p>
        </div>
      ) : (
        <div className="pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Reply to ${review.name}`}
            onClick={() => {
              reply.reset();
              intentKey.current = crypto.randomUUID();
              setDraft("");
              setWriting(true);
            }}
          >
            Reply
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={writing}
        title="Post this reply?"
        confirmLabel="Post reply"
        pending={reply.isPending}
        disabled={!draft.trim()}
        onCancel={() => { if (!draft.trim() || window.confirm("Discard this reply?")) setWriting(false); }}
        onConfirm={() => reply.mutate(
          { id: review.id, reply: draft.trim(), idempotencyKey: intentKey.current },
          { onSuccess: () => setWriting(false) },
        )}
      >
        <div className="space-y-2 text-left">
          <Label htmlFor={`reply-${review.id}`} className="sr-only">Reply to {review.name}</Label>
          <Textarea
            id={`reply-${review.id}`}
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
          />
          <p>Your reply will appear publicly next to {review.name}&apos;s review.</p>
          {reply.error && <p role="alert" className="font-medium text-destructive">{reply.error.message}</p>}
        </div>
      </ConfirmDialog>
    </article>
  );
}
