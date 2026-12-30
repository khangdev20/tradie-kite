"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { apiPost, ApiError } from "@/lib/api";
import { tradeLabels } from "@/lib/public-tradies";
import { useMatchDraft, usePreviousResults, type Preferences } from "@/lib/match-draft";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { Specialty, JobLocation, type Origin } from "./MatchPreferences";
import { MatchResults, type Match } from "./MatchResults";
import { MatchSampleCompare } from "./MatchSampleCompare";
import { WebMotion } from "@/components/stitch/WebMotion";
import "./match-intro.css";

const CATEGORIES: ReadonlyArray<{
  trade: keyof typeof tradeLabels;
  example: string;
  image: string;
  position: string;
  wide?: boolean;
}> = [
  {
    trade: "PLUMBER",
    example: "Leaking kitchen mixer tap or blocked drain",
    image: "/images/stitch/trade_plumbing.jpg",
    position: "object-[50%_20%]",
  },
  {
    trade: "ELECTRICIAN",
    example: "Switchboard upgrade or ceiling fan install",
    image: "/images/stitch/trade_electrical.jpg",
    position: "object-[50%_20%]",
  },
  {
    trade: "CARPENTER",
    example: "Timber deck boards or door hanging",
    image: "/images/stitch/trade_carpentry.jpg",
    position: "object-[50%_30%]",
  },
  {
    trade: "ROOFER",
    example: "Roof repairs or replacement gutters",
    image: "/images/match/trade_roofing.jpg",
    position: "object-[50%_28%]",
    wide: true,
  },
  {
    trade: "HVAC",
    example: "Split system clean or cooling fault",
    image: "/images/match/trade_hvac.jpg",
    position: "object-[50%_18%]",
    wide: true,
  },
];

const HOW_STEPS = [
  {
    num: "01",
    title: "Tell us about the job",
    desc: "Pick the trade, add your suburb, and let us know whether you need someone today or this week.",
  },
  {
    num: "02",
    title: "Compare suitable tradies",
    desc: "Compare up to three profiles by call-out fee, current availability and reviews.",
  },
  {
    num: "03",
    title: "Request a job",
    desc: "Share your preferred time and wait for the tradie to confirm. Agree on a price and pay them directly.",
  },
] as const;

function MatchPenMark({ children }: { children: string }) {
  return (
    <span className="match-mark tk-hero-pen">
      {children}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 236 16"
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-0 w-full fill-kite-gold"
      >
        <path d="M1 9C15 3 138 -5 226 2C244 4 232 9 225 9C170 6 75 9 22 13C11 14 0 15 1 9Z" />
      </svg>
    </span>
  );
}

const times = { today: "Today", tomorrow: "Tomorrow", week: "This week", flexible: "Flexible" };
const advanced = process.env.NEXT_PUBLIC_SMART_MATCH_ADVANCED_ENABLED !== "false";
const windows = { any: "Any time", morning: "Morning", afternoon: "Afternoon" };
const priorities = {
  closest: "Closest service area",
  availability: "Available now",
  rating: "Highest rated",
  callout: "Lowest call-out fee",
};
const steps = [
  "What needs doing?",
  "Where is the job?",
  "When do you need someone?",
  "What matters most to you?",
];

export function MatchClient() {
  const previous = usePreviousResults("match");
  const [from, setFrom] = useState(previous?.source === "match" ? previous : null);
  const saved = from?.preferences;
  const [search, setSearch] = useState<Preferences | undefined>(saved);
  const [stage, setStage] = useState<"intro" | "wizard" | "results">(saved ? "wizard" : "intro");
  const [wizardStep, setWizardStep] = useState(saved ? 4 : 1);
  const [trade, setTrade] = useState<keyof typeof tradeLabels | "">(saved?.trade ?? "");
  const [jobSummary, setJobSummary] = useState(saved?.jobSummary ?? "");
  const [hasParts, setHasParts] = useState(saved?.hasParts ?? false);
  const [emergency, setEmergency] = useState(saved?.emergency ?? false);
  const [suburb, setSuburb] = useState(saved?.suburb ?? "");
  const [urgency, setUrgency] = useState<keyof typeof times>(saved?.urgency ?? "today");
  const [priority, setPriority] = useState<keyof typeof priorities>(saved?.priority ?? "rating");
  const [specialty, setSpecialty] = useState(saved?.specialty ?? "");
  const [origin, setOrigin] = useState<Origin | null>(saved?.origin ?? null);
  const [windowChoice, setWindowChoice] = useState<keyof typeof windows>(saved?.windowChoice ?? "any");
  const [enhancedResults, setEnhancedResults] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const busy = !!search;
  const refreshing = !!from && busy;
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const { choose } = useMatchDraft();
  const canUseNow = emergency || urgency === "today";
  const checkTime = advanced && (urgency === "today" || urgency === "tomorrow");
  const preferredTime =
    times[urgency] + (checkTime && windowChoice !== "any" ? " " + windows[windowChoice].toLowerCase() : "");
  const availablePriorities = {
    ...(canUseNow ? { availability: priorities.availability } : {}),
    rating: priorities.rating,
    callout: priorities.callout,
    ...(origin ? { closest: priorities.closest } : {}),
  };
  const effectivePriority = priority in availablePriorities ? priority : "rating";
  const preferences: Preferences | undefined = trade
    ? {
        trade,
        jobSummary,
        hasParts,
        emergency,
        suburb,
        urgency,
        priority: effectivePriority,
        specialty,
        origin,
        windowChoice,
      }
    : undefined;
  const description = [
    jobSummary.trim(),
    emergency && "Emergency call-out requested.",
    hasParts && "Parts on site.",
  ]
    .filter(Boolean)
    .join("\n");
  const tooLong = description.length > 1500;

  useEffect(() => {
    heading.current?.focus();
  }, [stage, wizardStep, refreshing]);

  function back() {
    setError("");
    choose(null);
    if (wizardStep > 1) setWizardStep(wizardStep - 1);
    else {
      setStage("intro");
      requestAnimationFrame(() => startButton.current?.focus());
    }
  }

  function next(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (wizardStep === 1 && (!jobSummary.trim() || tooLong)) {
      setError(tooLong ? "Shorten the description to fit the job details." : "Describe the work you need.");
      event.currentTarget.querySelector("textarea")?.focus();
      return;
    }
    if (wizardStep < 4) {
      setWizardStep(wizardStep + 1);
      return;
    }
    choose(null);
    if (!trade) return;
    setFrom(null);
    setSearch(preferences);
  }

  // A return from a profile runs the public search again. Never replay a job request.
  useEffect(() => {
    if (!search) return;
    let current = true;
    const timed = advanced && (search.urgency === "today" || search.urgency === "tomorrow");
    apiPost<{ items: Match[]; advanced?: boolean }>("/public/tradies/match", {
      trade: search.trade,
      suburb: search.suburb.trim(),
      emergency: search.emergency,
      urgency: search.urgency,
      priority: search.priority,
      specialty: search.specialty || undefined,
      origin: search.origin ?? undefined,
      window: timed ? search.windowChoice : undefined,
    })
      .then((result) => {
        if (!current) return;
        setEnhancedResults(advanced && result.advanced === true);
        setMatches(result.items);
        setStage("results");
        setSearch(undefined);
      })
      .catch((failure) => {
        if (!current) return;
        setSearch(undefined);
        const status = failure instanceof ApiError ? failure.status : 0;
        if (status === 422) setWizardStep(2);
        setError(
          status === 429
            ? "Too many searches. Please try again in a minute."
            : status === 422
              ? "Check the suburb name and try again."
              : "We couldn’t load matches. Try again or browse the directory.",
        );
      });
    return () => {
      current = false;
    };
  }, [search]);

  if (refreshing)
    return (
      <div className="mx-auto max-w-[740px] px-5 py-12 sm:py-16">
        <div
          role="status"
          className="tm-panel-enter rounded-[24px] border border-border bg-surface-elevated p-6 shadow-card sm:p-8"
        >
          <div className="flex items-center gap-3 font-semibold text-forest-green">
            <span className="tm-spinner" aria-hidden="true" />
            <span>Checking your matches…</span>
          </div>
          <div aria-hidden="true" className="mt-6 space-y-3">
            <div className="tm-skeleton h-14 w-full" />
            <div className="tm-skeleton h-14 w-full" />
          </div>
        </div>
      </div>
    );

  if (stage === "results" && preferences)
    return (
      <MatchResults
        matches={matches}
        from={from}
        preferences={preferences}
        trade={tradeLabels[preferences.trade]}
        suburb={suburb.trim()}
        description={description}
        preferredTime={preferredTime}
        specialty={enhancedResults ? specialty : ""}
        showDistance={enhancedResults && !!origin}
        checkTime={enhancedResults && checkTime}
        priority={
          priorities[!enhancedResults && effectivePriority === "closest" ? "rating" : effectivePriority]
        }
        emergency={emergency}
        onEdit={() => {
          choose(null);
          setFrom(null);
          setWizardStep(1);
          setStage("wizard");
        }}
      />
    );

  return (
    <div
      className={
        stage === "intro"
          ? "tk-match-intro bg-warm-ivory"
          : "min-h-[calc(100vh-80px)] bg-warm-ivory"
      }
    >
      {/* STAGE 1: INTRO */}
      {stage === "intro" && (
        <WebMotion pageKey="match">
          <section className="match-hero">
            <div className="match-width grid items-center gap-10 pb-12 pt-8 sm:pb-16 sm:pt-12 lg:grid-cols-12 lg:gap-12 lg:pb-18 lg:pt-14">
              <div className="lg:col-span-6">
                <p className="text-sm font-semibold text-forest-green sm:text-[1rem]/6">
                  Smart Match for homeowners
                </p>
                <h1 className="match-h1 mt-4 sm:mt-5">
                  Find the right{" "}
                  <span className="block">
                    local <MatchPenMark>tradie.</MatchPenMark>
                  </span>
                </h1>
                <p className="mt-5 max-w-md text-lg leading-relaxed text-ink text-pretty sm:text-[19px]">
                  Compare rates, licences and availability from tradies who work in your suburb. You
                  choose who to contact.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setWizardStep(1);
                    setStage("wizard");
                  }}
                  className="mt-7 max-w-xl"
                >
                  <label
                    htmlFor="intro-job"
                    className="block text-sm font-semibold text-forest-green"
                  >
                    What needs doing?
                  </label>
                  <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
                    <input
                      id="intro-job"
                      maxLength={1500}
                      type="text"
                      value={jobSummary}
                      onChange={(e) => setJobSummary(e.target.value)}
                      placeholder="e.g. Leaking kitchen tap"
                      className="input min-h-12 min-w-0 flex-1 bg-surface-elevated"
                    />
                    <button
                      ref={startButton}
                      type="submit"
                      aria-describedby="match-steps"
                      className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-forest-green px-6 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green motion-reduce:transition-none"
                    >
                      Start Smart Match
                      <StitchIcon name="arrow-right" size={18} />
                    </button>
                  </div>
                  <p id="match-steps" className="mt-3 text-sm text-muted-green">
                    Four steps · No account needed. Pay your tradie directly with 0% platform fees.
                  </p>
                </form>

                <div className="mt-3">
                  <Link
                    href="/find"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest-green underline decoration-forest-green/50 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green"
                  >
                    Browse local tradies
                    <StitchIcon name="arrow-right" size={16} />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <figure className="match-hero-art">
                  <div className="match-hero-photo tk-hero-photo relative w-full overflow-hidden rounded-3xl bg-soft-sage shadow-card">
                    <Image
                      src="/images/stitch/day_in_life_story.jpg"
                      alt="Australian plumber beside his work ute on a suburban street"
                      fill
                      sizes="(min-width: 1280px) 440px, (min-width: 1024px) 34vw, 92vw"
                      priority
                      className="object-cover object-[56%_22%]"
                    />
                  </div>

                  <div
                    aria-hidden="true"
                    className="match-hero-sheet tk-hero-sheet relative z-10 rounded-2xl border border-forest-green/15 bg-surface-elevated p-5 shadow-elevated sm:rounded-3xl"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-border pb-3.5">
                      <div>
                        <p className="text-xs font-medium text-muted-green">Sample match</p>
                        <p className="mt-0.5 font-title text-[1rem]/6 font-bold text-forest-green">
                          Plumbing · Paddington
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-soft-sage px-2.5 py-1 text-xs font-semibold tabular-nums text-forest-green">
                        <StitchIcon name="star" size={12} className="text-amber" />
                        4.8
                      </span>
                    </div>
                    <dl className="mt-3.5 space-y-2.5 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-green">Call-out fee</dt>
                        <dd className="font-bold tabular-nums text-forest-green">$0</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-green">Licence</dt>
                        <dd className="inline-flex items-center gap-1.5 font-semibold text-forest-green">
                          <StitchIcon name="verified" size={14} />
                          Verified
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-green">Availability</dt>
                        <dd className="inline-flex items-center gap-1.5 font-medium text-ink">
                          <span className="size-2 rounded-full bg-forest-green" />
                          Marked available now
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
                        <dt className="text-muted-green">Payment</dt>
                        <dd className="font-semibold text-ink">Direct · 0% fee</dd>
                      </div>
                    </dl>
                  </div>

                  <figcaption className="match-hero-caption text-xs text-muted-green">
                    <strong className="font-semibold text-forest-green">Sample match</strong> · Live
                    results load at step 4
                  </figcaption>
                </figure>
              </div>
            </div>
          </section>

          {/* How Smart Matching works — calm borderless editorial rhythm matching homepage */}
          <section
            aria-labelledby="how-match-heading"
            className="bg-soft-sage py-12 sm:py-16 lg:py-20"
          >
            <div className="match-width">
              <h2 id="how-match-heading" data-rise="" className="match-h2">
                How Smart Matching works
              </h2>
              <ol data-stagger="" className="mt-8 grid gap-6 lg:mt-12 lg:grid-cols-3 lg:gap-10">
                {HOW_STEPS.map((step) => (
                  <li
                    key={step.num}
                    data-rise=""
                    className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2 border-t border-forest-green/25 pt-4 lg:block lg:pt-6"
                  >
                    <span
                      aria-hidden="true"
                      className="text-sm font-semibold tabular-nums text-forest-green"
                    >
                      {step.num}
                    </span>
                    <h3 className="mt-0 font-title text-xl font-bold tracking-tight text-forest-green lg:mt-3">
                      {step.title}
                    </h3>
                    <p className="col-start-2 max-w-prose text-[15px] leading-relaxed text-ink text-pretty lg:mt-3">
                      {step.desc}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Full-scale interactive comparison showcase */}
          <MatchSampleCompare />

          {/* Popular Service Categories — 5 real Australian trade photographs */}
          <section
            aria-labelledby="popular-cats-heading"
            className="border-t border-border bg-warm-ivory py-12 sm:py-16 lg:py-20"
          >
            <div className="match-width">
              <div data-rise="" className="max-w-2xl">
                <h2 id="popular-cats-heading" className="match-h2">
                  Popular service categories
                </h2>
                <p className="mt-3 text-[1rem]/6 text-muted-green">
                  Choose a trade to start Smart Match with it selected.
                </p>
              </div>
              <div data-stagger="" className="mt-8 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-6 lg:gap-y-8">
                {CATEGORIES.map((cat) => (
                  <button
                    key={tradeLabels[cat.trade]}
                    type="button"
                    data-rise="parts"
                    onClick={() => {
                      setTrade(cat.trade);
                      setSpecialty("");
                      setWizardStep(1);
                      setStage("wizard");
                    }}
                    className={`group flex min-h-24 items-center gap-4 rounded-2xl text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-green motion-reduce:transition-none sm:block ${
                      cat.wide ? "lg:col-span-3" : "lg:col-span-2"
                    }`}
                  >
                    <span
                      data-lift=""
                      className={`relative block size-24 shrink-0 overflow-hidden rounded-2xl bg-soft-sage sm:h-auto sm:w-full ${
                        cat.wide ? "sm:aspect-[16/10]" : "sm:aspect-[4/3]"
                      }`}
                    >
                      <Image
                        src={cat.image}
                        alt=""
                        fill
                        sizes={
                          cat.wide
                            ? "(min-width: 1280px) 610px, (min-width: 1024px) 46vw, (min-width: 640px) 46vw, 96px"
                            : "(min-width: 1280px) 400px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 96px"
                        }
                        className={`object-cover ${cat.position} transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100`}
                      />
                    </span>
                    <span data-lift="" className="block sm:mt-4">
                      <span className="inline-flex items-center gap-2 font-title text-xl font-bold tracking-tight text-forest-green group-hover:underline">
                        {tradeLabels[cat.trade]}
                        <StitchIcon name="arrow-right" size={18} />
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted-green text-pretty">
                        {cat.example}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </WebMotion>
      )}

      {stage === "wizard" && (
        <div className="tm-panel-enter mx-auto max-w-[740px] px-5 py-8 sm:py-12">
          <div className="mb-6 flex items-center justify-between gap-3 font-semibold text-forest-green">
            <button
              type="button"
              className="inline-flex min-h-12 items-center gap-2"
              disabled={busy}
              onClick={back}
            >
              <StitchIcon name="arrow-left" size={16} /> Back
            </button>
            <span role="status">Step {wizardStep} of 4</span>
          </div>
          <div className="mb-7 h-2 overflow-hidden rounded-full bg-border">
            <div
              className="h-full bg-forest-green transition-[width] duration-300 ease-(--tk-ease)"
              style={{ width: wizardStep * 25 + "%" }}
            />
          </div>
          <form
            onSubmit={next}
            aria-busy={busy}
            className="grid gap-6 rounded-[24px] border border-border bg-surface-elevated p-5 shadow-card sm:p-8"
          >
            <h1
              ref={heading}
              tabIndex={-1}
              className="scroll-mt-28 font-headline text-3xl font-extrabold text-forest-green"
            >
              {steps[wizardStep - 1]}
            </h1>
            <div key={wizardStep} className="tm-panel-enter grid gap-6">
            {wizardStep === 1 && (
              <>
                <label className="grid gap-2 font-semibold">
                  Trade
                  <select
                    id="wizard-trade"
                    className="input h-12"
                    required
                    value={trade}
                    onChange={(e) => {
                      setTrade(e.target.value as typeof trade);
                      setSpecialty("");
                    }}
                  >
                    <option value="">Choose a trade</option>
                    {Object.entries(tradeLabels).map(([key, name]) => (
                      <option key={key} value={key}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 font-semibold">
                  Describe the job
                  <textarea
                    id="wizard-job"
                    className="min-h-32 rounded-xl border border-border p-3 font-normal"
                    required
                    value={jobSummary}
                    placeholder="For example, the kitchen tap is dripping"
                    onChange={(e) => {
                      setJobSummary(e.target.value);
                      setError("");
                    }}
                    aria-invalid={tooLong || Boolean(error)}
                    aria-describedby="description-help match-error"
                  />
                </label>
                <p id="description-help" className="text-sm text-muted-green">
                  {description.length}/1500 characters including selected details. Leave out contact details
                  for now.
                </p>
                {advanced && trade && (
                  <Specialty trade={trade} text={jobSummary} value={specialty} select={setSpecialty} />
                )}
                <div>
                  <label className="flex min-h-12 items-center gap-3">
                    <input
                      className="size-5 accent-forest-green"
                      type="checkbox"
                      checked={hasParts}
                      onChange={(e) => {
                        setHasParts(e.target.checked);
                        setError("");
                      }}
                    />
                    I already have the parts
                  </label>
                  <label className="flex min-h-12 items-center gap-3">
                    <input
                      className="size-5 accent-forest-green"
                      type="checkbox"
                      checked={emergency}
                      onChange={(e) => {
                        setEmergency(e.target.checked);
                        setError("");
                      }}
                    />
                    I need an emergency call-out
                  </label>
                  {emergency && (
                    <p className="text-sm text-muted-green">
                      Only tradies offering emergency call-outs will appear. An immediate response is not
                      guaranteed.
                    </p>
                  )}
                </div>
              </>
            )}
            {wizardStep === 2 && (
              <>
                <label className="grid gap-2 font-semibold">
                  Job suburb
                  <input
                    id="wizard-suburb"
                    className="input"
                    autoComplete="address-level2"
                    required
                    maxLength={80}
                    value={suburb}
                    pattern=".*[a-zA-Z].*"
                    title="Enter a suburb name, with optional state and postcode"
                    placeholder="e.g. Bardon QLD 4065"
                    onChange={(e) => {
                      setSuburb(e.target.value);
                      setOrigin(null);
                      setError("");
                    }}
                    aria-invalid={Boolean(error)}
                    aria-describedby="area-help match-error"
                  />
                </label>
                {advanced && <JobLocation key={suburb} origin={origin} select={setOrigin} />}
                <p id="area-help" className="text-muted-green">
                  Enter a suburb name. State and postcode are optional. We check the areas each tradie lists.
                </p>
              </>
            )}
            {wizardStep === 3 && (
              <>
                <Choices label="Preferred time" options={times} value={urgency} select={setUrgency} />
                {checkTime && (
                  <div className="grid gap-3">
                    <h2 className="font-semibold">Preferred part of the day</h2>
                    <Choices
                      label="Time window"
                      options={windows}
                      value={windowChoice}
                      select={setWindowChoice}
                    />
                    <p className="text-sm text-muted-green">
                      We check the personal schedules of up to eight shortlisted tradies who opt in, using
                      their local time.
                    </p>
                  </div>
                )}
                <p className="text-muted-green">
                  This is a preference. Your tradie will need to confirm the time with you.
                </p>
              </>
            )}
            {wizardStep === 4 && (
              <>
                <Choices
                  label="Matching priority"
                  options={availablePriorities}
                  value={effectivePriority}
                  select={setPriority}
                  disabled={busy}
                />
                <div className="space-y-2 rounded-2xl bg-soft-sage p-4 text-forest-green [overflow-wrap:anywhere]">
                  <p className="font-semibold">
                    {trade && tradeLabels[trade]}
                    {specialty && " · " + specialty} · {suburb} · {preferredTime}
                  </p>
                  <p className="whitespace-pre-wrap">{description}</p>
                </div>
                {canUseNow && (
                  <p className="text-sm text-muted-green">
                    {emergency
                      ? "For emergency work, tradies marked available now come first."
                      : "We consider current availability and possible schedule matches for today."}
                  </p>
                )}
              </>
            )}
            </div>
            <div role="alert" id="match-error" className="empty:hidden">
              {error}
            </div>
            <button className="btn btn-p min-h-12" disabled={busy} type="submit">
              {busy && <span className="tm-spinner" aria-hidden="true" />}
              {busy ? "Finding matches…" : wizardStep === 4 ? "Show matches" : "Continue"}
            </button>
            {error && (
              <Link href="/find" className="btn btn-s">
                Browse all tradies
              </Link>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

function Choices<T extends string>({
  label,
  options,
  value,
  select,
  disabled,
}: {
  label: string;
  options: Partial<Record<T, string>>;
  value: T;
  select: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(options) as T[]).map((key) => (
          <label
            key={key}
            className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border p-4 font-semibold text-forest-green ${key === value ? "border-forest-green bg-soft-sage" : "border-border bg-warm-ivory"}`}
          >
            <input
              type="radio"
              className="size-5 accent-forest-green"
              name={label}
              checked={key === value}
              onChange={() => select(key)}
            />
            {options[key]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
