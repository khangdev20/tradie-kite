"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { findDemoTradie, formatAud } from "@/lib/stitch-mock-data";
import { JobRequest } from "./JobRequest";
import { StitchIcon } from "@/components/stitch/StitchIcon";

type Step = "availability" | "review" | "confirmed";

export function BookScreen() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("tradie");
  if (!slug) {
    return (
      <section className="mx-auto max-w-xl space-y-5 px-5 py-12">
        <h1 className="font-headline text-3xl font-bold">Choose a tradie for your job</h1>
        <Link className="btn btn-p" href="/find">Find a tradie</Link>
      </section>
    );
  }
  if (searchParams.get("preview") === "sample") return <SampleBooking key={slug} />;
  return <JobRequest key={slug} slug={slug} expectedProfile={searchParams.get("profile")} />;
}

function SampleBooking() {
  const searchParams = useSearchParams();
  const tradie = findDemoTradie(searchParams.get("tradie"));
  const initialSlot = searchParams.get("slot");
  const initialService = searchParams.get("service") || "";
  const isQuoteMode = searchParams.get("mode") === "quote";

  const [step, setStep] = useState<Step>("availability");
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(
    initialSlot || `${tradie.slots[0]?.day ?? "Today"} ${tradie.slots[0]?.times[0] ?? "1:30 pm"}`,
  );
  const [jobNotes, setJobNotes] = useState(
    initialService || "Kitchen mixer tap is leaking at the base and needs replacing.",
  );
  const [suburb, setSuburb] = useState(`${tradie.suburb} ${tradie.state}`);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [agreed, setAgreed] = useState(false);

  const activeDay = tradie.slots[selectedDayIdx] ?? tradie.slots[0];

  if (searchParams.get("tradie") && searchParams.get("tradie") !== tradie.slug) {
    return <section className="mx-auto max-w-xl p-8"><h1>Booking unavailable</h1><Link className="btn btn-s" href="/find">Back to Find a Tradie</Link></section>;
  }

  return (
    <div className="mx-auto max-w-[1040px] px-5 py-10 sm:px-6 lg:py-14">
      <p className="mb-4 font-bold">Sample booking · No request will be sent</p>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          href={`/p/${tradie.slug}?preview=sample`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-[14px] font-semibold text-forest-green hover:bg-soft-sage"
        >
          <StitchIcon name="arrow-left" size={16} />
          <span>Back to {tradie.businessName}</span>
        </Link>

        <ol className="flex items-center gap-2 text-[13px] font-semibold" aria-label="Booking progress">
          <li className={step === "availability" ? "text-forest-green" : "text-muted-green"}>
            1. Availability
          </li>
          <li aria-hidden="true" className="text-muted-green">·</li>
          <li className={step === "review" ? "text-forest-green" : "text-muted-green"}>
            2. Review &amp; estimate
          </li>
          <li aria-hidden="true" className="text-muted-green">·</li>
          <li className={step === "confirmed" ? "text-forest-green" : "text-muted-green"}>
            3. Confirmed
          </li>
        </ol>
      </div>

      {step === "confirmed" ? (
        <section
          aria-live="polite"
          className="mx-auto max-w-2xl rounded-[24px] border border-border bg-surface-elevated p-8 shadow-elevated"
        >
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-soft-sage text-forest-green">
            <StitchIcon name="check-circle" size={30} />
          </div>
          <h1 className="mt-5 font-headline text-[32px] font-extrabold text-forest-green">
            {isQuoteMode ? "Quote request sent" : "Booking request sent"}
          </h1>
          <p className="mt-2 text-[16px] text-ink">
            {tradie.ownerName} ({tradie.businessName}) has your details for{" "}
            <strong className="font-semibold text-forest-green">{selectedSlot}</strong> in{" "}
            <strong className="font-semibold text-ink">{suburb}</strong>. Typical reply time is{" "}
            {tradie.responseTime}.
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-4 rounded-2xl bg-warm-sand p-5 sm:grid-cols-2">
            <div>
              <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">Reference</dt>
              <dd className="mt-1 font-display text-[18px] font-bold tabular-nums text-forest-green">#TK-4821</dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold uppercase tracking-wider text-muted-green">Payment</dt>
              <dd className="mt-1 text-[14px] font-semibold text-ink">Pay {tradie.ownerName} directly (0% cut)</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/track/demo-tk-4821" className="btn btn-p min-h-[52px]">
              <StitchIcon name="car" size={18} />
              <span>Preview live arrival tracking</span>
            </Link>
            <Link href="/find" className="btn btn-s min-h-[52px]">
              Back to directory
            </Link>
          </div>
          <p className="mt-4 text-[12px] text-muted-green">
            Prototype booking preview — no live SMS or dispatch was sent.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Main Step Card */}
          <div className="rounded-[24px] border border-border bg-surface-elevated p-6 shadow-card sm:p-8 lg:col-span-8">
            {step === "availability" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setStep("review");
                }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h1 className="font-headline text-[30px] font-extrabold leading-[1.15] text-forest-green sm:text-[36px]">
                    {isQuoteMode ? "Request a quote & preferred time" : "Choose an appointment"}
                  </h1>
                  <p className="mt-1 text-[15px] text-muted-green">
                    Pick a slot that suits you. {tradie.ownerName} confirms the job and sends a live arrival link before driving.
                  </p>
                </div>

                {/* Day Selector */}
                <div>
                  <p className="fl">Select day</p>
                  <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Appointment day">
                    {tradie.slots.map((slotGroup, idx) => (
                      <button
                        key={slotGroup.day}
                        type="button"
                        role="radio"
                        aria-checked={selectedDayIdx === idx}
                        onClick={() => {
                          setSelectedDayIdx(idx);
                          setSelectedSlot(`${slotGroup.day} ${slotGroup.times[0]}`);
                        }}
                        className={`min-h-[64px] rounded-2xl border px-3 py-3 text-left transition-colors ${
                          selectedDayIdx === idx
                            ? "border-forest-green bg-soft-sage ring-1 ring-forest-green"
                            : "border-border bg-warm-ivory hover:bg-warm-sand"
                        }`}
                      >
                        <p className="font-title text-[15px] font-bold text-forest-green">{slotGroup.day}</p>
                        <p className="text-[13px] tabular-nums text-muted-green">{slotGroup.date}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Time Slots */}
                <div>
                  <p className="fl">Available arrival windows</p>
                  <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Appointment time">
                    {activeDay.times.map((time) => {
                      const label = `${activeDay.day} ${time}`;
                      const active = selectedSlot === label;
                      return (
                        <button
                          key={time}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSelectedSlot(label)}
                          className={`min-h-[48px] rounded-xl border px-4 text-[14px] font-semibold tabular-nums transition-colors ${
                            active
                              ? "border-forest-green bg-forest-green text-warm-ivory"
                              : "border-border bg-warm-ivory text-forest-green hover:bg-soft-sage"
                          }`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Job details */}
                <div>
                  <label htmlFor="book-notes" className="fl">
                    What needs doing?
                  </label>
                  <textarea
                    id="book-notes"
                    rows={3}
                    required
                    value={jobNotes}
                    onChange={(e) => setJobNotes(e.target.value)}
                    placeholder="e.g. Kitchen sink is blocked or mixer tap dripping"
                    className="w-full rounded-xl border border-border bg-warm-ivory p-3.5 text-[15px] text-ink focus:border-forest-green focus:outline-none focus:ring-2 focus:ring-soft-sage"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="book-name" className="fl">
                      Your name
                    </label>
                    <input
                      id="book-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Sarah Mitchell"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="book-phone" className="fl">
                      Australian mobile
                    </label>
                    <input
                      id="book-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0412 348 910"
                      className="input tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="book-suburb" className="fl">
                    Street address or suburb
                  </label>
                  <input
                    id="book-suburb"
                    type="text"
                    required
                    value={suburb}
                    onChange={(e) => setSuburb(e.target.value)}
                    placeholder="e.g. 12 Queen St, Brisbane QLD 4000"
                    className="input"
                  />
                </div>

                <div className="flex justify-end border-t border-border pt-5">
                  <button type="submit" className="btn btn-p min-h-[52px] w-full sm:w-auto px-8">
                    <span>Review booking &amp; estimate</span>
                    <StitchIcon name="arrow-right" size={18} />
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (agreed) setStep("confirmed");
                }}
                className="flex flex-col gap-6"
              >
                <div>
                  <h1 className="font-headline text-[30px] font-extrabold text-forest-green sm:text-[36px]">
                    Review &amp; estimated cost
                  </h1>
                  <p className="mt-1 text-[15px] text-muted-green">
                    Double-check your appointment before sending it to {tradie.ownerName}.
                  </p>
                </div>

                <dl className="divide-y divide-border rounded-2xl bg-warm-sand px-5 py-2 text-[15px]">
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-green">Appointment</dt>
                    <dd className="font-semibold text-forest-green">{selectedSlot}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-green">Location</dt>
                    <dd className="font-semibold text-ink">{suburb}</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3.5">
                    <dt className="text-muted-green">Contact</dt>
                    <dd className="font-semibold tabular-nums text-ink">
                      {customerName || "Sarah Mitchell"} · {phone || "0412 348 910"}
                    </dd>
                  </div>
                  <div className="py-3.5">
                    <dt className="text-muted-green">Job summary</dt>
                    <dd className="mt-1 text-ink">{jobNotes}</dd>
                  </div>
                </dl>

                {/* Direct payment disclosure (ADR-0015 B7) */}
                <div className="rounded-2xl border border-forest-green/20 bg-soft-sage p-5">
                  <p className="font-title text-[16px] font-bold text-forest-green">
                    Direct payment · 0% TradieKite cut
                  </p>
                  <p className="mt-1 text-[14px] text-ink">
                    No card is charged today. {tradie.ownerName} replies with a clear GST-inclusive quote and you pay {tradie.businessName} directly once the work is done.
                  </p>
                </div>

                <label className="flex min-h-[48px] cursor-pointer items-start gap-3 text-[14px] leading-[1.55] text-ink">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 rounded border-border accent-forest-green"
                  />
                  <span>
                    I understand TradieKite connects me with an independent tradie ({tradie.businessName}, ABN {tradie.abn}). TradieKite doesn&apos;t hold customer funds or take a cut, and I&apos;ll agree the final work and price directly with the tradie.
                  </span>
                </label>

                <p className="text-[13px] leading-[1.55] text-muted-green">
                  Your details are shared with {tradie.businessName} to respond to your request. Read our{" "}
                  <a
                    href="/legal/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold text-forest-green underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green"
                  >
                    Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
                  </a>{" "}
                  and{" "}
                  <a
                    href="/legal/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold text-forest-green underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-green"
                  >
                    Terms &amp; Conditions<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  .
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                  <button
                    type="button"
                    onClick={() => setStep("availability")}
                    className="btn btn-s min-h-[52px]"
                  >
                    Edit details
                  </button>
                  <button
                    type="submit"
                    disabled={!agreed}
                    className="btn btn-p min-h-[52px] px-8"
                  >
                    <span>{isQuoteMode ? "Send quote request" : "Confirm booking request"}</span>
                    <StitchIcon name="check" size={18} />
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right Summary Card */}
          <aside className="lg:sticky lg:top-24 lg:col-span-4">
            <div className="rounded-[24px] border border-border bg-warm-sand p-6">
              <div className="flex items-center gap-3.5">
                <span className="av av-lg shrink-0">{tradie.initials}</span>
                <div>
                  <h2 className="font-title text-[19px] font-bold text-forest-green">
                    {tradie.businessName}
                  </h2>
                  <p className="text-[13px] text-muted-green">
                    {tradie.ownerName} · {tradie.licenceLabel}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5 border-y border-border py-4 text-[14px]">
                <div className="flex justify-between">
                  <span className="text-muted-green">Selected slot</span>
                  <span className="font-semibold text-forest-green">{selectedSlot}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-green">Guide hourly rate</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatAud(tradie.hourlyRateCents)}/hr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-green">Call-out fee</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {tradie.calloutFeeCents === 0 ? "$0 (Free)" : formatAud(tradie.calloutFeeCents)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-green">TradieKite fee</span>
                  <span className="font-semibold tabular-nums text-forest-green">$0.00</span>
                </div>
              </div>

              <p className="mt-4 text-[13px] text-muted-green">
                All prices shown are AUD incl. GST guides. Nothing is charged online at booking.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
