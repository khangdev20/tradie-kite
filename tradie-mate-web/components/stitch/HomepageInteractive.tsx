"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { StitchIcon } from "./StitchIcon";

interface WalkthroughStep {
  step: number;
  title: string;
  description: string;
  badge: string;
  cardTitle: string;
  cardSub: string;
  cardBody: string;
  cta: string;
}

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    step: 1,
    title: "Book the job",
    description:
      "Log Sarah Mitchell's tap replacement in Paddington in 20 seconds while on the phone.",
    badge: "Step 1 · Scheduled",
    cardTitle: "Scheduled window",
    cardSub: "1:30 pm – 3:00 pm",
    cardBody:
      "Replace leaking kitchen mixer tap. Customer noted brass finish preference.",
    cta: "Next: Send a quote",
  },
  {
    step: 2,
    title: "Send a quote",
    description:
      "Send a clear $485.00 GST-included quote by SMS so she can approve it in one tap.",
    badge: "Step 2 · Quote sent",
    cardTitle: "Quote #QT-0148",
    cardSub: "Sent via SMS",
    cardBody:
      "Tap supply ($220.00) + Licensed labour ($220.91) + GST ($44.09). Awaiting 1-tap approval.",
    cta: "Next: Complete the work",
  },
  {
    step: 3,
    title: "Complete the work",
    description:
      "Send an arrival ETA, add site photos and notes even without reception, and mark complete.",
    badge: "Step 3 · On site (Offline ready)",
    cardTitle: "Job completed",
    cardSub: "2:45 pm · 2 photos saved",
    cardBody:
      "Installed new brushed brass mixer tap, tested pressure, and cleaned under-sink area.",
    cta: "Next: Send an invoice",
  },
  {
    step: 4,
    title: "Send an invoice",
    description:
      "Convert the approved quote into a compliant Australian tax invoice with your ABN.",
    badge: "Step 4 · Tax Invoice",
    cardTitle: "Invoice #INV-0148",
    cardSub: "ABN 48 192 840 311",
    cardBody:
      "Converted from Quote #QT-0148 in one tap. Payment link included via SMS.",
    cta: "Next: Get paid",
  },
  {
    step: 5,
    title: "Get paid",
    description:
      "Take payment on the driveway or via payment link, and sync straight to Xero.",
    badge: "Step 5 · Paid in full",
    cardTitle: "Payment received",
    cardSub: "Apple Pay · Synced to Xero",
    cardBody:
      "$485.00 AUD settled directly to your account. Receipt emailed to Sarah Mitchell automatically.",
    cta: "Restart walkthrough",
  },
];

const TRADE_CARDS = [
  {
    title: "Plumbing",
    subtitle: "Tap repairs, hot water & gas fitting",
    image: "/images/stitch/trade_plumbing.jpg",
    alt: "Australian plumber fitting a brass kitchen tap",
  },
  {
    title: "Electrical",
    subtitle: "Switchboards, lighting & safety checks",
    image: "/images/stitch/trade_electrical.jpg",
    alt: "Australian electrician testing a residential switchboard",
  },
  {
    title: "Carpentry",
    subtitle: "Decks, framing & renovations",
    image: "/images/stitch/trade_carpentry.jpg",
    alt: "Australian carpenter measuring spotted gum timber decking",
  },
  {
    title: "Landscaping",
    subtitle: "Paving, retaining walls & gardens",
    image: "/images/stitch/trade_landscaping.jpg",
    alt: "Australian landscaper laying sandstone garden edging",
  },
];

export function WalkthroughSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = WALKTHROUGH_STEPS[activeIndex];

  function handleKeyDown(event: React.KeyboardEvent, idx: number) {
    let next: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (idx + 1) % WALKTHROUGH_STEPS.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (idx - 1 + WALKTHROUGH_STEPS.length) % WALKTHROUGH_STEPS.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = WALKTHROUGH_STEPS.length - 1;
    }
    if (next !== null) {
      event.preventDefault();
      setActiveIndex(next);
      tabRefs.current[next]?.focus();
    }
  }

  return (
    <section id="walkthrough" aria-labelledby="walkthrough-heading" className="border-y border-border bg-warm-sand py-20 lg:py-32">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
        <div className="mb-12 max-w-2xl lg:mb-14">
          <h2
            id="walkthrough-heading"
            className="mb-4 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
          >
            One job. From start to paid.
          </h2>
          <p className="text-[17px] leading-[1.6] text-ink text-pretty sm:text-[19px]">
            Follow one real job from the morning booking to money in your account — all from your phone.
          </p>
        </div>

        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div
            className="flex flex-col divide-y divide-border border-y border-border lg:col-span-6"
            role="tablist"
            aria-label="Job workflow steps"
          >
            {WALKTHROUGH_STEPS.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.step}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`walkthrough-tab-${item.step}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="walkthrough-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`min-h-[64px] border-l-4 px-4 py-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                    selected
                      ? "border-forest-green bg-surface-elevated"
                      : "border-transparent hover:bg-warm-ivory/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-[13px] font-semibold tabular-nums ${
                          selected ? "text-forest-green" : "text-muted-green"
                        }`}
                      >
                        0{item.step}
                      </span>
                      <span
                        className={`font-title text-[18px] font-bold sm:text-[20px] ${
                          selected ? "text-forest-green" : "text-ink"
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    <StitchIcon
                      name="arrow-right"
                      size={18}
                      className={selected ? "text-forest-green" : "text-muted-green"}
                    />
                  </div>
                  <p className="mt-1.5 pl-7 text-[15px] leading-[1.55] text-muted-green sm:text-[16px]">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex justify-center lg:col-span-6">
            <div
              id="walkthrough-panel"
              role="tabpanel"
              aria-labelledby={`walkthrough-tab-${active.step}`}
              aria-live="polite"
              className="w-full max-w-[368px] overflow-hidden rounded-[24px] border-4 border-ink bg-surface-elevated shadow-float"
            >
              <div className="bg-forest-green px-5 py-4 text-warm-ivory">
                <div className="mb-3 flex items-center justify-between text-[13px] font-medium tabular-nums text-warm-ivory/85">
                  <span>21/12/2026</span>
                  <span>Paddington, QLD</span>
                </div>
                <p className="mb-1.5 inline-block rounded-full bg-kite-gold px-2.5 py-0.5 text-[12px] font-semibold text-forest-green">
                  {active.badge}
                </p>
                <h3 className="font-title text-[22px] font-bold text-warm-ivory">
                  Kitchen tap replacement
                </h3>
              </div>

              <div className="flex min-h-[372px] flex-col justify-between gap-4 p-5">
                <div className="flex flex-col gap-4">
                  <div className="border-b border-border pb-3">
                    <div className="mb-1 flex items-center justify-between text-[13px] font-semibold">
                      <span className="text-muted-green">Customer</span>
                      <span className="tabular-nums text-forest-green">0412 348 910</span>
                    </div>
                    <p className="font-title text-[19px] font-bold text-ink">Sarah Mitchell</p>
                    <p className="text-[14px] text-muted-green">42 Latrobe Terrace, Paddington</p>
                  </div>

                  <div className="flex flex-col gap-1.5 border-b border-border pb-3">
                    <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                      <span className="text-muted-green">{active.cardTitle}</span>
                      <span className="tabular-nums text-forest-green">{active.cardSub}</span>
                    </div>
                    <p className="text-[14px] leading-[1.55] text-ink">{active.cardBody}</p>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <p className="text-[13px] font-semibold text-muted-green">Estimated total</p>
                      <p className="text-[14px] text-forest-green">GST included (AUD)</p>
                    </div>
                    <p className="font-display text-[26px] font-extrabold tabular-nums text-forest-green">
                      $485.00
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % WALKTHROUGH_STEPS.length)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-forest-green px-5 py-3 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2"
                >
                  <span>{active.cta}</span>
                  <StitchIcon name="arrow-right" size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function IndustriesGallery() {
  const [highlightIdx, setHighlightIdx] = useState(0);

  return (
    <section id="industries" aria-labelledby="industries-heading" className="py-20 lg:py-32">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-6">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end lg:mb-12">
          <div className="max-w-2xl">
            <h2
              id="industries-heading"
              className="mb-3 font-headline text-[32px] font-extrabold leading-[1.15] tracking-[-0.025em] text-forest-green text-balance sm:text-[44px] lg:text-[52px]"
            >
              Whatever your trade, we&apos;ve got your back.
            </h2>
            <p className="text-[17px] leading-[1.6] text-muted-green sm:text-[19px]">
              Tailored workflows for independent Australian tradespeople.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Highlight previous trade"
              onClick={() =>
                setHighlightIdx((prev) => (prev - 1 + TRADE_CARDS.length) % TRADE_CARDS.length)
              }
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green transition-colors hover:bg-soft-sage"
            >
              <StitchIcon name="arrow-left" size={18} />
            </button>
            <button
              type="button"
              aria-label="Highlight next trade"
              onClick={() => setHighlightIdx((prev) => (prev + 1) % TRADE_CARDS.length)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-elevated text-forest-green transition-colors hover:bg-soft-sage"
            >
              <StitchIcon name="arrow-right" size={18} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRADE_CARDS.map((card, idx) => (
            <Link
              key={card.title}
              href={`/find?trade=${encodeURIComponent(card.title)}`}
              className={`group relative block h-[340px] overflow-hidden rounded-[20px] bg-deep-forest transition-all sm:h-[380px] ${
                idx === highlightIdx ? "ring-2 ring-forest-green ring-offset-4 ring-offset-warm-ivory" : ""
              }`}
            >
              <Image
                src={card.image}
                alt={card.alt}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-deep-forest/90 via-deep-forest/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-warm-ivory">
                <h3 className="font-title text-[24px] font-bold">{card.title}</h3>
                <p className="mt-1 text-[14px] text-warm-ivory/85">{card.subtitle}</p>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-6 text-[14px] text-muted-green">
          <span className="font-semibold text-forest-green">Also built for:</span>
          {["Building", "Air conditioning", "Painting", "General maintenance"].map((trade) => (
            <Link
              key={trade}
              href={`/find?trade=${encodeURIComponent(trade)}`}
              className="inline-flex min-h-[44px] items-center hover:text-forest-green hover:underline"
            >
              {trade}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TeamWaitlistButton() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function closeModal() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setSubmitted(false);
          setOpen(true);
        }}
        className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-soft-sage px-6 py-3 text-[15px] font-semibold text-forest-green transition-colors hover:bg-warm-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
      >
        Join the waitlist
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="waitlist-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-deep-forest/60 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="w-full max-w-md rounded-[20px] border border-border bg-surface-elevated p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h3 id="waitlist-dialog-title" className="font-title text-[22px] font-bold text-forest-green">
                Join the Team waitlist
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={closeModal}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-soft-sage"
              >
                <StitchIcon name="close" size={20} />
              </button>
            </div>

            <p className="mb-4 text-[14px] text-muted-green">
              Team features (multi-tradie dispatch and shared calendars) are in development. Leave your email and we&apos;ll notify you when early access opens.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (email.trim()) setSubmitted(true);
              }}
              className="flex flex-col gap-4"
            >
              <div>
                <label htmlFor="waitlist-email" className="mb-1.5 block text-[13px] font-semibold text-ink">
                  Work email
                </label>
                <input
                  ref={inputRef}
                  id="waitlist-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sam@brisbaneplumbing.com.au"
                  className="input"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-forest-green px-6 py-3 text-[15px] font-semibold text-warm-ivory transition-colors hover:bg-deep-forest"
              >
                Notify me when Team launches
              </button>

              {submitted && (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl bg-soft-sage p-3 text-[14px] font-medium text-forest-green"
                >
                  You&apos;re on the preview waitlist ({email}). No spam — just a note when Team opens.
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
}
