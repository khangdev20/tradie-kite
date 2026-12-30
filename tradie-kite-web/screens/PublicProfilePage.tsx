"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@tradiemate/ui";
import { useMatchDraft } from "@/lib/match-draft";
import { displayTradie, money, rateLabel, type PublicProfile } from "@/lib/public-tradies";
import { ApiError, apiGet } from "@/lib/api";
import { DEMO_TRADIES, formatAud } from "@/lib/stitch-mock-data";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { TradieAvatar } from "@/components/stitch/TradieAvatar";
import { TradieMapbox } from "@/components/stitch/TradieMapbox";

export function PublicProfilePage({ preview = false, expectedProfile }: { preview?: boolean; expectedProfile?: string }) {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const { results } = useMatchDraft();
  const from = !preview && results?.slug === slug ? results : null;
  const backHref = from?.source === "match" ? "/match" : from?.query ? `/find?${from.query}` : "/find";
  const backLabel = from?.source === "match" ? "Back to matches" : "Back to Find a Tradie";
  const backLink = (
    <Link
      replace={!!from}
      href={backHref}
      className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-forest-green hover:underline"
    >
      <StitchIcon name="arrow-left" size={16} />
      <span>{backLabel}</span>
    </Link>
  );

  const demoTradie = preview ? DEMO_TRADIES.find((t) => t.slug === slug) : undefined;

  const { data: cached, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["profile", slug, expectedProfile],
    gcTime: 0,
    refetchOnMount: "always",
    queryFn: ({ signal }) => apiGet<PublicProfile>(`/public/profiles/${encodeURIComponent(slug)}`, signal),
    enabled: !!slug && !demoTradie,
    retry: false,
  });

  const data = demoTradie ? undefined : cached;
  if ((isLoading || isFetching) && !demoTradie) {
    return (
      <div className="mx-auto max-w-[1160px] px-5 py-12 sm:px-6" role="status" aria-label="Loading tradie profile">
        <div className="tm-skeleton h-56 w-full" />
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="tm-skeleton h-64 lg:col-span-8" />
          <div className="tm-skeleton h-64 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (error && !demoTradie && !(error instanceof ApiError && error.status === 404)) {
    return (
      <section className="mx-auto max-w-xl p-8" role="alert">
        {backLink}
        <h1>Could not load profile</h1>
        <button className="btn btn-s" onClick={() => refetch()}>
          Try again
        </button>
      </section>
    );
  }
  if (
    (error || !data || data.slug !== slug || (expectedProfile && data.id !== expectedProfile)) &&
    !demoTradie
  ) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20 sm:px-6">
        <h1 className="font-headline text-3xl font-extrabold text-forest-green">Profile not found</h1>
        <p className="my-4">This tradie profile may have been removed or the link is incorrect.</p>
        {backLink}
      </div>
    );
  }

  const live = data ? displayTradie(data) : null;
  const isLive = Boolean(data);
  const displayName = data
    ? live!.businessName
    : demoTradie!.businessName;
  const ownerSubline = data
    ? live!.trade
    : `${demoTradie!.ownerName} · ${demoTradie!.trade} · ${demoTradie!.suburb}, ${demoTradie!.state}`;
  const rating = data ? data.avgRating : demoTradie!.rating;
  const totalReviews = data ? data.totalReviews : demoTradie!.reviewCount;
  const licenceVerified = data ? data.licenceVerified : true;
  const insuranceVerified = data ? data.insuranceVerified : true;
  const hourlyRateCents = data
    ? data.hourlyRatePublic
      ? data.hourlyRateCents
      : null
    : demoTradie!.hourlyRateCents;
  const bio = data ? data.bio : demoTradie!.bio;

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-4 sm:px-6 lg:py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-[14px] text-muted-green">
        {backLink}
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Main Profile Content */}
        <div className="flex flex-col gap-8 lg:col-span-8">
          {/* Hero Header Card */}
          <section className="overflow-hidden rounded-[24px] border border-border bg-surface-elevated shadow-card">
            {demoTradie && !isLive && (
              <div className="relative h-52 w-full bg-deep-forest sm:h-64">
                <Image
                  src={demoTradie.photo}
                  alt={`${demoTradie.businessName} on site`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 66vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-deep-forest/80 via-deep-forest/20 to-transparent" />
                <span className="absolute right-4 top-4 rounded-full bg-warm-ivory/95 px-3 py-1 text-[12px] font-semibold text-forest-green">
                  Sample Stitch profile
                </span>
              </div>
            )}

            <div className="p-4 sm:p-8">
              <div className="flex items-start gap-3 sm:gap-5">
                {live ? (
                  <TradieAvatar tradie={live} />
                ) : (
                  <span aria-hidden="true" className="av av-lg shrink-0 border-2 border-forest-green/15">
                    {demoTradie!.initials}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="font-headline text-[24px] [overflow-wrap:anywhere] font-extrabold leading-[1.15] tracking-[-0.02em] text-forest-green sm:text-[38px]">
                    {displayName}
                  </h1>
                  <p className="mt-1 text-[15px] font-medium text-muted-green">{ownerSubline}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {totalReviews > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-warm-sand px-3 py-1 text-[13px] font-semibold text-ink tabular-nums">
                        <StitchIcon name="star" size={14} className="text-amber" />
                        <span>{rating.toFixed(1)}</span>
                        <span className="text-muted-green">({totalReviews} reviews)</span>
                      </span>
                    ) : (
                      <span className="rounded-full bg-warm-sand px-3 py-1 text-[13px] font-semibold text-muted-green">
                        New to TradieKite
                      </span>
                    )}
                    {licenceVerified && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-sage px-3 py-1 text-[13px] font-semibold text-forest-green">
                        <StitchIcon name="verified" size={14} />
                        <span>{demoTradie && !isLive ? demoTradie.licenceLabel : "Licence verified"}</span>
                      </span>
                    )}
                    {insuranceVerified && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-soft-sage px-3 py-1 text-[13px] font-semibold text-forest-green">
                        <StitchIcon name="shield" size={14} />
                        <span>{demoTradie && !isLive ? demoTradie.insuranceLimit : "Insured"}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Credentials Grid */}
              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-warm-sand p-3 sm:grid-cols-3 sm:p-5">
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                    Hourly rate
                  </dt>
                  <dd className="mt-1 font-display text-[16px] font-extrabold tabular-nums sm:text-[20px] text-forest-green">
                    {rateLabel(hourlyRateCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                    Call-out fee
                  </dt>
                  <dd className="mt-1 font-display text-[16px] font-extrabold tabular-nums sm:text-[20px] text-ink">
                    {demoTradie && !isLive
                      ? demoTradie.calloutFeeCents === 0
                        ? "$0"
                        : formatAud(demoTradie.calloutFeeCents)
                      : data?.calloutFeeCents != null
                        ? money(data.calloutFeeCents)
                        : "Quote on request"}
                  </dd>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                    Payment terms
                  </dt>
                  <dd className="mt-1 text-[14px] font-semibold text-ink">
                    Direct to tradie · 0% platform cut
                  </dd>
                </div>
              </dl>
              {live && data && (
                <div className="mt-4 space-y-3">
                  <p className="text-[15px] text-ink">
                    <strong>Service area</strong> · {live.suburb}
                  </p>
                  {data.acceptsRequests ? (
                    <Link
                      className="btn btn-p min-h-[52px] w-full"
                      href={`/book?tradie=${encodeURIComponent(live.slug)}&profile=${data.id}`}
                    >
                      Request a job
                    </Link>
                  ) : (
                    <p role="status">This tradie is currently unavailable for new requests.</p>
                  )}
                </div>
              )}
              {bio && (
                <p className="mt-6 border-t border-border pt-6 text-[16px] leading-[1.65] text-ink">{bio}</p>
              )}
            </div>
          </section>

          {/* Services & Guide Estimates (shown for Stitch demo profiles) */}
          {demoTradie && !isLive && (
            <section id="services" aria-labelledby="services-heading" className="rounded-[24px] border border-border bg-surface-elevated p-6 shadow-card sm:p-8">
              <h2 id="services-heading" className="font-headline text-[24px] font-bold text-forest-green">
                Common services &amp; guide prices
              </h2>
              <p className="mt-1 text-[14px] text-muted-green">
                Illustrative AUD estimates incl. GST. Final price is always agreed directly with {demoTradie.ownerName}.
              </p>
              <div className="mt-5 divide-y divide-border">
                {demoTradie.services.map((svc) => (
                  <div key={svc.name} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div>
                      <p className="font-title text-[17px] font-bold text-ink">{svc.name}</p>
                      <p className="text-[13px] text-muted-green">Typical time: {svc.duration}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-display text-[17px] font-extrabold tabular-nums text-forest-green">
                        {svc.estimate}
                      </span>
                      <Link
                        href={`/book?preview=sample&tradie=${encodeURIComponent(demoTradie.slug)}&service=${encodeURIComponent(svc.name)}`}
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-border bg-warm-ivory px-3.5 text-[13px] font-semibold text-forest-green hover:bg-soft-sage"
                      >
                        Select
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Service Area Mapbox Map (for demo profiles with coordinates) */}
          {demoTradie && !isLive && (
            <section id="service-area" aria-labelledby="service-area-heading" className="overflow-hidden rounded-[24px] border border-border bg-surface-elevated shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4 sm:px-8">
                <div>
                  <h2 id="service-area-heading" className="font-headline text-[22px] font-bold text-forest-green">
                    Service area
                  </h2>
                  <p className="text-[14px] text-muted-green">
                    Based in {demoTradie.suburb}, {demoTradie.state} · Servicing surrounding Brisbane suburbs
                  </p>
                </div>
                <span className="rounded-full bg-soft-sage px-3 py-1 text-[12px] font-semibold text-forest-green">
                  Mapbox live map
                </span>
              </div>
              <TradieMapbox
                tradies={[demoTradie]}
                selectedSlug={demoTradie.slug}
                height={280}
                ariaLabel={`Mapbox map showing ${demoTradie.businessName}'s service area in ${demoTradie.suburb}`}
              />
            </section>
          )}

          {/* Customer Reviews */}
          <section id="reviews" aria-labelledby="reviews-heading">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 id="reviews-heading" className="font-headline text-[26px] font-bold text-forest-green">
                Verified customer reviews
              </h2>
              {totalReviews > 0 && (
                <span className="text-[14px] font-semibold text-muted-green tabular-nums">
                  {rating.toFixed(1)} average · {totalReviews} total
                </span>
              )}
            </div>

            {data ? (
              data.reviews.length === 0 ? (
                <EmptyState title="No reviews yet" description="Be the first to leave a review." />
              ) : (
                <div className="flex flex-col gap-4">
                  {data.reviews.map((review, i) => (
                    <article key={i} className="rounded-[20px] border border-border bg-surface-elevated p-6 shadow-card">
                      <div className="flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-1 text-amber" aria-label={`${review.rating} out of 5 stars`}>
                          {Array.from({ length: Math.round(review.rating) }).map((_, s) => (
                            <StitchIcon key={s} name="star" size={15} />
                          ))}
                        </span>
                        <span className="text-[13px] tabular-nums text-muted-green">
                          {new Date(review.createdAt).toLocaleDateString("en-AU")}
                        </span>
                      </div>
                      {review.comment && (
                        <p className="mt-3 text-[15px] leading-[1.6] text-ink">{review.comment}</p>
                      )}
                    </article>
                  ))}
                </div>
              )
            ) : (
              <div className="flex flex-col gap-4">
                {demoTradie!.reviews.map((review) => (
                  <article key={review.author + review.date} className="rounded-[20px] border border-border bg-surface-elevated p-6 shadow-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-title text-[16px] font-bold text-ink">{review.author}</p>
                        <p className="text-[13px] text-muted-green">
                          {review.suburb} · {review.job}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-0.5 text-amber" aria-label={`${review.rating} out of 5 stars`}>
                          {Array.from({ length: review.rating }).map((_, idx) => (
                            <StitchIcon key={idx} name="star" size={14} />
                          ))}
                        </span>
                        <span className="text-[13px] tabular-nums text-muted-green">{review.date}</span>
                      </div>
                    </div>
                    <p className="mt-3 text-[15px] leading-[1.6] text-ink">{review.comment}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Booking Card */}
        {demoTradie && <aside id="availability" aria-label="Book appointment" className="lg:sticky lg:top-24 lg:col-span-4">
          <div className="rounded-[24px] border border-border bg-surface-elevated p-6 shadow-elevated">
            <span className="inline-flex rounded-full bg-soft-sage px-3 py-1 text-[12px] font-semibold text-forest-green">
              {demoTradie ? `Next slot: ${demoTradie.nextSlot}` : "Direct booking"}
            </span>
            <h2 className="mt-3 font-title text-[22px] font-bold text-forest-green">
              Book {displayName}
            </h2>
            <p className="mt-1 text-[14px] text-muted-green">
              Choose an open time or request a quote. You pay the tradie directly after the job is done.
            </p>

            {demoTradie && (
              <div className="mt-5">
                <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted-green">
                  Quick slots ({demoTradie.slots[0]?.day})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {demoTradie.slots[0]?.times.slice(0, 3).map((slot) => (
                    <Link
                      key={slot}
                      href={`/book?preview=sample&tradie=${encodeURIComponent(demoTradie.slug)}&slot=${encodeURIComponent(`${demoTradie.slots[0].day} ${slot}`)}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-warm-ivory px-2 text-[13px] font-semibold tabular-nums text-forest-green hover:border-forest-green hover:bg-soft-sage"
                    >
                      {slot}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                href={`/book?preview=sample&tradie=${encodeURIComponent(slug ?? "daves-plumbing-co")}`}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-forest-green px-5 text-[15px] font-semibold text-warm-ivory hover:bg-deep-forest"
              >
                <span>Choose appointment time</span>
                <StitchIcon name="arrow-right" size={18} />
              </Link>
              <Link
                href={`/book?preview=sample&tradie=${encodeURIComponent(slug ?? "daves-plumbing-co")}&mode=quote`}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-border bg-warm-ivory px-5 text-[15px] font-semibold text-forest-green hover:bg-soft-sage"
              >
                Request a quote first
              </Link>
            </div>

            <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4 text-[13px] text-muted-green">
              <div className="flex items-center gap-2">
                <StitchIcon name="shield" size={16} className="text-forest-green" />
                <span>ABN &amp; licence checked on TradieKite</span>
              </div>
              <div className="flex items-center gap-2">
                <StitchIcon name="car" size={16} className="text-forest-green" />
                <span>Live arrival ETA SMS before they drive</span>
              </div>
            </div>
          </div>
        </aside>}
        {live &&
          data &&
          (live.location ||
            (live.availableNow && data.acceptsRequests) ||
            live.emergencyCallouts ||
            !!live.tradeSpecialties?.length) && (
            <aside className="lg:col-span-4">
              <section className="space-y-4 rounded-[24px] border border-border bg-surface-elevated p-6 shadow-card">
                <h2 className="font-headline text-2xl font-bold">Service details</h2>
                {live.location && (
                  <TradieMapbox tradies={[{ ...live, location: live.location }]} height={280} />
                )}
                {live.availableNow && data.acceptsRequests && <p>Available now</p>}
                {live.emergencyCallouts && <p>Emergency call-outs</p>}
                {!!live.tradeSpecialties?.length && <p>{live.tradeSpecialties.join(", ")}</p>}
              </section>
            </aside>
          )}
      </div>
    </div>
  );
}
