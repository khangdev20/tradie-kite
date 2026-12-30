"use client";

import { useRef, useState } from "react";
import { StitchIcon } from "@/components/stitch/StitchIcon";

type PriorityKey = "callout" | "availability" | "licence";

interface SampleTradie {
  id: string;
  label: string;
  suburbNote: string;
  callout: string;
  calloutRank: number;
  hourly: string;
  availableNow: boolean;
  availabilityLabel: string;
  licence: string;
  rating: string;
  reviewsCount: number;
}

const SAMPLE_TRADIES: readonly SampleTradie[] = [
  {
    id: "a",
    label: "Tradie A",
    suburbNote: "Lists Paddington",
    callout: "$0",
    calloutRank: 1,
    hourly: "$110/hr",
    availableNow: false,
    availabilityLabel: "Check with tradie",
    licence: "Licence verified",
    rating: "4.8",
    reviewsCount: 19,
  },
  {
    id: "b",
    label: "Tradie B",
    suburbNote: "Lists Paddington",
    callout: "$65",
    calloutRank: 2,
    hourly: "$95/hr",
    availableNow: true,
    availabilityLabel: "Marked available now",
    licence: "Licence verified",
    rating: "4.7",
    reviewsCount: 14,
  },
  {
    id: "c",
    label: "Tradie C",
    suburbNote: "Lists Paddington",
    callout: "Ask for fee",
    calloutRank: 3,
    hourly: "Ask for rate",
    availableNow: false,
    availabilityLabel: "Check with tradie",
    licence: "Licence verified",
    rating: "4.9",
    reviewsCount: 42,
  },
];

const PRIORITY_TABS: ReadonlyArray<{
  key: PriorityKey;
  title: string;
  badge: string;
  summary: string;
}> = [
  {
    key: "callout",
    title: "Lowest call-out fee",
    badge: "Sorted by call-out fee",
    summary:
      "Upfront call-out fees sit side by side, putting $0 call-outs ahead of paid fees and profiles marked Ask for fee.",
  },
  {
    key: "availability",
    title: "Available now",
    badge: "Sorted by availability",
    summary:
      "For urgent or same-day jobs, tradies who have marked themselves available now move to the top.",
  },
  {
    key: "licence",
    title: "Verified licence and reviews",
    badge: "Sorted by reviews & licence",
    summary:
      "Check verified trade licences and review counts together before deciding who receives your request.",
  },
];

function sortSamples(key: PriorityKey): SampleTradie[] {
  const list = [...SAMPLE_TRADIES];
  if (key === "callout") {
    return list.sort((a, b) => a.calloutRank - b.calloutRank);
  }
  if (key === "availability") {
    return list.sort(
      (a, b) => Number(b.availableNow) - Number(a.availableNow) || a.calloutRank - b.calloutRank,
    );
  }
  return list.sort((a, b) => b.reviewsCount - a.reviewsCount);
}

export function MatchSampleCompare() {
  const [active, setActive] = useState<PriorityKey>("callout");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeMeta = PRIORITY_TABS.find((t) => t.key === active) ?? PRIORITY_TABS[0];
  const ranked = sortSamples(active);

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = PRIORITY_TABS.length;
    let nextIndex = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    } else {
      return;
    }
    event.preventDefault();
    const next = PRIORITY_TABS[nextIndex];
    setActive(next.key);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section
      aria-labelledby="compare-preview-heading"
      className="match-width py-14 sm:py-20"
    >
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,380px)_1fr] lg:items-center lg:gap-14">
        <div data-rise="">
          <h2 id="compare-preview-heading" className="match-h2">
            See what you compare before you ask
          </h2>
          <p className="mt-4 max-w-md text-[1rem]/6 leading-relaxed text-muted-green text-pretty">
            Switch the priority below to see how Smart Match orders up to three local profiles using
            clear, public facts.
          </p>

          <div
            role="tablist"
            aria-label="Sample comparison priority"
            className="mt-7 flex flex-wrap gap-2 lg:flex-col lg:gap-0 lg:border-l lg:border-border"
          >
            {PRIORITY_TABS.map((tab, index) => {
              const selected = tab.key === active;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={`compare-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="compare-preview-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(tab.key)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  className={
                    selected
                      ? "match-tab-item min-h-12 rounded-xl bg-soft-sage px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green motion-reduce:transition-none lg:rounded-l-none lg:rounded-r-2xl lg:px-6 lg:py-4"
                      : "match-tab-item min-h-12 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-left transition-colors hover:bg-warm-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green motion-reduce:transition-none lg:rounded-l-none lg:rounded-r-2xl lg:border-0 lg:bg-transparent lg:px-6 lg:py-4 lg:hover:bg-warm-sand/60"
                  }
                >
                  <span
                    className={
                      selected
                        ? "block font-title text-[16px] font-bold text-forest-green lg:text-[18px]"
                        : "block font-title text-[16px] font-bold text-ink lg:text-[18px]"
                    }
                  >
                    {tab.title}
                  </span>
                  <span className="mt-1 hidden text-sm leading-relaxed text-muted-green lg:block">
                    {tab.summary}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted-green lg:hidden">
            {activeMeta.summary}
          </p>
        </div>

        <div
          id="compare-preview-panel"
          role="tabpanel"
          aria-labelledby={`compare-tab-${active}`}
          data-rise=""
          className="rounded-[28px] border border-border bg-warm-sand p-4 sm:p-6 lg:p-8"
        >
          <div className="overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-forest-green px-5 py-4 text-warm-ivory">
              <div>
                <p className="text-xs font-medium text-warm-ivory/80">Sample comparison</p>
                <p className="font-title text-lg font-bold">Plumbing · Paddington</p>
              </div>
              <span
                key={`badge-${active}`}
                className="tm-panel-enter inline-flex items-center rounded-full bg-kite-gold px-3 py-1 text-xs font-bold text-forest-green"
              >
                {activeMeta.badge}
              </span>
            </div>

            {/* Desktop & tablet semantic table */}
            <div key={`desktop-${active}`} className="tm-panel-enter hidden sm:block">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">
                  Sample comparison of three local plumbers in Paddington, {activeMeta.badge}
                </caption>
                <thead>
                  <tr className="border-b border-border bg-warm-ivory/70 text-xs font-semibold text-muted-green">
                    <th scope="col" className="px-5 py-3.5">
                      Profile
                    </th>
                    <th
                      scope="col"
                      className={
                        active === "callout"
                          ? "bg-soft-sage/75 px-4 py-3.5 text-forest-green"
                          : "px-4 py-3.5"
                      }
                    >
                      Call-out fee
                    </th>
                    <th
                      scope="col"
                      className={
                        active === "availability"
                          ? "bg-soft-sage/75 px-4 py-3.5 text-forest-green"
                          : "px-4 py-3.5"
                      }
                    >
                      Availability
                    </th>
                    <th
                      scope="col"
                      className={
                        active === "licence"
                          ? "bg-soft-sage/75 px-4 py-3.5 text-forest-green"
                          : "px-4 py-3.5"
                      }
                    >
                      Licence &amp; reviews
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {ranked.map((tradie, idx) => (
                    <tr
                      key={tradie.id}
                      className={idx === 0 ? "bg-soft-sage/25" : "bg-surface-elevated"}
                    >
                      <th scope="row" className="px-5 py-4 font-normal">
                        <div className="flex items-center gap-3">
                          <span
                            className={
                              idx === 0
                                ? "inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-forest-green text-xs font-bold tabular-nums text-warm-ivory"
                                : "inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-warm-sand text-xs font-bold tabular-nums text-muted-green"
                            }
                          >
                            {idx + 1}
                          </span>
                          <div>
                            <p className="font-title text-[15px] font-bold text-ink">
                              {tradie.label}
                            </p>
                            <p className="text-xs text-muted-green">
                              {tradie.suburbNote} · {tradie.hourly}
                            </p>
                          </div>
                        </div>
                      </th>
                      <td
                        className={
                          active === "callout"
                            ? "bg-soft-sage/55 px-4 py-4 font-bold tabular-nums text-forest-green"
                            : "px-4 py-4 font-semibold tabular-nums text-ink"
                        }
                      >
                        {tradie.callout}
                      </td>
                      <td
                        className={
                          active === "availability"
                            ? "bg-soft-sage/55 px-4 py-4 font-semibold text-forest-green"
                            : "px-4 py-4 text-ink"
                        }
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={
                              tradie.availableNow
                                ? "size-2 rounded-full bg-forest-green"
                                : "size-2 rounded-full bg-border-strong"
                            }
                          />
                          {tradie.availabilityLabel}
                        </span>
                      </td>
                      <td
                        className={
                          active === "licence"
                            ? "bg-soft-sage/55 px-4 py-4 text-forest-green"
                            : "px-4 py-4 text-ink"
                        }
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-forest-green">
                            <StitchIcon name="verified" size={14} />
                            {tradie.licence}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-green">
                            <StitchIcon name="star" size={12} className="text-amber" />
                            {tradie.rating} ({tradie.reviewsCount} reviews)
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked comparison list — zero horizontal scroll at 320px */}
            <ol key={`mobile-${active}`} className="tm-panel-enter divide-y divide-border sm:hidden">
              {ranked.map((tradie, idx) => (
                <li
                  key={tradie.id}
                  className={idx === 0 ? "bg-soft-sage/30 p-4" : "bg-surface-elevated p-4"}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={
                          idx === 0
                            ? "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-forest-green text-xs font-bold tabular-nums text-warm-ivory"
                            : "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-warm-sand text-xs font-bold tabular-nums text-muted-green"
                        }
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <p className="font-title text-[15px] font-bold text-ink">{tradie.label}</p>
                        <p className="text-xs text-muted-green">{tradie.suburbNote}</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-forest-green">
                      {tradie.callout}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div
                      className={
                        active === "availability"
                          ? "rounded-lg bg-soft-sage/75 p-2 text-forest-green"
                          : "rounded-lg bg-warm-ivory p-2 text-ink"
                      }
                    >
                      <dt className="text-muted-green">Availability</dt>
                      <dd className="mt-0.5 font-semibold">{tradie.availabilityLabel}</dd>
                    </div>
                    <div
                      className={
                        active === "licence"
                          ? "rounded-lg bg-soft-sage/75 p-2 text-forest-green"
                          : "rounded-lg bg-warm-ivory p-2 text-ink"
                      }
                    >
                      <dt className="text-muted-green">Licence &amp; rating</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums">
                        {tradie.rating} ({tradie.reviewsCount}) · Verified
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-muted-green">
            Sample profiles only. Live Smart Match searches public tradies in your suburb at step 4.
            Sending a request shares your preferred time — it never auto-books or charges a platform
            fee.
          </p>
        </div>
      </div>
    </section>
  );
}
