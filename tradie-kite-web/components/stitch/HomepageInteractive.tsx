"use client";

import { useEffect, useRef, useState } from "react";
import Image, { type ImageProps } from "next/image";
import { DRAFT_INVOICE, sampleScreenshot } from "./sampleJob";
import { NextStepButton } from "./HomeActions";
import { StitchIcon } from "./StitchIcon";

interface WalkthroughStep {
  step: number;
  title: string;
  description: string;
  totalLabel: string;
  screenshot: string;
  alt: string;
  cta: string;
}

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    step: 1,
    title: "Check the request",
    description:
      "Sarah has a leaking tap in Paddington. She wants a brass mixer. Check the details and agree on a time to visit.",
    totalLabel: "Estimated total",
    screenshot: sampleScreenshot("01-request"),
    alt: "Draft job with Sarah’s request for a new kitchen tap in Paddington.",
    cta: "View quote",
  },
  {
    step: 2,
    title: "Share a quote",
    description:
      "Send Sarah a private link to review the quote. It covers the tap ($220), labour ($220.91) and GST ($44.09).",
    totalLabel: "Quote total",
    screenshot: sampleScreenshot("02-quote"),
    alt: "The sent quote is awaiting Sarah’s reply.",
    cta: "See completed job",
  },
  {
    step: 3,
    title: "Complete the work",
    description:
      "Once Sarah accepts, fit the new tap and check for leaks. Save your site notes and mark the job as done.",
    totalLabel: "Agreed total",
    screenshot: sampleScreenshot("03-completed"),
    alt: "The job is marked Done and is ready to invoice.",
    cta: "View draft invoice",
  },
  {
    step: 4,
    title: "Create an invoice",
    description:
      "Check the items and GST on draft invoice INV-0148. Once the figures match the quote, send Sarah the invoice link.",
    totalLabel: "Invoice total",
    screenshot: DRAFT_INVOICE,
    alt: "Draft invoice INV-0148 lists the mixer tap, labour and GST.",
    cta: "See paid invoice",
  },
  {
    step: 5,
    title: "Get paid",
    description:
      "Sarah pays by card online. Once the payment is confirmed, she can save a receipt from the same link.",
    totalLabel: "Amount paid",
    screenshot: sampleScreenshot("05-paid"),
    alt: "Invoice INV-0148 is marked Paid in the app.",
    cta: "Restart walkthrough",
  },
];

export function PhoneScreenshot({
  src, alt, sizes, loading,
}: Pick<ImageProps, "src" | "alt" | "sizes" | "loading">) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <p className="flex min-h-full flex-col justify-center gap-2 p-3 text-center text-sm wrap-anywhere text-muted-green">
        <strong className="text-ink">App screenshot unavailable</strong>
        {alt}
      </p>
    );
  }

  return (
    <div className="phone-screen">
      <Image
        src={src}
        alt={alt}
        width={1206}
        height={2622}
        sizes={sizes}
        loading={loading}
        className="h-auto w-full"
        onLoad={(event) => {
          // Start the step transition only after the new screen has decoded.
          event.currentTarget.classList.add("step-image-ready");
        }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function AppScreenshot({ step }: { step: WalkthroughStep }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  // The mobile accordion and desktop tabs share a step. Only load the visible layout.
  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      const pending = requestAnimationFrame(() => {
        if (frame.current?.getClientRects().length) setVisible(true);
      });
      return () => cancelAnimationFrame(pending);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        // An anchor jump can report both the old and new position of this frame together.
        if (entries.at(-1)?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );
    if (frame.current) observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={frame}
      data-lift=""
      className="phone-frame mx-auto w-full max-w-[280px] lg:w-[clamp(200px,28svh,286px)] lg:max-w-full"
    >
      {visible && (
        <PhoneScreenshot
          key={step.screenshot}
          src={step.screenshot}
          alt={step.alt}
          sizes="(min-width: 64rem) clamp(200px, 28svh, 286px), (max-width: 352px) calc(100vw - 72px), 280px"
        />
      )}
    </div>
  );
}

function Example({ active, onNext }: { active: WalkthroughStep; onNext: () => void }) {
  return (
    <div className="mx-auto flex max-w-[512px] flex-col gap-5 rounded-3xl bg-soft-sage p-[16px] sm:p-6 lg:px-[32px]">
      <div className="@container flex flex-col gap-3 wrap-anywhere lg:order-last">
        <div className="grid items-start gap-3 @min-[23rem]:grid-cols-[1fr_auto]">
          <div>
            <p className="text-[0.8125rem] font-medium text-muted-green">
              Sample job · Step {active.step} of {WALKTHROUGH_STEPS.length}
            </p>
            <p className="mt-1 font-title text-[1.0625rem] font-bold leading-tight text-ink sm:text-lg">
              {active.step === WALKTHROUGH_STEPS.length
                ? "Card payment confirmed"
                : "Kitchen tap replacement"}
            </p>
          </div>
          <div
            className="grid items-center gap-x-2 text-[0.8125rem] text-muted-green @min-[12rem]:grid-cols-[1fr_auto] @min-[23rem]:block @min-[23rem]:text-right"
            aria-live="polite"
            aria-atomic="true"
          >
            <p className="font-medium">{active.totalLabel}</p>
            <p className="font-display text-2xl font-extrabold tabular-nums text-forest-green sm:text-[1.625rem] @min-[12rem]:row-span-2">
              $485.00
            </p>
            <p>GST included (AUD)</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 max-[23rem]:flex-col max-[23rem]:items-stretch">
          <a
            href={active.screenshot}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1 text-sm font-semibold text-forest-green underline decoration-forest-green/50 underline-offset-4 hover:decoration-current"
          >
            View full size
            <span className="sr-only"> for step {active.step} (opens in a new tab)</span>
            <StitchIcon name="arrow-right" size={18} className="-rotate-45" />
          </a>
          <NextStepButton label={active.cta} onClick={onNext} />
        </div>
      </div>
      <AppScreenshot step={active} />
    </div>
  );
}

function JobSummary() {
  return (
    <div className="mt-12 grid items-center gap-6 border-t border-border pt-10 sm:mt-16 sm:grid-cols-2 sm:gap-12 sm:pt-12 lg:col-span-full">
      <p data-reveal="idle" className="heading-2 text-forest-green">
        <span className="sr-only">Tools packed. Invoice sent.</span>
        <span aria-hidden="true" className="job-summary">
          <span>Tools</span> <span>packed.</span>
          <br />
          <span>Invoice</span> <span>sent.</span>
        </span>
      </p>
      <p className="max-w-md text-lg text-pretty">
        In this sample job, Sarah approves the quote online. You fit the tap, save the supplier
        receipt and send the invoice before you leave Paddington.
      </p>
    </div>
  );
}

export function WalkthroughSection() {
  const [{ activeIndex, direction }, setStep] = useState({ activeIndex: 0, direction: "" });
  const [expanded, setExpanded] = useState(true);
  const stepRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = WALKTHROUGH_STEPS[activeIndex];
  const nextIndex = (activeIndex + 1) % WALKTHROUGH_STEPS.length;

  function selectStep(index: number, forward = index > activeIndex) {
    if (activeIndex !== index) {
      setStep({ activeIndex: index, direction: forward ? "forward" : "backward" });
    }
  }

  function revealStep(index: number, forward?: boolean) {
    selectStep(index, forward);
    setExpanded(true);
    const button = stepRefs.current[index];
    if (!button) return;
    button.focus({ preventScroll: true });
    // Wait for layout, but never undo a newer focus or scroll choice.
    requestAnimationFrame(() => {
      if (document.activeElement === button) {
        button.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
  }

  function selectTab(index: number, forward?: boolean) {
    selectStep(index, forward);
    const tab = tabRefs.current[index];
    tab?.focus({ preventScroll: true });
    tab?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  function handleKeyDown(event: React.KeyboardEvent, idx: number) {
    let next: number | null = null;
    let forward: boolean | undefined;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (idx + 1) % WALKTHROUGH_STEPS.length;
      forward = true;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (idx - 1 + WALKTHROUGH_STEPS.length) % WALKTHROUGH_STEPS.length;
      forward = false;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = WALKTHROUGH_STEPS.length - 1;
    }
    if (next !== null) {
      event.preventDefault();
      selectTab(next, forward);
    }
  }

  return (
    <section
      id="walkthrough"
      data-direction={direction || undefined}
      tabIndex={-1}
      aria-labelledby="walkthrough-heading"
      className="bg-warm-ivory py-12 lg:py-20"
    >
      <div className="home-width max-sm:px-[16px] lg:grid lg:grid-cols-2 lg:gap-x-12">
        <div data-rise="" className="mb-6 max-w-2xl self-end lg:mb-8">
          <h2
            id="walkthrough-heading"
            className="heading-2 mb-3 text-forest-green lg:text-[clamp(2.25rem,3.7vw,3rem)]"
          >
            One job. From start to paid.
          </h2>
          <p className="text-lg text-pretty">
            Follow a $485 kitchen tap replacement in Paddington, from Sarah’s first call to her
            receipt.
          </p>
        </div>

        <div data-rise="parts" className="divide-y divide-border border-y border-border lg:hidden">
          {WALKTHROUGH_STEPS.map((step, index) => {
            const open = expanded && activeIndex === index;
            return (
              <div key={step.step}>
                <h3>
                  <button
                    ref={(el) => {
                      stepRefs.current[index] = el;
                    }}
                    type="button"
                    aria-expanded={open}
                    aria-controls={`example-${step.step}`}
                    onClick={() => (open ? setExpanded(false) : revealStep(index))}
                    className="flex min-h-16 w-full cursor-pointer items-center gap-[12px] py-3 text-left font-title text-lg font-bold wrap-anywhere text-forest-green"
                  >
                    <span data-lift="" aria-hidden="true" className="step-number">
                      0{step.step}
                    </span>
                    <span data-lift="" className="flex-1">{step.title}</span>
                    <StitchIcon
                      name="chevron-down"
                      size={18}
                      className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                    />
                  </button>
                </h3>
                <div id={`example-${step.step}`} hidden={!open} className="pb-6">
                  {open && (
                    <div className="tm-panel-enter">
                      <p data-lift="" className="mb-4 max-w-prose text-[0.9375rem] text-pretty text-ink">
                        {step.description}
                      </p>
                      <Example active={step} onNext={() => revealStep(nextIndex, true)} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden lg:contents">
          <div
            className="flex flex-col self-start"
            role="tablist"
            data-rise="parts"
            aria-orientation="vertical"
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
                  onClick={() => selectTab(idx)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`relative min-h-16 cursor-pointer rounded-r-2xl border-l-4 border-transparent px-4 py-3.5 text-left wrap-anywhere transition-colors focus-visible:z-10 ${
                    selected
                      ? "bg-soft-sage"
                      : "hover:bg-warm-sand"
                  }`}
                >
                  <div data-lift="" className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="step-number">0{item.step}</span>
                      <span
                        className={`font-title text-lg font-bold sm:text-xl ${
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
                  <p
                    data-lift=""
                    className={`relative mt-1 pl-11 text-pretty ${selected ? "text-ink" : "text-muted-green"}`}
                  >
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            id="walkthrough-panel"
            className="col-start-2 row-span-2 row-start-1 self-center"
            data-rise="parts"
            role="tabpanel"
            aria-labelledby={`walkthrough-tab-${active.step}`}
          >
            <Example active={active} onNext={() => selectTab(nextIndex, true)} />
          </div>
        </div>
        <JobSummary />
      </div>
    </section>
  );
}
