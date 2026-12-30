"use client";

import { useEffect, useRef, useState } from "react";
import { TradieAvatar } from "@/components/stitch/TradieAvatar";
import Link from "next/link";
import {
  useMatchDraft,
  useRestoreResult,
  resultPosition,
  type MatchReturn,
  type Preferences,
} from "@/lib/match-draft";
import { displayTradie, money, rateLabel, type PublicTradie } from "@/lib/public-tradies";
import { StitchIcon } from "@/components/stitch/StitchIcon";

export type Match = PublicTradie & { id: string; reasonCodes: string[]; timeFit?: "possible" | "unknown" };

type Props = {
  matches: Match[];
  from: MatchReturn | null;
  preferences: Preferences;
  specialty: string;
  showDistance: boolean;
  checkTime: boolean;
  trade: string;
  suburb: string;
  preferredTime: string;
  description: string;
  priority: string;
  emergency: boolean;
  onEdit: () => void;
};

function present(row: Match, specialty: string) {
  const t = displayTradie(row);
  const callout = t.calloutFeeCents === null ? "Ask for fee" : money(t.calloutFeeCents);
  const reasons: Record<string, string> = {
    TRADE: t.trade,
    SPECIALTY: specialty,
    SUBURB_NAME: "Lists this suburb",
    EMERGENCY: "Emergency call-outs",
    AVAILABLE_NOW: "Marked available now",
    CALLOUT: callout + " call-out",
    REVIEWS: t.totalReviews === 1 ? "1 review" : t.totalReviews + " reviews",
    LICENCE: "Licence verified",
  };
  return {
    ...t,
    id: row.id,
    callout,
    timeLabel: row.timeFit === "possible" ? "Possible schedule match" : "Check timing with tradie",
    distanceLabel: row.distanceKm == null ? "Distance unknown" : `≈ ${row.distanceKm.toFixed(1)} km`,
    reasons: row.reasonCodes.map((code) => reasons[code]).filter(Boolean),
  };
}
type Card = ReturnType<typeof present>;

const baseFields: [string, (t: Card) => string][] = [
  ["Trade", (t) => t.trade],
  ["Service area", (t) => t.suburb],
  ["Reviews", (t) => t.ratingLabel],
  ["Call-out fee", (t) => t.callout],
  ["Hourly rate", (t) => rateLabel(t.hourlyRateCents)],
  ["Availability", (t) => (t.availableNow ? "Marked available now" : "Check with tradie")],
  ["Emergency call-outs", (t) => (t.emergencyCallouts ? "Offered" : "Not offered")],
  ["Licence", (t) => t.licenceLabel || "Not verified"],
];

export function MatchResults({
  matches,
  from,
  preferences,
  specialty,
  showDistance,
  checkTime,
  trade,
  suburb,
  preferredTime,
  description,
  priority,
  emergency,
  onEdit,
}: Props) {
  const { choose } = useMatchDraft();
  const stillListed = (id: string, slug: string) => matches.some((row) => row.id === id && row.slug === slug);
  const retained = from?.selected.filter(({ id, slug }) => stillListed(id, slug)) ?? [];
  const missing = !!from && !stillListed(from.profileId, from.slug);
  const [ids, setIds] = useState(() => retained.map(({ id }) => id));
  const [compare, setCompare] = useState(!!from?.compare && ids.length >= 2);
  useRestoreResult(from, true, missing);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [compare]);
  const cards = matches.map((row) => present(row, specialty));
  const fields = [...baseFields];
  if (specialty)
    fields.splice(1, 0, [
      "Specialty",
      (t) => (t.tradeSpecialties?.includes(specialty) ? specialty : "Check with tradie"),
    ]);
  if (showDistance) fields.splice(1, 0, ["Approx. distance", (t) => t.distanceLabel]);
  if (checkTime) fields.splice(1, 0, ["Preferred time", (t) => t.timeLabel]);
  const selected = cards.filter((t) => ids.includes(t.id));

  function actions(t: Card) {
    const save = (target: string) =>
      choose(
        { slug: t.slug, profileId: t.id, description, preferredTime, suburb },
        {
          ...resultPosition(t.slug, target),
          source: "match",
          profileId: t.id,
          preferences,
          selected: selected.map(({ id, slug }) => ({ id, slug })),
          compare,
        },
      );
    const slug = encodeURIComponent(t.slug);
    return (
      <div className="flex flex-wrap gap-2">
        <Link
          className="btn btn-s min-h-12 flex-1"
          aria-label={`View profile for ${t.businessName}`}
          data-result={t.slug}
          onNavigate={() => save(t.slug)}
          href={`/p/${slug}?profile=${t.id}`}
        >
          View profile
        </Link>
        <Link
          className="btn btn-p min-h-12 flex-1"
          aria-label={`Request a job with ${t.businessName}`}
          data-result={`request:${t.slug}`}
          onNavigate={() => save(`request:${t.slug}`)}
          href={`/book?tradie=${slug}&profile=${t.id}`}
        >
          Request a job
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] space-y-6 px-5 py-8 [overflow-wrap:anywhere] sm:py-12">
      <button
        className="inline-flex min-h-12 items-center gap-2 font-semibold text-forest-green"
        onClick={compare ? () => setCompare(false) : onEdit}
      >
        <StitchIcon name="arrow-left" size={16} />
        {compare ? "Back to matches" : "Edit job preferences"}
      </button>
      <div className="space-y-3">
        <p className="font-semibold text-muted-green">
          {trade}
          {specialty && " · " + specialty} · {suburb} · {preferredTime}
          {emergency ? " · Emergency" : ""}
        </p>
        <h1
          tabIndex={-1}
          ref={heading}
          data-result=":heading"
          className="scroll-mt-28 font-headline text-4xl font-extrabold text-forest-green"
        >
          {compare ? "Compare tradies" : cards.length ? "Your local matches" : "No matches found"}
        </h1>
        <p role="status">
          {compare
            ? `Comparing ${ids.length} tradies`
            : cards.length
              ? `${cards.length} ${cards.length === 1 ? "match" : "matches"} · ${priority}`
              : "Try another suburb or change your preferences."}
        </p>
        {from && (missing || retained.length < from.selected.length) && (
          <p role="status" className="rounded-xl bg-soft-sage p-3">
            Some tradies are no longer available. We’ve updated your matches and selection.
          </p>
        )}
        {showDistance && !!cards.length && (
          <p className="text-sm text-muted-green">
            Distances are straight-line estimates to public service area pins.
          </p>
        )}
        {checkTime && !!cards.length && (
          <p className="text-sm text-muted-green">
            A possible match means a gap of at least one hour in a personal schedule. Travel time and other
            work may affect availability.
          </p>
        )}
        {!!cards.length && (
          <p className="max-w-3xl text-muted-green">
            We match by suburb name. Confirm your area and preferred time with the tradie. A request does not
            reserve a time.
          </p>
        )}
      </div>
      {!cards.length ? (
        <Link className="btn btn-p" href="/find">
          Browse the directory
        </Link>
      ) : compare ? (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-border bg-surface-elevated lg:block">
            <table className="w-full table-fixed text-left">
              <caption className="sr-only">Selected tradies, rates and service details</caption>
              <thead className="bg-soft-sage text-forest-green">
                <tr>
                  <th className="w-44 p-4" scope="col">
                    Details
                  </th>
                  {selected.map((t) => (
                    <th className="p-4" key={t.id} scope="col">
                      {t.businessName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fields.map(([label, get]) => (
                  <tr className="border-t border-border" key={label}>
                    <th scope="row" className="p-4">
                      {label}
                    </th>
                    {selected.map((t) => (
                      <td className="p-4" key={t.id}>
                        {get(t)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-border">
                  <th className="p-4" scope="row">
                    Next steps
                  </th>
                  {selected.map((t) => (
                    <td className="p-4" key={t.id}>
                      {actions(t)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="grid gap-4 lg:hidden">
            {selected.map((t) => (
              <section
                key={t.id}
                className="space-y-4 rounded-2xl border border-border bg-surface-elevated p-5"
              >
                <h2 className="font-headline text-xl font-bold text-forest-green">{t.businessName}</h2>
                <dl>
                  {fields.map(([label, get]) => (
                    <div key={label} className="grid grid-cols-2 gap-2 border-t border-border py-3">
                      <dt className="font-semibold">{label}</dt>
                      <dd>{get(t)}</dd>
                    </div>
                  ))}
                </dl>
                {actions(t)}
              </section>
            ))}
          </div>
        </>
      ) : (
        <section aria-labelledby="match-list" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="match-list" className="font-headline text-xl font-bold text-forest-green">
              Recommended tradies
            </h2>
            {cards.length > 1 && <p className="text-sm text-muted-green">Choose 2 or 3 to compare.</p>}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {cards.map((t) => {
              const checked = ids.includes(t.id);
              return (
                <article
                  key={t.id}
                  className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-border bg-surface-elevated p-5 shadow-card sm:p-6"
                >
                  <div className="flex items-start gap-4">
                    <TradieAvatar tradie={t} />
                    <div className="min-w-0">
                      <h3 className="font-headline text-xl font-bold text-forest-green">{t.businessName}</h3>
                      <p className="mt-1 text-sm text-muted-green">
                        {t.totalReviews ? `Rating ${t.ratingLabel}` : t.ratingLabel}
                      </p>
                    </div>
                  </div>
                  <ul aria-label="Why this match" className="flex flex-wrap gap-2">
                    {t.reasons.map((r) => (
                      <li
                        key={r}
                        className="rounded-full bg-soft-sage px-3 py-1 text-sm font-semibold text-forest-green"
                      >
                        {r}
                      </li>
                    ))}
                  </ul>
                  {(showDistance || checkTime) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-forest-green">
                      {checkTime && <span>{t.timeLabel}</span>}
                      {showDistance && <span>{t.distanceLabel}</span>}
                    </div>
                  )}
                  <dl className="mt-auto grid grid-cols-2 gap-4 border-t border-border pt-4">
                    <div>
                      <dt className="text-sm text-muted-green">Call-out fee</dt>
                      <dd className="font-semibold">{t.callout}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted-green">Hourly rate</dt>
                      <dd className="font-semibold">{rateLabel(t.hourlyRateCents)}</dd>
                    </div>
                  </dl>
                  {cards.length > 1 && (
                    <label className="flex min-h-11 items-center gap-3 font-semibold has-disabled:text-muted-green">
                      <input
                        type="checkbox"
                        className="size-5 accent-forest-green"
                        checked={checked}
                        disabled={!checked && ids.length >= 3}
                        onChange={() => setIds(checked ? ids.filter((id) => id !== t.id) : [...ids, t.id])}
                      />
                      Add to comparison<span className="sr-only">{t.businessName}</span>
                    </label>
                  )}
                  {actions(t)}
                </article>
              );
            })}
          </div>
          {cards.length > 1 && (
            <div
              id="compare-actions"
              className={
                ids.length
                  ? "sticky bottom-2 z-10 mx-auto flex max-w-lg items-center justify-between gap-2 rounded-2xl border border-border bg-warm-ivory p-3 shadow-float"
                  : "sr-only"
              }
            >
              <span role="status" className="text-sm font-semibold leading-snug text-forest-green">
                {ids.length === 3
                  ? "3 selected. Remove one to change your selection."
                  : `${ids.length} selected. Choose 2 or 3.`}
              </span>
              {ids.length > 0 && (
                <button
                  className="btn btn-p min-h-12 shrink-0"
                  disabled={ids.length < 2}
                  onClick={() => setCompare(true)}
                >
                  Compare ({ids.length})
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
