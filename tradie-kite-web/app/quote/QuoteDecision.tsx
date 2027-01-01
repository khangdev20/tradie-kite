"use client";

import { useEffect, useRef, useState } from "react";
import {
  includedInQuote, quoteAlternatives, quoteDeposit, quoteGroupNames, quoteSelectionTotals,
  type QuoteGroup, type QuoteOption, type QuoteSelection,
} from "@tradiemate/domain/quote-options";
import { customerRequest, useCustomerFragment } from "@/lib/use-customer-fragment";

type Decision = "accepted" | "declined";
type Quote = {
  businessName: string;
  validUntil: string;
  status: "sent" | Decision;
  totalCents: number;
  gstCents: number;
  depositCents?: number;
  depositPercentBps?: number | null;
  depositPaid?: boolean;
  balanceCents?: number;
  gstRegistered?: boolean;
  items: Array<QuoteOption & { description: string; quantity: number; unitPriceCents: number; lineTotalCents: number }>;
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

function Lines({ items }: Pick<Quote, "items">) {
  return (
    <ul aria-label="Quote items" className="divide-y divide-border">
      {items.map((item, index) => (
        <li key={index} className="flex flex-wrap justify-between gap-x-3 py-3">
          <div className="min-w-0 flex-1 basis-32">
            <p className="font-semibold wrap-anywhere">{item.description}</p>
            <p className="mt-1 text-sm text-muted-green tabular-nums">
              {item.isOptional && "Extra · "}{item.quantity} × {money(item.unitPriceCents)}
            </p>
          </div>
          <p className="font-semibold tabular-nums">{money(item.lineTotalCents)}</p>
        </li>
      ))}
    </ul>
  );
}

function Packages({ quote, selection, onChange, disabled }: {
  quote: Quote;
  selection: QuoteSelection;
  onChange: (selection: QuoteSelection) => void;
  disabled: boolean;
}) {
  const { items, gstRegistered } = quote;
  const groups = quoteAlternatives(items, !!gstRegistered);
  // Compare full totals so the displayed extra matches the actual change, including any GST rounding.
  const base = selection.optionGroup ?? groups.slice().sort((a, b) => a.totalCents - b.totalCents)[0]?.optionGroup;
  const priceWith = (optionalIndexes: number[]) =>
    quoteSelectionTotals(items, !!gstRegistered, { optionGroup: base, optionalIndexes }).totalCents;
  const current = priceWith(selection.optionalIndexes);
  function toggleExtra(index: number) {
    return selection.optionalIndexes.includes(index)
      ? selection.optionalIndexes.filter(i => i !== index) : [...selection.optionalIndexes, index];
  }
  const common = items.filter(item => !item.optionGroup && !item.isOptional);
  return (
    <div className="space-y-5 py-5">
      {common.length > 0 && <section aria-labelledby="common">
        <h3 id="common" className="text-sm font-bold text-muted-green">
          {groups.length ? "Included in every package" : "Required work"}{gstRegistered && " · ex GST"}
        </h3>
        <Lines items={common} />
      </section>}
      {groups.length > 0 && (
        <fieldset disabled={disabled} className="min-w-0" aria-describedby="packages-help">
          <legend className="font-headline text-lg font-bold">{disabled ? "Packages" : "Choose one package"}</legend>
          <p id="packages-help" className="mb-3 mt-1 text-sm text-muted-green">
            AUD · {gstRegistered ? "GST included" : "No GST"} · Before optional extras
          </p>
          <div className={groups.length === 3 ? "grid gap-3 sm:grid-cols-3" : "grid gap-3 sm:grid-cols-2"}>
            {groups.map(({ optionGroup, totalCents }) => {
              const checked = selection.optionGroup === optionGroup;
              return (
                <label key={optionGroup} className={`min-w-0 rounded-xl border p-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-deep-forest ${disabled ? "" : "cursor-pointer"} ${checked ? "border-forest-green bg-soft-sage ring-1 ring-forest-green" : "border-border"}`}>
                  <span className="flex items-center justify-between gap-2 font-bold">
                    {quoteGroupNames[optionGroup]}
                    <input type="radio" name="package" value={optionGroup} required checked={checked}
                      className="size-5 shrink-0 accent-forest-green"
                      onChange={() => onChange({ ...selection, optionGroup })} />
                  </span>
                  <span className="mt-1 block text-2xl font-semibold tracking-tight tabular-nums wrap-anywhere">{money(totalCents)}</span>
                  {items.filter(line => line.optionGroup === optionGroup).map((line, i) => (
                    <span key={i} className="mt-2 block text-sm wrap-anywhere">{line.quantity} × {line.description}</span>
                  ))}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {items.some(item => item.isOptional) && (
        <fieldset disabled={disabled} className="min-w-0">
          <legend className="font-bold">Optional extras</legend>
          {items.map((item, index) => item.isOptional && (
            <label key={index} className="mt-2 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border px-4 py-3 has-checked:border-forest-green has-checked:bg-soft-sage has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-deep-forest">
              <input type="checkbox" checked={selection.optionalIndexes.includes(index)} className="size-5 shrink-0 accent-forest-green"
                onChange={() => onChange({ ...selection, optionalIndexes: toggleExtra(index) })} />
              <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 text-sm font-semibold wrap-anywhere">
                <span>{item.quantity} × {item.description}</span>
                <span className="tabular-nums">
                  + {money(Math.abs(priceWith(toggleExtra(index)) - current))} {gstRegistered ? "incl. GST" : "no GST"}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

function Document({ token }: { token: string }) {
  const [quote, setQuote] = useState<Quote>();
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState<Decision>();
  const [checkout, setCheckout] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [pending, setPending] = useState(false);
  const [selection, setSelection] = useState<QuoteSelection>({ optionalIndexes: [] });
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

  const configurable = quote?.status === "sent" && quote.items.some(line => line.optionGroup || line.isOptional);
  const needsPackage = configurable && quote.items.some(line => line.optionGroup) && !selection.optionGroup;
  const reviewing = choice === "accepted";
  const selectedGroup: QuoteGroup | undefined = quote?.status === "accepted"
    ? quote.items.find(item => item.optionGroup)?.optionGroup : selection.optionGroup;
  const totals = quote && configurable
    ? needsPackage
      ? quoteAlternatives(quote.items, !!quote.gstRegistered, selection.optionalIndexes).sort((a, b) => a.totalCents - b.totalCents)[0]
      : quoteSelectionTotals(quote.items, !!quote.gstRegistered, selection)
    : quote;

  const deposit = totals && quote ? quoteDeposit(totals.totalCents, quote.depositCents, quote.depositPercentBps) : 0;

  async function prepareCheckout() {
    setPending(true);
    setPaymentError("");
    try {
      const res = await customerRequest("/public/quote/checkout", token, { method: "POST" });
      if (!res.ok) throw new Error();
      const url = new URL((await res.json()).data.url);
      if (url.origin !== "https://checkout.stripe.com" || url.username || url.password) throw new Error();
      setCheckout(url.href);
    } catch {
      setPaymentError("Couldn’t open checkout. Check the payment status before trying again.");
    } finally {
      setPending(false);
    }
  }

  function refresh() {
    setQuote(undefined);
    setSelection({ optionalIndexes: [] });
    setChoice(undefined);
    setCheckout("");
    setPaymentError("");
    setError("");
    setAttempt(value => value + 1);
  }

  async function confirm(decision: Decision) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError("");
    try {
      const res = await customerRequest("/public/quote/decision", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(decision === "accepted" && deposit > 0 && { expectedDepositCents: deposit }),
          ...(decision === "accepted" && configurable && { selection: { ...selection, expectedTotalCents: totals?.totalCents } }),
        }),
      });
      if (res.status === 404) return setUnavailable(true);
      const result = await res.json();
      if (result.error?.code === "QUOTE_TOTAL_CHANGED" || res.status === 422) {
        setError("Check the latest prices and choose your options again.");
        return;
      }
      if (res.status === 409 && result.error?.code !== "QUOTE_ALREADY_DECIDED") {
        setError("This job can’t be confirmed online. Contact the business to arrange the work.");
        return;
      }
      if (!res.ok || result.data?.status !== decision) throw new Error();
      setQuote(result.data);
      if (decision === "accepted" && result.data.depositCents && !result.data.depositPaid) {
        await prepareCheckout();
      }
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
      {quote && totals && (
        <article className="overflow-hidden rounded-2xl border border-border bg-white">
          <header className="bg-deep-forest p-5 text-warm-ivory sm:p-6">
            <h2 className="font-headline text-lg font-bold wrap-anywhere">{quote.businessName}</h2>
            <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums wrap-anywhere">{needsPackage || (quote.status === "declined" && quote.gstRegistered != null) ? "From " : ""}{money(totals.totalCents)}</p>
            <p className="mt-1 text-sm">AUD · Valid through <time dateTime={quote.validUntil}>{date.format(new Date(quote.validUntil))}</time></p>
          </header>
          <div className="px-5 sm:px-6">
            {configurable && !reviewing ? (
              <Packages quote={quote} selection={selection} onChange={setSelection} disabled={!!choice || pending || !!error} />
            ) : quote.status === "declined" && quote.gstRegistered != null ? (
              <Packages quote={quote} selection={{ optionalIndexes: [] }} onChange={setSelection} disabled />
            ) : (
              <>
                {selectedGroup && <h3 className="mt-4 font-bold">{quoteGroupNames[selectedGroup]} package</h3>}
                <Lines items={reviewing && configurable
                  ? quote.items.filter((line, i) => includedInQuote(line, i, selection)) : quote.items} />
              </>
            )}
            <div aria-live="polite" aria-atomic="true" className="grid gap-2 border-t border-dashed border-muted-green py-5 text-sm tabular-nums">
              <dl className="grid gap-2">
              {needsPackage || (quote.status === "declined" && quote.gstRegistered != null) ? (
                <div className="flex flex-wrap justify-between gap-2 font-bold"><dt>From (AUD)</dt><dd>{money(totals.totalCents)}</dd></div>
              ) : (
                <>
                  <div className="flex flex-wrap justify-between gap-2"><dt>Subtotal</dt><dd>{money(totals.totalCents - totals.gstCents)}</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt>GST</dt><dd>{money(totals.gstCents)}</dd></div>
                  <div className="flex flex-wrap justify-between gap-2 text-lg font-bold"><dt>Total (AUD)</dt><dd>{money(totals.totalCents)}</dd></div>
                </>
              )}
              </dl>
              {deposit > 0 && quote.status !== "declined" && (
                <dl className="mt-1 space-y-2 rounded-xl bg-soft-sage p-4">
                  <div className="flex flex-wrap justify-between gap-2 font-semibold">
                    <dt>{quote.depositPaid ? "Deposit received" : "Deposit required"}{quote.depositPercentBps ? ` · ${quote.depositPercentBps / 100}%` : ""}</dt>
                    <dd>{needsPackage && quote.depositPercentBps ? "From " : ""}{money(deposit)}</dd>
                  </div>
                  {!needsPackage && <div className="flex flex-wrap justify-between gap-2">
                    <dt>{quote.depositPaid ? "Remaining balance" : "Balance after deposit"}</dt>
                    <dd>{money(quote.depositPaid ? quote.balanceCents ?? 0 : totals.totalCents - deposit)}</dd>
                  </div>}
                </dl>
              )}
            </div>
          </div>
        </article>
      )}
      <section className="mt-6" aria-label="Quote response" onKeyDown={event => {
        if (event.key === "Escape" && choice && !pending) setChoice(undefined);
      }}>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className={`${primary} mt-4`} onClick={refresh}>{quote ? "Check quote status" : "Try again"}</button>
          </>
        ) : quote?.status === "accepted" && deposit > 0 ? (
          <div className="space-y-3">
            <p ref={statusText} role="status" tabIndex={-1} className="font-semibold">
              {quote.depositPaid ? "Quote accepted. Your deposit has been received."
                : "Quote accepted. Your deposit has not yet been confirmed."}
            </p>
            {!quote.depositPaid && <>
              <p className="text-sm text-muted-green">Already paid? Check the payment status here before trying again.</p>
              {paymentError && <p role="alert">{paymentError}</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                {checkout ? (
                  <a className={`${primary} text-center`} href={checkout} target="_blank" rel="noreferrer">
                    Pay {money(deposit)} on Stripe ↗
                  </a>
                ) : (
                  <button className={primary} disabled={pending} onClick={prepareCheckout}>
                    {pending ? "Preparing checkout…" : "Open deposit checkout"}
                  </button>
                )}
                <button className={action} disabled={pending} onClick={refresh}>Check payment status</button>
              </div>
            </>}
          </div>
        ) : quote && quote.status !== "sent" ? (
          <p ref={statusText} role="status" tabIndex={-1} className="rounded-xl bg-soft-sage p-4 font-semibold">
            {quote.status === "accepted"
              ? "Quote accepted. Please confirm the schedule with the business. No payment has been taken."
              : "Quote declined. Your response has been recorded."}
          </p>
        ) : quote && totals && (
          <>
            {choice && (
              <h2 ref={confirmation} tabIndex={-1} className="mb-2 font-headline text-xl font-bold">
                {accept ? `Accept ${selectedGroup ? quoteGroupNames[selectedGroup] + " " : ""}for AUD ${money(totals.totalCents)}?`
                  : "Decline this quote?"}
              </h2>
            )}
            <p className="text-sm text-muted-green">
              {choice && !accept ? "Declining will close this quote." : needsPackage
                ? "Choose a package to review the total before accepting."
                : deposit > 0 ? `Accepting approves the full price. Next, pay a deposit of ${money(deposit)} through Stripe.`
                : "Accepting approves the work at this price. No payment is taken here."}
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
                  <button ref={acceptButton} disabled={needsPackage} className={primary} onClick={() => setChoice("accepted")}>Accept quote</button>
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
