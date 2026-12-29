"use client";

import { useEffect, useRef, useState } from "react";
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";

type Decision = "accepted" | "declined";
type Quote = {
  businessName: string;
  validUntil: string;
  status: "sent" | Decision;
  totalCents: number;
  gstCents: number;
  items: Array<{ description: string; quantity: number; unitPriceCents: number; lineTotalCents: number }>;
};

const price = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const money = (cents: number) => price.format(cents / 100);
const date = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const action = "min-h-12 rounded-xl px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-deep-forest disabled:opacity-70";
const primary = `${action} bg-forest-green text-on-forest-green hover:bg-deep-forest`;

function Unavailable() {
  return <p role="alert">This quote link is incomplete, expired or no longer available. Ask the business for a new link.</p>;
}

export function QuoteDecision() {
  const token = useCustomerFragment();
  if (token === null) return <p role="status">Loading quote…</p>;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return <Unavailable />;
  return <Document key={token} token={token} />;
}

function Document({ token }: { token: string }) {
  const [quote, setQuote] = useState<Quote>();
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState<Decision>();
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const statusText = useRef<HTMLParagraphElement>(null);
  const acceptButton = useRef<HTMLButtonElement>(null);
  const declineButton = useRef<HTMLButtonElement>(null);
  const previousAction = useRef<Decision | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const res = await customerRequest("/public/quote", token, { signal: controller.signal });
        if (res.status === 404) return setUnavailable(true);
        if (!res.ok) throw new Error();
        const { data } = await res.json();
        if (!data?.items?.length || !Number.isSafeInteger(data.totalCents)) throw new Error();
        if (!controller.signal.aborted) setQuote(data);
      } catch {
        if (!controller.signal.aborted) setError("We couldn’t load the quote. Check your connection and try again.");
      }
    }
    read();
    return () => controller.abort();
  }, [token, attempt]);

  useEffect(() => {
    if (quote && quote.status !== "sent") statusText.current?.focus();
    else if (choice) {
      previousAction.current = choice;
      confirmation.current?.focus();
    } else if (previousAction.current) {
      const target = previousAction.current === "accepted" ? acceptButton : declineButton;
      target.current?.focus();
      previousAction.current = null;
    }
  }, [choice, quote]);

  async function confirm(decision: Decision) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError("");
    try {
      const res = await customerRequest("/public/quote/decision", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (res.status === 404) return setUnavailable(true);
      const result = await res.json();
      if (res.status === 409 && result.error?.code !== "QUOTE_ALREADY_DECIDED") {
        setError("This job can’t be confirmed online. Contact the business to arrange the work.");
        return;
      }
      if (!res.ok || result.data?.status !== decision) throw new Error();
      setQuote(result.data);
    } catch {
      setError("We couldn’t verify your decision. Check the latest status before trying again.");
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  if (unavailable) return <Unavailable />;
  if (!quote && !error) return <p role="status">Loading quote…</p>;
  const accept = choice === "accepted";
  return (
    <>
      {quote && (
        <article className="overflow-hidden rounded-2xl border border-border bg-white">
          <header className="bg-deep-forest p-5 text-warm-ivory sm:p-6">
            <h2 className="font-headline text-lg font-bold wrap-anywhere">{quote.businessName}</h2>
            <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums wrap-anywhere">{money(quote.totalCents)}</p>
            <p className="mt-1 text-sm">AUD · Valid through <time dateTime={quote.validUntil}>{date.format(new Date(quote.validUntil))}</time></p>
          </header>
          <div className="px-5 sm:px-6">
            <ul aria-label="Quote items" className="divide-y divide-border">
              {quote.items.map((item, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-x-3 py-4">
                  <div className="min-w-0 flex-1 basis-32">
                    <p className="font-semibold wrap-anywhere">{item.description}</p>
                    <p className="mt-1 text-sm text-muted-green tabular-nums">{Number(item.quantity)} × {money(item.unitPriceCents)}</p>
                  </div>
                  <p className="font-semibold tabular-nums">{money(item.lineTotalCents)}</p>
                </li>
              ))}
            </ul>
            <dl className="grid gap-2 border-t border-dashed border-muted-green py-5 text-sm tabular-nums">
              <div className="flex flex-wrap justify-between gap-2"><dt>Subtotal</dt><dd>{money(quote.totalCents - quote.gstCents)}</dd></div>
              <div className="flex flex-wrap justify-between gap-2"><dt>GST</dt><dd>{money(quote.gstCents)}</dd></div>
              <div className="flex flex-wrap justify-between gap-2 text-lg font-bold"><dt>Total</dt><dd>{money(quote.totalCents)}</dd></div>
            </dl>
          </div>
        </article>
      )}
      <section className="mt-6" aria-label="Quote response" onKeyDown={event => {
        if (event.key === "Escape" && choice && !pending) setChoice(undefined);
      }}>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className={`${primary} mt-4`} onClick={() => {
              setQuote(undefined);
              setChoice(undefined);
              setError("");
              setAttempt(value => value + 1);
            }}>{quote ? "Check quote status" : "Try again"}</button>
          </>
        ) : quote && quote.status !== "sent" ? (
          <p ref={statusText} role="status" tabIndex={-1} className="rounded-xl bg-soft-sage p-4 font-semibold">
            {quote.status === "accepted"
              ? "Quote accepted. Please confirm the schedule with the business. No payment has been taken."
              : "Quote declined. Your response has been recorded."}
          </p>
        ) : quote && (
          <>
            {choice && (
              <h2 ref={confirmation} tabIndex={-1} className="mb-2 font-headline text-xl font-bold">
                {accept ? "Accept" : "Decline"} the {money(quote.totalCents)} quote?
              </h2>
            )}
            <p className="text-sm text-muted-green">
              {choice && !accept ? "Declining will close this quote." : "Accepting approves the work at this price. No payment is taken here."}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {choice ? (
                <>
                  <button className={primary} disabled={pending} onClick={() => confirm(choice)}>
                    {pending ? "Saving…" : accept ? "Confirm acceptance" : "Confirm decline"}
                  </button>
                  <button className={action} disabled={pending} onClick={() => setChoice(undefined)}>Go back</button>
                </>
              ) : (
                <>
                  <button ref={acceptButton} className={primary} onClick={() => setChoice("accepted")}>Accept quote</button>
                  <button ref={declineButton} className={action} onClick={() => setChoice("declined")}>Decline quote</button>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
