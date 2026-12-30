"use client";

import { Fragment, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Caveat } from "next/font/google";
import { StitchIcon, type StitchIconName } from "@/components/stitch/StitchIcon";
import "./ai-preview.css";

const handwriting = Caveat({ subsets: ["latin"], weight: "600", preload: false });

type Example = {
  id: string;
  name: string;
  icon: StitchIconName;
  status: "Internal testing" | "Under consideration";
  source: React.ReactNode;
  heading: string;
  detail: string;
  value: string;
  hint: string;
};

const examples: Example[] = [
  {
    id: "invoice", name: "Invoice drafts", icon: "invoice", status: "Internal testing",
    source: (
      <p className={handwriting.className}>
        Replaced kitchen tap.<br />Customer supplied tap.<br />Took <mark>2 hours</mark>.
      </p>
    ),
    heading: "Draft for review", detail: "Labour to replace kitchen tap", value: "2 hours",
    hint: "Add your hourly rate",
  },
  {
    id: "receipt", name: "Receipt scanning", icon: "receipt", status: "Internal testing",
    source: (
      <>
        <b>Sample Plumbing</b>
        <p>14 Dec 2026</p>
        <dl>
          <div><dt>Parts</dt><dd>$100.00</dd></div>
          <div><dt>GST</dt><dd>$10.00</dd></div>
          <div><dt>Total</dt><dd><mark>$110.00</mark></dd></div>
        </dl>
      </>
    ),
    heading: "Expense for review", detail: "Sample Plumbing", value: "A$110.00",
    hint: "14 Dec 2026",
  },
  {
    id: "licence", name: "Licence details", icon: "licence", status: "Internal testing",
    source: (
      <>
        <b>Sample licence</b>
        <p>DEMO</p>
        <p>Expires <mark>14 Dec 2027</mark></p>
      </>
    ),
    heading: "Details for review", detail: "Expiry date", value: "14 Dec 2027",
    hint: "A reviewer checks the original.",
  },
  {
    id: "voice", name: "Voice to job", icon: "microphone", status: "Under consideration",
    source: (
      <>
        <b>Your voice note</b>
        <p>“Friday morning. Fit a tap in <mark>Paddington</mark>.”</p>
      </>
    ),
    heading: "Draft job", detail: "Fit a tap", value: "Paddington",
    hint: "Confirm the address and time.",
  },
  {
    id: "calls", name: "Missed calls", icon: "phone", status: "Under consideration",
    source: (
      <>
        <b>Caller agreed to leave a message with AI</b>
        <p>“I’ve got a leak. Can you <mark>call me back</mark>?”</p>
      </>
    ),
    heading: "While you’re on site", detail: "Reported leak", value: "Call back",
    hint: "No booking made.",
  },
];

const wideQuery = "(min-width: 64rem)";
function subscribe(onChange: () => void) {
  const media = window.matchMedia(wideQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

// Measure the actual text after wrapping, font loading or a change of orientation.
// Route the pen between the two labels in the heading. Omit it if space runs out.
function PenLine() {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    if (!("ResizeObserver" in window)) return;
    const svg = ref.current!;
    const panel = svg.parentElement!;
    const source = panel.querySelector("mark")!;
    const target = panel.querySelector("strong")!;
    const title = panel.querySelector("h4")!;
    const caption = panel.querySelector("small")!;
    const observer = new ResizeObserver(() => {
      const bounds = svg.getBoundingClientRect();
      const from = source.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const heading = title.getBoundingClientRect();
      const left = heading.right;
      const right = caption.getBoundingClientRect().left;
      const x = from.right - bounds.left + 4;
      const y = from.bottom - bounds.top - from.height * .2;
      const midX = left + (right - left) * 0.6 - bounds.left;
      const midY = heading.bottom - bounds.top;
      const endX = to.left - bounds.left - 8;
      const endY = to.top - bounds.top + to.height / 2;
      const fits = right - left > 32 && endX > midX + 10 && midX > x && endY > midY;
      svg.style.visibility = fits ? "visible" : "hidden";
      if (!fits) return;
      const d = `M${x} ${y} C${(x + midX) / 2} ${y} ${midX - 20} ${midY - 32} ${midX} ${midY}
        Q${midX + 20} ${endY} ${endX} ${endY} l-9 -6 9 6 -9 6`;
      svg.querySelectorAll("path").forEach((path) => path.setAttribute("d", d));
    });
    for (const element of [panel, source, target, title, caption]) observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <svg ref={ref} className="ai-pen" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path pathLength="1" stroke="var(--tk-deep-forest)" strokeWidth="4" />
      <path pathLength="1" stroke="var(--tk-kite-gold)" strokeWidth="2" />
    </svg>
  );
}

function Sample({ example, open }: { example: Example; open: boolean }) {
  return (
    <div
      id={`ai-${example.id}`}
      role="region"
      aria-labelledby={`ai-title-${example.id}`}
      className={`ai-example ai-${example.id}`}
      data-open={open}
    >
      <div className="ai-scene">
        <div aria-hidden="true" className="ai-object" />
        <div className="ai-source">{example.source}</div>
      </div>
      <div className="ai-draft">
        <div>
          <h4>{example.heading}</h4>
          <small>Example only</small>
        </div>
        <div>
          <p>{example.detail}</p>
          <strong>{example.value}</strong>
        </div>
        <p>{example.hint}</p>
      </div>
      {open && <PenLine />}
    </div>
  );
}

export function AiPreview() {
  // Static headings are also the readable, non-interactive version without JS.
  const wide = useSyncExternalStore(subscribe, () => matchMedia(wideQuery).matches, () => null);
  const [selected, setSelected] = useState<string | null>("invoice");
  const current = wide && !selected ? "invoice" : selected;

  return (
    <section
      id="ai-preview"
      aria-labelledby="ai-heading"
      tabIndex={-1}
      className="bg-deep-forest text-warm-ivory"
    >
      <div className="home-width ai-layout" data-reveal="idle">
        <div className="ai-intro">
          <h2 id="ai-heading" className="heading-2">Five ways AI could help on the job.</h2>
          <p>A preview only. These tools aren’t available yet.</p>
        </div>
        {examples.map((example) => {
          const open = current === example.id;
          const label = (
            <>
              <StitchIcon name={example.icon} size={32} strokeWidth={1.5} />
              <span>{example.name}</span>
              <span className="ai-status">{example.status}</span>
              <span className="ai-toggle" aria-hidden="true">{open ? "−" : "+"}</span>
            </>
          );
          return (
            <Fragment key={example.id}>
              <h3 id={`ai-title-${example.id}`}>
                {wide === null ? <span className="ai-choice">{label}</span> : (
                  <button
                    type="button"
                    className="ai-choice"
                    aria-controls={`ai-${example.id}`}
                    aria-expanded={open}
                    aria-disabled={wide && open}
                    onClick={({ currentTarget }) => {
                      if (wide && open) return;
                      setSelected(open ? null : example.id);
                      if (!wide) {
                        // Closing a taller example above this one can push its button off screen.
                        requestAnimationFrame(() => {
                          const top = currentTarget.getBoundingClientRect().top;
                          if (top < 96 || (!open && top > innerHeight / 2)) {
                            currentTarget.scrollIntoView({ block: "start", behavior: "instant" });
                          }
                        });
                      }
                    }}
                  >
                    {label}
                  </button>
                )}
              </h3>
              <Sample example={example} open={open} />
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
