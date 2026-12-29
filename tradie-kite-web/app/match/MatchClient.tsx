"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiPost, ApiError } from "@/lib/api";
import { tradeLabels } from "@/lib/public-tradies";
import { useMatchDraft } from "@/lib/match-draft";
import { StitchIcon } from "@/components/stitch/StitchIcon";
import { Specialty, JobLocation, type Origin } from "./MatchPreferences";
import { MatchResults, type Match } from "./MatchResults";

const CATEGORIES = [
  { trade: "PLUMBER", example: "Leaking kitchen mixer tap or blocked drain" },
  { trade: "ELECTRICIAN", example: "Switchboard upgrade or ceiling fan install" },
  { trade: "CARPENTER", example: "Timber deck boards or door hanging" },
  { trade: "ROOFER", example: "Roof repairs or replacement gutters" },
  { trade: "HVAC", example: "Split system clean or cooling fault" },
] as const;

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
  const [stage, setStage] = useState<"intro" | "wizard" | "results">("intro");
  const [wizardStep, setWizardStep] = useState(1);
  const [trade, setTrade] = useState<keyof typeof tradeLabels | "">("");
  const [jobSummary, setJobSummary] = useState("");
  const [hasParts, setHasParts] = useState(false);
  const [emergency, setEmergency] = useState(false);
  const [suburb, setSuburb] = useState("");
  const [urgency, setUrgency] = useState<keyof typeof times>("today");
  const [priority, setPriority] = useState<keyof typeof priorities>("rating");
  const [specialty, setSpecialty] = useState("");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [windowChoice, setWindowChoice] = useState<keyof typeof windows>("any");
  const [enhancedResults, setEnhancedResults] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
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
  }, [stage, wizardStep]);

  function back() {
    setError("");
    choose(null);
    if (wizardStep > 1) setWizardStep(wizardStep - 1);
    else setStage("intro");
  }

  async function next(event: React.FormEvent<HTMLFormElement>) {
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
    setBusy(true);
    try {
      const result = await apiPost<{ items: Match[]; advanced?: boolean }>("/public/tradies/match", {
        trade,
        suburb: suburb.trim(),
        emergency,
        urgency,
        priority: effectivePriority,
        specialty: specialty || undefined,
        origin: origin ?? undefined,
        window: checkTime ? windowChoice : undefined,
      });
      setEnhancedResults(advanced && result.advanced === true);
      setMatches(result.items);
      setStage("results");
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : 0;
      if (status === 422) setWizardStep(2);
      setError(
        status === 429
          ? "Too many searches. Please try again in a minute."
          : status === 422
            ? "Check the suburb name and try again."
            : "We couldn’t load matches. Try again or browse the directory.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (stage === "results" && trade)
    return (
      <MatchResults
        matches={matches}
        trade={tradeLabels[trade]}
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
          setWizardStep(1);
          setStage("wizard");
        }}
      />
    );

  return (
    <div className="min-h-[calc(100vh-80px)] bg-warm-ivory">
      {/* STAGE 1: INTRO */}
      {stage === "intro" && (
        <div className="mx-auto max-w-[1160px] px-5 py-12 sm:px-6 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="flex flex-col gap-5 lg:col-span-7">
              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-soft-sage px-3.5 py-1.5 text-[13px] font-semibold text-forest-green">
                <StitchIcon name="sparkles" size={15} />
                <span>Smart Matching · Free for Australian homeowners</span>
              </span>
              <h1 className="font-display text-[38px] font-extrabold leading-[1.1] tracking-[-0.03em] text-forest-green text-balance sm:text-[52px]">
                Tell us what needs fixing. We&apos;ll match the right local tradie.
              </h1>
              <p className="max-w-xl text-[18px] leading-[1.6] text-ink">
                Answer four quick questions to find tradies who list your suburb. Compare their rates and
                reviews, then send a request to one you choose.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setWizardStep(1);
                  setStage("wizard");
                }}
                className="mt-2 rounded-[20px] border border-border bg-surface-elevated p-4 shadow-elevated sm:p-5"
              >
                <label htmlFor="intro-job" className="mb-2 block text-[13px] font-semibold text-ink">
                  What needs doing?
                </label>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    id="intro-job"
                    maxLength={1500}
                    type="text"
                    value={jobSummary}
                    onChange={(e) => setJobSummary(e.target.value)}
                    placeholder="e.g. Kitchen sink mixer tap is dripping"
                    className="input min-w-0 flex-1"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-forest-green px-6 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest"
                  >
                    <span>Find my matches</span>
                    <StitchIcon name="arrow-right" size={18} />
                  </button>
                </div>
                <p className="mt-2.5 text-[12px] text-muted-green">
                  Takes under 60 seconds · No account needed · You pay your tradie directly (0% TradieKite
                  cut)
                </p>
              </form>
            </div>

            {/* Right: Browse vs Smart Match */}
            <div className="grid grid-cols-1 gap-4 lg:col-span-5">
              <div className="rounded-[20px] bg-forest-green p-6 text-warm-ivory shadow-elevated">
                <div className="mb-3 inline-flex rounded-full bg-kite-gold px-3 py-1 text-[12px] font-semibold text-forest-green">
                  Recommended for quick jobs
                </div>
                <h2 className="font-title text-[22px] font-bold">Find me a tradie</h2>
                <p className="mt-2 text-[15px] text-warm-ivory/85">
                  Describe the issue once, see up to 4 local matches, and compare rates side by side.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setWizardStep(1);
                    setStage("wizard");
                  }}
                  className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-kite-gold px-5 text-[15px] font-semibold text-forest-green hover:bg-amber"
                >
                  <span>Start Smart Match</span>
                  <StitchIcon name="arrow-right" size={18} />
                </button>
              </div>

              <div className="rounded-[20px] border border-border bg-warm-sand p-6">
                <h2 className="font-title text-[20px] font-bold text-forest-green">
                  Browse tradies yourself
                </h2>
                <p className="mt-1.5 text-[15px] text-ink">
                  Prefer to filter the local map and check profiles at your own pace?
                </p>
                <Link
                  href="/find"
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-surface-elevated px-4 text-[14px] font-semibold text-forest-green hover:bg-soft-sage"
                >
                  <span>Open Find a Tradie map</span>
                  <StitchIcon name="arrow-right" size={16} />
                </Link>
              </div>
            </div>
          </div>

          {/* How Smart Matching works */}
          <section aria-labelledby="how-match-heading" className="mt-16 border-t border-border pt-14">
            <h2
              id="how-match-heading"
              className="font-headline text-[28px] font-bold text-forest-green sm:text-[34px]"
            >
              How Smart Matching works
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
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
              ].map((step) => (
                <div key={step.num} className="rounded-[20px] border border-border bg-surface-elevated p-6">
                  <span className="text-[13px] font-bold tabular-nums text-forest-green">{step.num}</span>
                  <h3 className="mt-2 font-title text-[20px] font-bold text-ink">{step.title}</h3>
                  <p className="mt-2 text-[15px] text-muted-green">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Popular Service Categories */}
          <section aria-labelledby="popular-cats-heading" className="mt-14">
            <h2 id="popular-cats-heading" className="font-headline text-[26px] font-bold text-forest-green">
              Popular service categories
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {CATEGORIES.map((cat) => (
                <button
                  key={tradeLabels[cat.trade]}
                  type="button"
                  onClick={() => {
                    setTrade(cat.trade);
                    setSpecialty("");
                    setWizardStep(1);
                    setStage("wizard");
                  }}
                  className="flex min-h-[100px] flex-col justify-between rounded-2xl border border-border bg-surface-elevated p-4 text-left transition-colors hover:border-forest-green hover:bg-soft-sage"
                >
                  <span className="font-title text-[17px] font-bold text-forest-green">
                    {tradeLabels[cat.trade]}
                  </span>
                  <span className="text-[13px] text-muted-green">{cat.example}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {stage === "wizard" && (
        <div className="mx-auto max-w-[740px] px-5 py-8 sm:py-12">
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
            <div className="h-full bg-forest-green" style={{ width: wizardStep * 25 + "%" }} />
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
            {wizardStep === 1 && (
              <>
                <label className="grid gap-2 font-semibold">
                  Trade
                  <select
                    id="wizard-trade"
                    className="input"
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
            <div role="alert" id="match-error" className="empty:hidden">
              {error}
            </div>
            <button className="btn btn-p min-h-12" disabled={busy} type="submit">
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
