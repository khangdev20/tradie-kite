"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import { tradeLabels, displayTradie, rateLabel, money, type DirectoryPage } from "@/lib/public-tradies";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { TradieMapbox, type MapPadding } from "@/components/stitch/TradieMapbox";

const TRADE_OPTIONS = ["All trades", ...Object.values(tradeLabels)];

type SheetState = "min" | "half" | "full";

function updateFilter(key: string, value?: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url.pathname + url.search);
}

export function FindClient() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("trade") || "";
  const trade = Object.entries(tradeLabels).find(([code]) => code === categoryParam)?.[1]
    || (TRADE_OPTIONS.includes(categoryParam) ? categoryParam : categoryParam ? tradeLabels.OTHER : "All trades");
  const term = searchParams.get("suburb") || "";
  const [suburb, setSuburb] = useState(term);
  const [previousTerm, setPreviousTerm] = useState(term);
  if (term !== previousTerm) {
    setPreviousTerm(term);
    setSuburb(term);
  }
  const onlyToday = searchParams.get("availableToday") === "true";
  const onlyFreeCallout = searchParams.get("freeCallout") === "true";
  const onlyEmergency = searchParams.get("emergency") === "true";
  const [origin, setOrigin] = useState<GeolocationCoordinates | null>(null);
  const sortParam = searchParams.get("sort");
  const sortBy = sortParam === "distance" && origin ? "distance" : sortParam === "rating" ? "rating" : "recommended";

  const [selectedSlug, setSelectedSlug] = useState("");

  // Desktop collapsible left overlay panel + floating bottom spotlight
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [spotlightOpen, setSpotlightOpen] = useState(true);
  // Mobile 3-state floating bottom sheet
  const [mobileSheet, setMobileSheet] = useState<SheetState>("half");
  // Trigger to recenter / fit all pins on Mapbox
  const [fitTrigger, setFitTrigger] = useState(0);
  // Track viewport breakpoint for accurate Mapbox camera padding
  const [isDesktop, setIsDesktop] = useState(true);

  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (isDesktop && spotlightOpen) {
          setSpotlightOpen(false);
        } else if (!isDesktop && mobileSheet === "full") {
          setMobileSheet("half");
        }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDesktop, spotlightOpen, mobileSheet]);

  const [geoNotice, setGeoNotice] = useState("");
  useEffect(() => {
    if (suburb.trim() === term) return;
    const timer = window.setTimeout(() => updateFilter("suburb", suburb.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [suburb, term]);
  const params = new URLSearchParams(searchParams);
  const category = Object.entries(tradeLabels).find(([, label]) => label === trade)?.[0];
  if (category) params.set("trade", category); else params.delete("trade");
  params.set("sort", sortBy);
  params.delete("lat");
  params.delete("lng");
  params.delete("offset");
  if (origin) {
    params.set("lat", String(origin.latitude));
    params.set("lng", String(origin.longitude));
  }
  const filterQuery = params.toString();
  const directory = useInfiniteQuery({
    queryKey: ["public-tradies", filterQuery],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) => apiGet<DirectoryPage>(`/public/tradies?${filterQuery}&offset=${pageParam}`, signal),
    getNextPageParam: page => page.hasMore ? page.offset + page.limit : undefined,
    retry: false,
  });
  const filtered = useMemo(() => directory.isError ? [] : directory.data?.pages.flatMap(page => page.items.map(displayTradie)) ?? [], [directory.data, directory.isError]);
  const pins = useMemo(() => filtered.flatMap(t => t.location ? [{ ...t, location: t.location }] : []), [filtered]);
  const loadMore = directory.hasNextPage && <button className="btn btn-s" disabled={directory.isFetching} onClick={() => directory.fetchNextPage()}>Load more tradies</button>;
  const status = directory.isError ? <div role="alert">Could not load tradies. <button className="btn btn-s" onClick={() => directory.refetch()}>Try again</button></div>
    : directory.isPending ? <div role="status" className="tm-skeleton min-h-16 p-4">Loading tradies…</div> : null;
  const activeTradie =
    filtered.find((t) => t.slug === selectedSlug) ?? filtered[0];

  const hasActiveFilters =
    onlyToday || onlyFreeCallout || onlyEmergency || suburb || origin || sortBy !== "recommended" || trade !== "All trades";

  function resetFilters() {
    setSuburb("");
    setOrigin(null);
    setGeoNotice("");
    window.history.replaceState(null, "", "/find");
    setFitTrigger((n) => n + 1);
  }

  function handleSelectTradie(slug: string, fromMapPin = false) {
    setSelectedSlug(slug);
    setSpotlightOpen(true);
    if (fromMapPin && isDesktop && drawerOpen) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cardRefs.current[slug]?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "nearest" });
    }
  }

  // Dynamic Mapbox camera padding so pins always stay centered in the visible map window.
  const mapPadding: MapPadding = useMemo(() => {
    if (isDesktop) {
      return {
        top: 124,
        bottom: spotlightOpen ? 168 : 64,
        left: drawerOpen ? 432 : 64,
        right: 72,
      };
    }
    return {
      top: 132,
      bottom: mobileSheet === "full" ? 360 : mobileSheet === "half" ? 260 : 120,
      left: 36,
      right: 52,
    };
  }, [isDesktop, drawerOpen, spotlightOpen, mobileSheet]);

  const resultCount = directory.data?.pages[0].total ?? 0;
  const resultLabel = resultCount === 1 ? "tradie" : "tradies";
  const headingTrade = trade === "All trades" ? "Local tradies" : `${trade} pros`;

  return (
    <div className="relative h-full w-full overflow-hidden bg-soft-sage">
      {/* Always-present single H1 for screen readers & consistent heading hierarchy across breakpoints */}
      <h1 className="sr-only">
        {headingTrade} {suburb && `near ${suburb}`}
      </h1>

      {/* LAYER 1: FLOATING TOP SEARCH & FILTER BAR */}
      <section
        aria-label="Search and filter tradies"
        className="pointer-events-none absolute inset-x-3 top-3 z-20 sm:inset-x-4 sm:top-4"
      >
        <div className="pointer-events-auto mx-auto flex max-w-[1380px] flex-col gap-2.5 rounded-2xl border border-border bg-warm-ivory p-2.5 shadow-elevated lg:flex-row lg:items-center lg:gap-2 lg:px-3 lg:py-2.5">
          {/* Search Inputs Row */}
          <form
            onSubmit={(e) => e.preventDefault()}
            className="grid grid-cols-2 gap-2 sm:grid-cols-12 lg:flex lg:flex-1 lg:items-center lg:gap-2"
          >
            <div className="sm:col-span-4 lg:w-32 lg:shrink-0 xl:w-40">
              <label htmlFor="find-trade" className="sr-only">
                Trade category
              </label>
              <select
                id="find-trade"
                value={trade}
                onChange={(e) => updateFilter("trade", Object.entries(tradeLabels).find(([, label]) => label === e.target.value)?.[0])}
                className="min-h-[44px] w-full rounded-xl border border-border bg-surface-elevated px-2.5 text-[14px] font-semibold text-ink focus:border-forest-green focus:outline-none focus:ring-2 focus:ring-soft-sage xl:px-3"
              >
                {TRADE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5 lg:min-w-[140px] lg:flex-1">
              <label htmlFor="find-suburb" className="sr-only">
                Suburb or name
              </label>
              <div className="relative">
                <StitchIcon
                  name="map-pin"
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-forest-green"
                />
                <input
                  id="find-suburb"
                  type="text"
                  maxLength={80}
                  value={suburb}
                  onChange={(e) => setSuburb(e.target.value)}
                  placeholder="Suburb or name"
                  className="min-h-[44px] w-full rounded-xl border border-border bg-surface-elevated pl-9 pr-3 text-[14px] font-medium text-ink placeholder:text-muted-green focus:border-forest-green focus:outline-none focus:ring-2 focus:ring-soft-sage"
                />
              </div>
            </div>

            <div className="col-span-2 sm:col-span-3 lg:w-36 lg:shrink-0 xl:w-44">
              <label htmlFor="find-sort" className="sr-only">
                Sort results
              </label>
              <select
                id="find-sort"
                value={sortBy}
                onChange={(e) => updateFilter("sort", e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-border bg-surface-elevated px-2.5 text-[14px] font-medium text-ink focus:border-forest-green focus:outline-none focus:ring-2 focus:ring-soft-sage xl:px-3"
              >
                <option value="recommended">Recommended</option>
                <option value="rating">Highest rated</option>
                <option value="distance" disabled={!origin}>Closest first</option>
              </select>
            </div>
            <button type="button" className="btn btn-s min-h-[44px]" aria-pressed={!!origin} onClick={() => {
              if (origin) { setOrigin(null); updateFilter("sort"); return; }
              if (!navigator.geolocation) { setGeoNotice("Location unavailable. Search by suburb."); return; }
              navigator.geolocation.getCurrentPosition(position => {
                const { latitude, longitude } = position.coords;
                if (latitude < -45 || latitude > -9 || longitude < 110 || longitude > 155) {
                  setGeoNotice("Find a Tradie covers Australia. Search by suburb.");
                  return;
                }
                setOrigin(position.coords); updateFilter("sort", "distance"); setGeoNotice("");
              }, () => setGeoNotice("Location unavailable. Search by suburb."));
            }}>Near me</button>
            {geoNotice && <span role="status">{geoNotice}</span>}
          </form>

          {/* Divider on desktop */}
          <div className="hidden h-7 w-px bg-border lg:block" aria-hidden="true" />

          {/* Quick Filter Chips + Smart Match CTA */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:overflow-visible lg:pb-0"
            role="group"
            aria-label="Quick filters"
          >
            <button
              type="button"
              aria-pressed={onlyToday}
              onClick={() => updateFilter("availableToday", onlyToday ? undefined : "true")}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-semibold transition-colors xl:px-3 ${
                onlyToday
                  ? "border-forest-green bg-forest-green text-warm-ivory"
                  : "border-border bg-surface-elevated text-ink hover:bg-soft-sage"
              }`}
            >
              <StitchIcon name="calendar" size={14} />
              <span>Available now</span>
            </button>
            <button
              type="button"
              aria-pressed={onlyFreeCallout}
              onClick={() => updateFilter("freeCallout", onlyFreeCallout ? undefined : "true")}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-semibold transition-colors xl:px-3 ${
                onlyFreeCallout
                  ? "border-forest-green bg-forest-green text-warm-ivory"
                  : "border-border bg-surface-elevated text-ink hover:bg-soft-sage"
              }`}
            >
              <StitchIcon name="check" size={14} />
              <span>$0 call-out</span>
            </button>
            <button
              type="button"
              aria-pressed={onlyEmergency}
              onClick={() => updateFilter("emergency", onlyEmergency ? undefined : "true")}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-semibold transition-colors xl:px-3 ${
                onlyEmergency
                  ? "border-forest-green bg-forest-green text-warm-ivory"
                  : "border-border bg-surface-elevated text-ink hover:bg-soft-sage"
              }`}
            >
              <StitchIcon name="bolt" size={14} />
              <span>Urgent</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-2 text-[13px] font-semibold text-forest-green underline underline-offset-4 hover:bg-soft-sage"
              >
                Clear
              </button>
            )}

            <Link
              href="/match"
              className="ml-auto inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-forest-green px-3 text-[13px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest xl:px-3.5"
            >
              <StitchIcon name="sparkles" size={15} className="text-kite-gold" />
              <span>Smart Match</span>
            </Link>
          </div>
        </div>
      </section>

      {/* LAYER 2 (DESKTOP): FLOATING COLLAPSIBLE LEFT RESULTS PANEL */}
      <aside
        aria-label="Matching tradies list"
        className="pointer-events-none absolute bottom-4 left-4 top-[92px] z-20 hidden flex-col lg:flex"
      >
        {!drawerOpen ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="pointer-events-auto inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-border bg-warm-ivory px-4 text-[14px] font-bold text-forest-green shadow-float transition-colors hover:bg-soft-sage"
          >
            <StitchIcon name="list" size={18} />
            <span>Show list ({filtered.length})</span>
          </button>
        ) : (
          <div className="pointer-events-auto flex max-h-full w-[396px] flex-col overflow-hidden rounded-[22px] border border-border bg-warm-ivory shadow-float">
            {/* Panel Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border bg-surface-elevated px-4 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate font-headline text-[19px] font-extrabold tracking-[-0.015em] text-forest-green">
                  {headingTrade} {suburb && `near ${suburb}`}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted-green" aria-live="polite">
                  <strong className="font-semibold tabular-nums text-ink">{resultCount}</strong>{" "}
                  {resultLabel} · Pay directly with 0% platform fees
                </p>
              </div>
              <button
                type="button"
                aria-label="Hide tradies list to expand map"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-border bg-warm-ivory px-2.5 text-[12px] font-semibold text-forest-green hover:bg-soft-sage"
              >
                <StitchIcon name="arrow-left" size={15} />
                <span>Hide</span>
              </button>
            </div>

            {/* Scrollable Tradie List */}
            <div aria-busy={directory.isFetching} className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
              {status || (filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-surface-elevated p-6 text-center">
                  <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-soft-sage text-forest-green">
                    <StitchIcon name="search" size={20} />
                  </div>
                  <h3 className="mt-3 font-title text-[17px] font-bold text-forest-green">
                    No tradies match those filters
                  </h3>
                  <p className="mt-1 text-[13px] text-muted-green">
                    Clear one of the quick filters to see tradies nearby.
                  </p>
                  <button type="button" onClick={resetFilters} className="btn btn-p mt-4 w-full">
                    Reset filters
                  </button>
                </div>
              ) : (
                filtered.map((tradie) => {
                  const isSelected = activeTradie?.slug === tradie.slug;
                  return (
                    <article
                      key={tradie.slug}
                      ref={(el) => {
                        cardRefs.current[tradie.slug] = el;
                      }}
                      onClick={() => handleSelectTradie(tradie.slug)}
                      className={`cursor-pointer rounded-2xl border bg-surface-elevated p-3.5 transition-all motion-reduce:transition-none ${
                        isSelected
                          ? "border-forest-green ring-1 ring-forest-green shadow-card"
                          : "border-border shadow-card hover:border-forest-green/50"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="relative size-[72px] shrink-0 overflow-hidden rounded-xl bg-warm-sand">
                          <Image src={tradie.photo} alt="" fill sizes="72px" className="object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-title text-[17px] font-semibold leading-tight text-forest-green [overflow-wrap:anywhere]">
                            <Link
                              href={`/p/${tradie.slug}`}
                              onClick={(e) => e.stopPropagation()}
                              className="hover:underline"
                            >
                              {tradie.businessName}
                            </Link>
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-green">
                            <span>{tradie.trade}</span>
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-ink">
                              {tradie.totalReviews > 0 && <StitchIcon name="star" size={13} className="text-amber" />}
                              {tradie.ratingLabel}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-muted-green [overflow-wrap:anywhere]">
                            {tradie.distanceKm != null && `${tradie.distanceKm.toFixed(1)} km · `}{tradie.suburb}
                          </p>
                        </div>
                      </div>

                      {(tradie.availableNow || tradie.licenceVerified) && (
                        <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-semibold text-forest-green">
                          {tradie.availableNow && (
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-soft-sage px-2.5 py-1">
                              <span aria-hidden="true" className="size-1.5 rounded-full bg-forest-green" />
                              Available now
                            </span>
                          )}
                          {tradie.licenceVerified && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap px-1 py-1">
                              <StitchIcon name="verified" size={14} />
                              {tradie.licenceLabel}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                        <div className="min-w-0 flex-1 tabular-nums">
                          <p className="text-[15px] font-semibold leading-5 text-ink">{rateLabel(tradie.hourlyRateCents)}</p>
                          <p className="mt-0.5 text-[12px] leading-4 text-muted-green">
                            {tradie.calloutFeeCents === null ? "Call-out on request" : `${money(tradie.calloutFeeCents)} call-out`}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          disabled={!tradie.location}
                          aria-label={`Focus ${tradie.businessName} on map`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectTradie(tradie.slug);
                          }}
                          className={`inline-flex size-12 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
                            isSelected
                              ? "border-forest-green bg-soft-sage text-forest-green"
                              : "border-border bg-warm-ivory text-muted-green hover:border-forest-green hover:text-forest-green"
                          }`}
                        >
                          <StitchIcon name="map-pin" size={16} />
                        </button>
                        <Link
                          href={`/p/${tradie.slug}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-forest-green px-4 text-[13px] font-semibold text-warm-ivory hover:bg-deep-forest"
                        >
                          View profile
                        </Link>
                      </div>
                    </article>
                  );
                })
              ))}
              {!!filtered.length && !pins.length && <p role="status">These tradies have no public map pins.</p>}
              {loadMore}
            </div>
          </div>
        )}
      </aside>

      {/* LAYER 3 (DESKTOP): FLOATING SELECTED TRADIE SPOTLIGHT CARD ON MAP */}
      {activeTradie && spotlightOpen && (
        <div
          className={`pointer-events-none absolute bottom-6 right-16 z-20 hidden justify-center lg:flex ${
            drawerOpen ? "left-[428px]" : "left-16"
          }`}
        >
          <section
            aria-label={`Selected tradie: ${activeTradie.businessName}`}
            className="pointer-events-auto flex w-full max-w-[490px] items-center gap-4 rounded-[20px] border border-border bg-surface-elevated p-4 shadow-float"
          >
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-warm-sand">
              <Image
                src={activeTradie.photo}
                alt={activeTradie.businessName}
                fill
                sizes="80px"
                className="object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-green">
                    Selected tradie {activeTradie.licenceLabel && `· ${activeTradie.licenceLabel}`}
                  </p>
                  <h3 className="truncate font-title text-[18px] font-bold text-forest-green">
                    {activeTradie.businessName}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss selected tradie card"
                  onClick={() => setSpotlightOpen(false)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-green hover:bg-soft-sage hover:text-forest-green"
                >
                  <StitchIcon name="close" size={18} />
                </button>
              </div>

              <p className="text-[13px] tabular-nums text-muted-green">
                {activeTradie.suburb} · {activeTradie.ratingLabel} ·{" "}
                <strong className="text-ink">{rateLabel(activeTradie.hourlyRateCents)}</strong>
              </p>

              <div className="mt-3 flex items-center gap-2">
                <Link
                  href={`/p/${activeTradie.slug}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-warm-ivory px-4 text-[13px] font-semibold text-forest-green hover:bg-soft-sage"
                >
                  Profile
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* LAYER 4 (MOBILE): ACCESSIBLE 3-STATE FLOATING BOTTOM SHEET */}
      <section
        aria-label="Nearby tradies bottom sheet"
        className={`absolute inset-x-0 bottom-0 z-20 flex flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-warm-ivory shadow-float transition-[height] duration-200 motion-reduce:transition-none lg:hidden ${
          mobileSheet === "full"
            ? "h-[78%]"
            : mobileSheet === "half"
              ? "h-[46%]"
              : "h-auto max-h-[196px]"
        }`}
      >
        <div className="flex flex-col gap-2 border-b border-border bg-surface-elevated px-4 pb-3 pt-2.5">
          <div className="mx-auto h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate font-title text-[16px] font-bold text-forest-green">
                {resultCount} {trade === "All trades" ? "local" : trade.toLowerCase()} {resultLabel} {suburb && `near ${suburb}`}
              </h2>
              <p className="text-[12px] text-muted-green" aria-live="polite">
                {activeTradie ? `Selected: ${activeTradie.businessName}` : "Tap a pin or adjust filters"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Bottom sheet height">
              {(
                [
                  { id: "min", label: "Min" },
                  { id: "half", label: "Half" },
                  { id: "full", label: "Full" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={mobileSheet === mode.id}
                  onClick={() => setMobileSheet(mode.id)}
                  className={`min-h-[44px] min-w-[44px] rounded-xl px-2.5 text-[12px] font-semibold ${
                    mobileSheet === mode.id
                      ? "bg-forest-green text-warm-ivory"
                      : "border border-border bg-warm-ivory text-ink"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Minimised quick-action bar for active pin */}
        {mobileSheet === "min" && activeTradie ? (
          <div className="flex items-center justify-between gap-3 bg-warm-ivory px-4 py-3">
            <div className="min-w-0">
              <h3 className="truncate font-title text-[15px] font-bold text-forest-green">
                {activeTradie.businessName}
              </h3>
              <p className="text-[12px] tabular-nums text-muted-green">
                {rateLabel(activeTradie.hourlyRateCents)}
              </p>
            </div>
            <Link
              href={`/p/${activeTradie.slug}`}
              className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl bg-forest-green px-4 text-[13px] font-semibold text-warm-ivory"
            >
              View profile
            </Link>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5">
            {status || (filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface-elevated p-5 text-center">
                <h3 className="font-title text-[16px] font-bold text-forest-green">No tradies match</h3>
                <button type="button" onClick={resetFilters} className="btn btn-p mt-3">
                  Reset filters
                </button>
              </div>
            ) : (
              filtered.map((tradie) => {
                const isSelected = activeTradie?.slug === tradie.slug;
                return (
                  <article
                    key={tradie.slug}
                    onClick={() => handleSelectTradie(tradie.slug)}
                    className={`rounded-2xl border bg-surface-elevated p-3.5 ${
                      isSelected ? "border-forest-green ring-1 ring-forest-green" : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate font-title text-[16px] font-bold text-forest-green">
                        {tradie.businessName}
                      </h3>
                      <span className="shrink-0 text-[13px] font-bold tabular-nums text-ink">
                        {rateLabel(tradie.hourlyRateCents)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-green">
                      {tradie.suburb} · {tradie.ratingLabel} {tradie.licenceLabel && `· ${tradie.licenceLabel}`}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        disabled={!tradie.location}
                          aria-label={`Focus ${tradie.businessName} on map`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectTradie(tradie.slug);
                        }}
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                          isSelected
                            ? "border-forest-green bg-soft-sage text-forest-green"
                            : "border-border bg-warm-ivory text-muted-green"
                        }`}
                      >
                        <StitchIcon name="map-pin" size={16} />
                      </button>
                      <Link
                        href={`/p/${tradie.slug}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-warm-ivory px-3.5 text-[13px] font-semibold text-forest-green"
                      >
                        Profile
                      </Link>
                    </div>
                  </article>
                );
              })
            ))}
            {!!filtered.length && !pins.length && <p role="status">These tradies have no public map pins.</p>}
              {loadMore}
          </div>
        )}
      </section>

      {/* FLOATING TOP-RIGHT MAP UTILITY CONTROLS (Fit all pins) */}
      <div className="pointer-events-none absolute right-4 top-[92px] z-20 hidden items-center gap-2 lg:flex">
        <button
          type="button"
          onClick={() => setFitTrigger((n) => n + 1)}
          className="pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface-elevated px-3.5 text-[13px] font-semibold text-forest-green shadow-elevated transition-colors hover:bg-soft-sage"
        >
          <StitchIcon name="navigation" size={15} />
          <span>Fit all pins ({pins.length})</span>
        </button>
      </div>

      {/* LAYER 0: FULL-BLEED CENTRALIZED MAPBOX CANVAS (placed last in DOM for natural keyboard Tab order) */}
      <div className="absolute inset-0 z-0">
        <TradieMapbox
          tradies={pins}
          selectedSlug={activeTradie?.slug}
          onSelect={(slug) => handleSelectTradie(slug, true)}
          height="100%"
          padding={mapPadding}
          fitTrigger={fitTrigger}
          controlsPosition="bottom-right"
          ariaLabel={`Map showing ${pins.length} tradies`}
        />
      </div>
    </div>
  );
}
