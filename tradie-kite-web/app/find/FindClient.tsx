"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { TradieAvatar } from "@/components/stitch/TradieAvatar";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ApiError, apiGet } from "@/lib/api";
import { useMatchDraft, usePreviousResults, useRestoreResult, resultPosition } from "@/lib/match-draft";
import {
  tradeCode,
  tradeLabels,
  displayTradie,
  rateLabel,
  money,
  type DirectoryPage,
  type PublicTradie,
} from "@/lib/public-tradies";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { mapConfigured, TradieMapbox, type MapPadding } from "@/components/stitch/TradieMapbox";

const TRADE_OPTIONS = ["All trades", ...Object.values(tradeLabels)];

const fieldStyle =
  "h-11 w-full rounded-xl border border-border bg-surface-elevated text-sm text-ink focus:border-forest-green focus:ring-2 focus:ring-soft-sage";

function FilterSelect({ className = "font-medium", ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        {...props}
        className={`${fieldStyle} cursor-pointer appearance-none py-0 pl-3 pr-9 sm:pl-4 sm:pr-10 forced-colors:appearance-auto forced-colors:pr-1 ${className}`}
      />
      <StitchIcon
        name="chevron-down"
        size={18}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-green forced-colors:hidden"
      />
    </div>
  );
}

type SheetState = "min" | "half" | "full";

function updateFilter(key: string, value?: string) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url.pathname + url.search);
}

// Scroll only the result list. On short screens a card can be taller than the
// map sheet, and scrollIntoView can move the sheet's controls off screen.
function focusInList(target: HTMLElement, region: HTMLElement) {
  target.focus({ preventScroll: true });
  const list = target.closest("[data-results-scroll]");
  if (!list) return;
  const viewport = list.getBoundingClientRect();
  const box = region.getBoundingClientRect();
  const top = box.top - viewport.top - 12;
  const bottom = box.bottom - viewport.bottom + 12;
  const delta = top < 0 || box.height + 24 > viewport.height ? top : Math.max(0, bottom);
  if (delta) list.scrollBy({ top: delta, behavior: "instant" });
}

function useBox() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: element.offsetWidth, height: element.offsetHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

export function FindClient() {
  const searchParams = useSearchParams();
  const categoryParam = searchParams.get("trade") || "";
  const category = tradeCode(categoryParam);
  const unsupported = !!categoryParam && categoryParam !== "All trades" && !category;
  const trade = category ? tradeLabels[category] : "All trades";
  const { choose } = useMatchDraft();
  const previous = usePreviousResults("find");
  const from = previous?.source === "find" ? previous : null;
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
  const [origin, setOrigin] = useState<GeolocationCoordinates | null>(from?.origin ?? null);
  const sortParam = searchParams.get("sort");
  const sortBy =
    sortParam === "distance" && origin ? "distance" : sortParam === "rating" ? "rating" : "recommended";

  const [selectedSlug, setSelectedSlug] = useState(from?.slug ?? "");

  // Desktop collapsible left overlay panel + floating bottom spotlight
  const [drawerOpen, setDrawerOpen] = useState(from?.drawerOpen ?? true);
  const [spotlightOpen, setSpotlightOpen] = useState(from?.spotlightOpen ?? true);
  // Mobile 3-state floating bottom sheet
  const [mobileSheet, setMobileSheet] = useState<SheetState>(from?.sheet ?? "half");
  // Trigger to recenter / fit all pins on Mapbox
  const [fitTrigger, setFitTrigger] = useState(0);
  const [measureViewport, viewport] = useBox();
  const [measureFilters, filters] = useBox();
  const [measurePanel, panel] = useBox();
  const [measureList, list] = useBox();
  const [measureSpotlight, spotlight] = useBox();
  const isDesktop = viewport.width >= 1024;
  const compact = !isDesktop || viewport.height < 500;
  const [filtersOpen, setFiltersOpen] = useState(from?.filtersOpen ?? false);
  const [mapFailed, setMapFailed] = useState(false);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const pagination = useRef<HTMLDivElement>(null);
  const focusAppend = useRef(false);
  const locationAttempt = useRef(0);
  useEffect(() => {
    return () => {
      locationAttempt.current = 0;
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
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
  const params = new URLSearchParams();
  if (category) params.set("trade", category);
  if (term) params.set("suburb", term);
  if (onlyToday) params.set("availableToday", "true");
  if (onlyFreeCallout) params.set("freeCallout", "true");
  if (onlyEmergency) params.set("emergency", "true");
  if (sortBy !== "recommended") params.set("sort", sortBy);
  const query = params.toString();
  if (origin) {
    params.set("lat", String(origin.latitude));
    params.set("lng", String(origin.longitude));
  }
  const filterQuery = params.toString();
  const directory = useInfiniteQuery({
    queryKey: ["public-tradies", filterQuery],
    initialPageParam: 0,
    enabled: !unsupported,
    // A fresh public list on return also keeps coordinate queries out of inactive caches.
    gcTime: 0,
    queryFn: ({ signal, pageParam }) =>
      apiGet<DirectoryPage>(`/public/tradies?${filterQuery}&offset=${pageParam}`, signal),
    getNextPageParam: (page) => (page.hasMore ? page.offset + page.limit : undefined),
    retry: false,
  });
  // Keep this query's confirmed pages only on a transient failure to append.
  const nextPageFailed =
    directory.isFetchNextPageError &&
    !!directory.data?.pages.length &&
    (!(directory.error instanceof ApiError) ||
      directory.error.status >= 500 ||
      [408, 429].includes(directory.error.status));
  const listFailed = directory.isError && !nextPageFailed;
  const pages = unsupported || listFailed ? undefined : directory.data?.pages;
  const pageCount = pages?.length ?? 0;
  const { filtered, added } = useMemo(() => {
    // Offset pages can overlap if the public ranking changes between requests.
    const bySlug = new Map<string, PublicTradie>();
    let priorCount = 0;
    for (const page of pages ?? []) {
      priorCount = bySlug.size;
      for (const item of page.items) bySlug.set(item.slug, item);
    }
    return { filtered: Array.from(bySlug.values(), displayTradie), added: bySlug.size - priorCount };
  }, [pages]);
  const pins = useMemo(
    () => filtered.flatMap((t) => (t.location ? [{ ...t, location: t.location }] : [])),
    [filtered],
  );
  const returning = from?.query === query && !unsupported;
  const restoringPages = returning && directory.hasNextPage && pageCount < from.pages;
  const morePages = restoringPages && directory.isSuccess;
  const { fetchNextPage, isFetching } = directory;
  useEffect(() => {
    if (!morePages || isFetching) return;
    void fetchNextPage({ cancelRefetch: false }).then((result) => {
      // A profile may have been opened from the map with the list collapsed.
      if (result.isFetchNextPageError) {
        setDrawerOpen(true);
        setMobileSheet((sheet) => (sheet === "min" ? "half" : sheet));
      }
    });
  }, [morePages, isFetching, fetchNextPage]);
  const missing =
    returning && directory.isSuccess && !morePages && !filtered.some((t) => t.slug === from.slug);

  useEffect(() => {
    focusAppend.current = false;
  }, [filterQuery, unsupported]);

  // On return the list can switch to a measured map sheet after the API responds.
  const layoutReady = filters.height > 0 && viewport.width > 0;
  useEffect(() => {
    if (isFetching || !layoutReady) return;
    const manual = focusAppend.current;
    focusAppend.current = false;
    const footer = pagination.current;
    if (!footer || (document.activeElement !== document.body && !footer.contains(document.activeElement)))
      return;
    if (nextPageFailed) {
      const retry = footer.querySelector("button");
      if (retry) focusInList(retry, footer);
    } else if (manual && pageCount > 1) {
      const first = filtered[filtered.length - added];
      const card = first && cardRefs.current[first.slug];
      const target =
        card?.querySelector<HTMLElement>("h3 a") ?? footer.querySelector<HTMLElement>('[role="status"]');
      if (target) focusInList(target, card ?? target);
    }
  }, [isFetching, nextPageFailed, pageCount, filtered, added, layoutReady, list.height]);

  const retryMore = nextPageFailed && !isFetching;
  const progress = directory.isFetchingNextPage ? "Loading more tradies…" : "";
  const appended = added
    ? `${added} more ${added === 1 ? "tradie" : "tradies"} loaded.`
    : "No new tradies to show.";
  const loadMore = pages && (directory.hasNextPage || pageCount > 1) && (
    <div ref={pagination} className="col-span-full grid justify-items-center gap-2 text-center">
      {retryMore && (
        <p id="more-error" role="alert" className="text-balance text-sm text-ink">
          Couldn’t load more tradies. Your current results are still here.
        </p>
      )}
      {directory.hasNextPage && (
        <button
          type="button"
          className="btn btn-s min-h-12 w-full max-w-sm aria-disabled:cursor-wait"
          aria-disabled={isFetching}
          aria-describedby={retryMore ? "more-error" : undefined}
          onClick={(event) => {
            if (isFetching) return;
            event.currentTarget.focus({ preventScroll: true });
            // Profile returns have their own focus target once all saved pages are available.
            focusAppend.current = !restoringPages;
            void fetchNextPage({ cancelRefetch: false });
          }}
        >
          {directory.isFetchingNextPage && (
            <span className="tm-spinner" aria-hidden="true" />
          )}
          {progress || (retryMore ? "Retry loading more" : "Load more tradies")}
        </button>
      )}
      <p role="status" tabIndex={-1} className={added ? "sr-only" : "text-sm text-muted-green"}>
        {progress || (!retryMore && pageCount > 1 ? appended : "")}
      </p>
    </div>
  );
  const status = unsupported ? (
    <div
      role="alert"
      className="col-span-full grid justify-items-start gap-3 rounded-xl bg-surface-elevated p-4"
    >
      This trade isn’t in the directory. Choose another category or browse all trades.
      <button className="btn btn-s" onClick={() => updateFilter("trade")}>
        Show all trades
      </button>
    </div>
  ) : listFailed ? (
    <div role="alert">
      Could not load tradies.{" "}
      <button className="btn btn-s" onClick={() => directory.refetch()}>
        Try again
      </button>
    </div>
  ) : directory.isPending ? (
    <div role="status" className="col-span-full grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <span className="sr-only">Loading tradies…</span>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          aria-hidden="true"
          className="rounded-2xl border border-border bg-surface-elevated p-4 shadow-card"
        >
          <div className="flex items-start gap-3">
            <div className="tm-skeleton size-11 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2 pt-1">
              <div className="tm-skeleton h-4 w-3/4" />
              <div className="tm-skeleton h-3 w-1/2" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="tm-skeleton h-3 w-full" />
            <div className="tm-skeleton h-3 w-2/3" />
          </div>
          <div className="mt-4 flex gap-2">
            <div className="tm-skeleton h-11 flex-1" />
            <div className="tm-skeleton h-11 flex-1" />
          </div>
        </div>
      ))}
    </div>
  ) : null;
  const activeTradie = filtered.find((t) => t.slug === selectedSlug) ?? filtered[0];

  const hasActiveFilters =
    unsupported ||
    onlyToday ||
    onlyFreeCallout ||
    onlyEmergency ||
    suburb ||
    origin ||
    sortBy !== "recommended" ||
    trade !== "All trades";

  function profileLink(slug: string, target = slug) {
    return {
      href: `/p/${encodeURIComponent(slug)}`,
      "data-result": target,
      onNavigate: () =>
        choose(null, {
          ...resultPosition(slug, target),
          source: "find",
          query,
          origin,
          sheet: mobileSheet,
          drawerOpen,
          spotlightOpen,
          filtersOpen,
          pages: pageCount,
        }),
    };
  }

  function resetFilters() {
    locationAttempt.current++;
    setFiltersOpen(false);
    setSelectedSlug("");
    setSuburb("");
    setOrigin(null);
    setGeoNotice("");
    window.history.replaceState(null, "", "/find");
    setFitTrigger((n) => n + 1);
  }

  function handleSelectTradie(slug: string, fromMapPin = false) {
    setSelectedSlug(slug);
    setSpotlightOpen(true);
    if (fromMapPin && (!isDesktop || drawerOpen)) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cardRefs.current[slug]?.scrollIntoView({
        behavior: reduceMotion ? "instant" : "smooth",
        block: "nearest",
      });
    }
  }

  function nearMe() {
    const attempt = ++locationAttempt.current;
    if (origin) {
      setOrigin(null);
      updateFilter("sort");
      return;
    }
    const unavailable = () => {
      if (attempt === locationAttempt.current) setGeoNotice("Location unavailable. Search by suburb.");
    };
    if (!navigator.geolocation) return unavailable();
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (attempt !== locationAttempt.current) return;
      const { latitude, longitude } = coords;
      if (latitude < -45 || latitude > -9 || longitude < 110 || longitude > 155) {
        setGeoNotice("Find a Tradie covers Australia. Search by suburb.");
        return;
      }
      setOrigin(coords);
      updateFilter("sort", "distance");
      setGeoNotice("");
    }, unavailable);
  }

  const top = filters.height + 24;
  const available = viewport.height - top;
  const mapMode = mapConfigured && !mapFailed && pins.length > 0 && available >= 350;
  const showPanel = !mapMode || !isDesktop || drawerOpen;
  const showSpotlight = mapMode && isDesktop && spotlightOpen && !!activeTradie?.location;
  const minimised = mapMode && !isDesktop && mobileSheet === "min";
  const mapPadding: MapPadding = {
    top: top + (isDesktop ? 64 : 28),
    bottom: isDesktop ? (showSpotlight ? spotlight.height + 76 : 64) : panel.height + 92,
    left: isDesktop && drawerOpen ? panel.width + 84 : 72,
    right: 120,
  };
  const ready = directory.isSuccess && !morePages && !isFetching && layoutReady;
  useRestoreResult(returning ? from : null, ready, missing);
  const quickFilters = [
    { key: "availableToday", pressed: onlyToday, label: "Available now", icon: "calendar" },
    { key: "freeCallout", pressed: onlyFreeCallout, label: "$0 call-out", icon: "check" },
    { key: "emergency", pressed: onlyEmergency, label: "Urgent", icon: "bolt" },
  ] as const;
  const filterCount =
    quickFilters.filter((f) => f.pressed).length + Number(!!origin) + Number(sortBy === "rating");
  const resultCount = pages?.at(-1)?.total ?? 0;
  const resultLabel = resultCount === 1 ? "tradie" : "tradies";
  const headingTrade = trade === "All trades" ? "Local tradies" : `${trade} pros`;

  return (
    <div
      ref={measureViewport}
      data-results-scroll={!mapMode || undefined}
      className={`relative isolate flex h-full flex-col gap-3 bg-soft-sage p-3 ${mapMode ? "overflow-hidden" : "overflow-y-auto"}`}
    >
      <h1 className="sr-only">Find a Tradie</h1>
      <section
        ref={measureFilters}
        aria-label="Search and filter tradies"
        className="relative z-20 mx-auto flex w-full max-w-[1380px] shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-border bg-warm-ivory p-2.5 shadow-card"
      >
        {/* Wrap before the longest trade or the suburb placeholder would be clipped. */}
        <div
          className={`grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 sm:grid-cols-[minmax(10.5rem,2fr)_3fr] ${compact ? "grow basis-[340px]" : "grow basis-[600px] xl:basis-[360px]"}`}
        >
          <div className="min-w-0">
            <label htmlFor="find-trade" className="sr-only">
              Trade category
            </label>
            <FilterSelect
              id="find-trade"
              value={unsupported ? "" : trade}
              onChange={(e) => updateFilter("trade", tradeCode(e.target.value))}
              className="font-semibold"
            >
              {unsupported && (
                <option value="" disabled>
                  Choose trade
                </option>
              )}
              {TRADE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </FilterSelect>
          </div>

          <div className="min-w-0">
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
                className={`${fieldStyle} pl-9 pr-3 font-medium placeholder:text-muted-green`}
              />
            </div>
          </div>
        </div>
        {compact && (
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="more-filters"
            onClick={() => setFiltersOpen(!filtersOpen)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border bg-surface-elevated px-2 text-[13px] font-semibold text-forest-green"
          >
            Filters{filterCount > 0 ? ` (${filterCount})` : ""}
            <StitchIcon name="chevron-down" size={14} className={filtersOpen ? "rotate-180" : ""} />
          </button>
        )}
        <div
          role="group"
          aria-label="More filters"
          id="more-filters"
          className={
            compact ? (filtersOpen ? "flex w-full flex-wrap items-center gap-2" : "hidden") : "contents"
          }
        >
          <div className="flex grow items-center gap-2 sm:grow-0">
            <div className="min-w-0 flex-1 sm:flex-none sm:w-40">
              <label htmlFor="find-sort" className="sr-only">
                Sort results
              </label>
              <FilterSelect
                id="find-sort"
                value={sortBy}
                onChange={(e) => updateFilter("sort", e.target.value)}
              >
                <option value="recommended">Recommended</option>
                <option value="rating">Highest rated</option>
                <option value="distance" disabled={!origin}>
                  Closest first
                </option>
              </FilterSelect>
            </div>

            <button type="button" className="btn btn-s min-h-11" aria-pressed={!!origin} onClick={nearMe}>
              Near me
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick filters">
            {quickFilters.map(({ key, pressed, label, icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={pressed}
                onClick={() => updateFilter(key, pressed ? undefined : "true")}
                className={`inline-flex min-h-11 items-center gap-1 rounded-xl border px-2 text-[13px] font-semibold ${
                  pressed
                    ? "border-forest-green bg-forest-green text-warm-ivory"
                    : "border-border bg-surface-elevated text-ink hover:bg-soft-sage"
                }`}
              >
                <StitchIcon name={pressed ? "check" : icon} size={14} />
                {label}
              </button>
            ))}
          </div>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-11 min-w-11 rounded-xl text-[13px] font-semibold text-forest-green underline underline-offset-4 hover:bg-soft-sage"
          >
            Clear
          </button>
        )}
        <Link
          href="/match"
          className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-forest-green px-2 text-[13px] font-semibold text-warm-ivory hover:bg-deep-forest sm:px-3"
        >
          <StitchIcon name="sparkles" size={15} className="hidden text-kite-gold sm:block" />
          Smart Match
        </Link>
        {geoNotice && (
          <span role="status" className="w-full text-sm">
            {geoNotice}
          </span>
        )}
      </section>

      {!showPanel ? (
        <button
          data-result=":heading"
          className="tm-panel-enter relative z-10 min-h-12 self-start rounded-xl bg-warm-ivory px-4 font-semibold text-forest-green shadow-card transition-colors hover:bg-soft-sage"
          onClick={() => setDrawerOpen(true)}
        >
          Show list ({resultCount})
          {missing && ready && <span role="status"> · Previous profile no longer listed</span>}
        </button>
      ) : (
        <section
          ref={measurePanel}
          aria-label={mapMode && !isDesktop ? "Nearby tradies bottom sheet" : "Matching tradies list"}
          style={
            mapMode && !isDesktop
              ? {
                  height: minimised
                    ? "auto"
                    : Math.min(available - 164, viewport.height * (mobileSheet === "full" ? 0.78 : 0.46)),
                }
              : undefined
          }
          className={`relative z-10 flex flex-col rounded-2xl ${
            !mapMode
              ? "mx-auto w-full max-w-[1380px] shrink-0"
              : isDesktop
                ? "tm-slide-in-left mb-9 min-h-0 w-[396px] overflow-hidden border border-border bg-warm-ivory shadow-float"
                : "-mx-3 -mb-3 mt-auto shrink-0 overflow-hidden rounded-b-none border-t border-border bg-warm-ivory shadow-float transition-[height] duration-300 ease-(--tk-ease)"
          }`}
        >
          <div
            className={`flex shrink-0 items-center justify-between gap-2 ${mapMode ? "border-b border-border px-3 py-2" : "px-1 pb-3"}`}
          >
            <div className="min-w-0">
              <h2
                data-result=":heading"
                tabIndex={-1}
                className="truncate font-headline text-lg font-extrabold text-forest-green"
              >
                {mapMode && !isDesktop
                  ? `${resultCount} ${resultLabel}`
                  : unsupported
                    ? "Choose a trade"
                    : `${headingTrade}${term ? ` near ${term}` : ""}`}
              </h2>
              {!status && (
                <p className="text-sm text-muted-green" role="status">
                  {mapMode && !isDesktop ? (
                    <span className="block truncate">{activeTradie?.businessName}</span>
                  ) : (
                    `${resultCount} ${resultLabel} · Pay directly with 0% platform fees`
                  )}
                  {mapFailed && " · Map unavailable"}
                </p>
              )}
              {missing && ready && (
                <p role="status" className="text-sm">
                  The previous profile is no longer in these results.
                </p>
              )}
            </div>
            {mapMode &&
              (isDesktop ? (
                <button
                  type="button"
                  aria-label="Hide tradies list to expand map"
                  onClick={() => setDrawerOpen(false)}
                  className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold text-forest-green hover:bg-soft-sage"
                >
                  Hide
                </button>
              ) : (
                <div
                  className="flex shrink-0 items-center gap-1"
                  role="group"
                  aria-label="Bottom sheet height"
                >
                  {(["min", "half", "full"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={mobileSheet === mode}
                      onClick={() => setMobileSheet(mode)}
                      className={`min-h-11 min-w-11 rounded-xl px-2 text-xs font-semibold capitalize ${
                        mobileSheet === mode
                          ? "bg-forest-green text-warm-ivory"
                          : "border border-border bg-surface-elevated text-ink"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              ))}
          </div>
          {minimised && activeTradie ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <strong>{rateLabel(activeTradie.hourlyRateCents)}</strong>
              <Link
                {...profileLink(activeTradie.slug, `pin:${activeTradie.slug}`)}
                className="btn btn-p min-h-11"
              >
                View profile
              </Link>
            </div>
          ) : (
            <div
              ref={measureList}
              data-results-scroll={mapMode || undefined}
              aria-busy={isFetching && !directory.isFetchingNextPage}
              className={
                mapMode
                  ? "grid min-h-0 content-start gap-3 overflow-y-auto overscroll-contain p-3"
                  : "grid gap-4 pb-4 md:grid-cols-2 xl:grid-cols-3"
              }
            >
              {status ||
                (filtered.length === 0 ? (
                  <div className="col-span-full rounded-2xl border border-dashed border-border bg-surface-elevated p-6 text-center">
                    <h3 className="font-title text-lg font-bold text-forest-green">
                      No tradies match those filters
                    </h3>
                    <p className="mt-1 text-sm text-muted-green">
                      Try another suburb, trade or availability.
                    </p>
                    <button type="button" onClick={resetFilters} className="btn btn-p mt-4">
                      Reset filters
                    </button>
                  </div>
                ) : (
                  filtered.map((tradie) => {
                    const selectable = mapMode && !!tradie.location;
                    const isSelected = selectable && activeTradie?.slug === tradie.slug;
                    return (
                      <article
                        key={tradie.slug}
                        ref={(el) => {
                          cardRefs.current[tradie.slug] = el;
                        }}
                        onClick={selectable ? () => handleSelectTradie(tradie.slug) : undefined}
                        className={`${selectable ? "cursor-pointer" : ""} flex min-w-0 flex-col rounded-2xl border gap-3 bg-surface-elevated p-3.5 transition-colors motion-reduce:transition-none ${
                          isSelected
                            ? "border-forest-green ring-1 ring-forest-green shadow-card"
                            : "border-border shadow-card hover:border-forest-green/50"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <TradieAvatar tradie={tradie} />
                          <div className="min-w-0 flex-1">
                            <h3 className="font-title text-[17px] font-semibold leading-tight text-forest-green [overflow-wrap:anywhere]">
                              <Link
                                {...profileLink(tradie.slug, `name:${tradie.slug}`)}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex min-h-11 items-center hover:underline"
                              >
                                {tradie.businessName}
                              </Link>
                            </h3>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-green">
                              <span>{tradie.trade}</span>
                              <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-ink">
                                {tradie.totalReviews > 0 && (
                                  <StitchIcon name="star" size={13} className="text-amber" />
                                )}
                                {tradie.ratingLabel}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[12px] leading-4 text-muted-green [overflow-wrap:anywhere]">
                              {tradie.distanceKm != null && `${tradie.distanceKm.toFixed(1)} km · `}
                              {tradie.suburb}
                            </p>
                          </div>
                        </div>

                        {(tradie.availableNow || tradie.licenceVerified) && (
                          <div className="flex flex-wrap gap-2 text-[12px] font-semibold text-forest-green">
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

                        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                          <div className="min-w-[95px] flex-1 tabular-nums">
                            <p className="text-[15px] font-semibold leading-5 text-ink">
                              {rateLabel(tradie.hourlyRateCents)}
                            </p>
                            <p className="mt-0.5 text-[12px] leading-4 text-muted-green">
                              {tradie.calloutFeeCents === null
                                ? "Call-out on request"
                                : `${money(tradie.calloutFeeCents)} call-out`}
                            </p>
                          </div>
                          {selectable && (
                            <button
                              type="button"
                              aria-pressed={isSelected}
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
                          )}
                          <Link
                            {...profileLink(tradie.slug)}
                            aria-label={`View profile for ${tradie.businessName}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl bg-forest-green px-2 text-[13px] sm:px-4 font-semibold text-warm-ivory hover:bg-deep-forest"
                          >
                            View profile
                          </Link>
                        </div>
                      </article>
                    );
                  })
                ))}
              {loadMore}
            </div>
          )}
        </section>
      )}

      {showSpotlight && (
        <div
          className={`pointer-events-none absolute bottom-12 right-20 z-10 flex justify-center ${drawerOpen ? "left-[428px]" : "left-16"}`}
        >
          <section
            ref={measureSpotlight}
            aria-label={`Selected tradie: ${activeTradie.businessName}`}
            className="pointer-events-auto flex w-full max-w-[490px] items-center gap-4 rounded-[20px] border border-border bg-surface-elevated p-4 shadow-float"
          >
            <TradieAvatar tradie={activeTradie} />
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

              <p className="line-clamp-2 text-[13px] tabular-nums text-muted-green">
                {activeTradie.suburb} · {activeTradie.ratingLabel} ·{" "}
                <strong className="text-ink">{rateLabel(activeTradie.hourlyRateCents)}</strong>
              </p>

              <div className="mt-3 flex items-center gap-2">
                <Link
                  {...profileLink(activeTradie.slug, `pin:${activeTradie.slug}`)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-warm-ivory px-4 text-[13px] font-semibold text-forest-green hover:bg-soft-sage"
                >
                  Profile
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}

      {mapMode && (
        <>
          {isDesktop && (
            <button
              type="button"
              style={{ top }}
              onClick={() => {
                setSelectedSlug("");
                setFitTrigger((n) => n + 1);
              }}
              className="absolute right-4 z-10 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-elevated px-3.5 text-sm font-semibold text-forest-green shadow-card hover:bg-soft-sage"
            >
              <StitchIcon name="navigation" size={15} />
              Fit all pins ({pins.length})
            </button>
          )}
          <div
            className="directory-map absolute inset-0 z-0 [&_.mapboxgl-ctrl-logo]:min-h-11"
            style={{ "--sheet-height": `${isDesktop ? 0 : panel.height}px` } as React.CSSProperties}
          >
            <TradieMapbox
              tradies={pins}
              selectedSlug={activeTradie?.slug}
              centerOnSelection={!!selectedSlug}
              onSelect={(slug) => handleSelectTradie(slug, true)}
              onUnavailable={() => setMapFailed(true)}
              height="100%"
              padding={mapPadding}
              fitTrigger={fitTrigger}
              controlsPosition="bottom-right"
              ariaLabel={`Map showing ${pins.length} tradies`}
            />
          </div>
        </>
      )}
    </div>
  );
}
